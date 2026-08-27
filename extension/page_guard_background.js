// ─────────────────────────────────────────────────────────────────────────────
// RootCause Browser Guard — correlacion en el service worker
//
// El content script observa ESTRUCTURA y no sabe donde esta. Este modulo pone
// lo que la pagina no puede falsear:
//
//   1. el dominio REAL, sacado de `sender.tab.url` — jamas del mensaje;
//   2. la correlacion con ventanas y pestañas reales del navegador;
//   3. la validacion estricta del esquema recibido;
//   4. el estado por pestaña, que se limpia al navegar o al cerrar.
//
// Vive aparte de `background.js` a proposito: el service worker ya tiene un
// trabajo (capturar la superficie y enviarla al panel) y convertirlo en un
// archivo monolitico haria imposible auditar ninguna de las dos cosas.
//
// Aviso importante sobre la señal `no-native-popup-observed`: una pagina PUEDE
// abrir una ventana real para evadir esta correlacion. Por eso vale 5 puntos y
// pertenece a una familia que no cuenta como evidencia independiente. No
// sostiene un hallazgo por si sola, y no debe hacerlo nunca.
// ─────────────────────────────────────────────────────────────────────────────

import {
  evaluatePageGuard,
  normalizePageThreatEvent,
  prunePageThreatEvents,
  dedupeKey,
  normalizeHostname,
  PAGE_GUARD_LEVEL,
  PAGE_GUARD_LIMITS,
  PAGE_GUARD_DESCRIPTOR_KEYS,
  PAGE_GUARD_FEATURE_KEYS,
  PAGE_GUARD_KINDS,
} from './page_guard_engine.js';

/**
 * Ajustes de Browser Guard.
 *
 * `pageGuardEnabled` arranca en FALSE: la proteccion analiza la estructura de
 * las paginas que visitas, asi que exige activacion informada del usuario. Una
 * herramienta que se auto-concede permisos no puede predicar consentimiento.
 */
export const PAGE_GUARD_DEFAULTS = Object.freeze({
  pageGuardEnabled: false,
  pageGuardNotifications: false,
  pageGuardTrustedHosts: [],
  pageGuardRetentionHours: 24,
  pageGuardMaxEvents: PAGE_GUARD_LIMITS.maxEvents,
});

const STORAGE_EVENTS = 'pageGuardEvents';

/** Ventana en la que una ventana real del navegador "explica" el overlay. */
const NATIVE_WINDOW_WINDOW_MS = 8000;

/** Avisos maximos por pestaña y minuto. Nadie recibe una tormenta. */
const MAX_ALERTS_PER_TAB_PER_MINUTE = 3;

// ── Estado en memoria (vive lo que vive el service worker) ───────────────────
//
// A proposito NO se persiste nada indexado por pestaña: un id de pestaña es un
// identificador de sesion de navegacion, y guardarlo en disco convertiria el
// historial de amenazas en un historial de navegacion.

const memory = {
  listenersInstalled: false,
  /** Ventanas y pestañas reales creadas hace poco: [{ openerTabId, at }] */
  nativeWindows: [],
  /** tabId → Set de claves de deduplicacion ya avisadas en esta navegacion. */
  seenByTab: new Map(),
  /** tabId → marcas de tiempo de los avisos emitidos. */
  alertsByTab: new Map(),
  /** tabId → ultimo evento, para el popup y la pagina de evidencia. */
  lastByTab: new Map(),
};

// ── Ajustes ──────────────────────────────────────────────────────────────────

export async function getPageGuardSettings() {
  const stored = await chrome.storage.local.get(PAGE_GUARD_DEFAULTS);
  return {
    ...PAGE_GUARD_DEFAULTS,
    ...stored,
    pageGuardTrustedHosts: normalizeTrustedList(stored.pageGuardTrustedHosts),
  };
}

export async function setPageGuardSettings(patch) {
  const current = await getPageGuardSettings();
  const next = { ...current };

  if (typeof patch?.pageGuardEnabled === 'boolean') next.pageGuardEnabled = patch.pageGuardEnabled;
  if (typeof patch?.pageGuardNotifications === 'boolean') {
    next.pageGuardNotifications = patch.pageGuardNotifications;
  }
  if (Array.isArray(patch?.pageGuardTrustedHosts)) {
    next.pageGuardTrustedHosts = normalizeTrustedList(patch.pageGuardTrustedHosts);
  }
  if (Number.isFinite(patch?.pageGuardRetentionHours)) {
    next.pageGuardRetentionHours = Math.min(24 * 30, Math.max(1, Math.round(patch.pageGuardRetentionHours)));
  }

  await chrome.storage.local.set(next);
  await syncPageGuardListeners(next);
  await broadcastState(next.pageGuardEnabled);
  return next;
}

function normalizeTrustedList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(normalizeHostname).filter(Boolean))].slice(0, 100);
}

/** Añade un dominio a la lista local de confianza del usuario. */
export async function trustHost(host) {
  const clean = normalizeHostname(host);
  if (!clean) return getPageGuardSettings();
  const settings = await getPageGuardSettings();
  const next = await setPageGuardSettings({
    pageGuardTrustedHosts: [...settings.pageGuardTrustedHosts, clean],
  });
  // Lo ya avisado para ese dominio deja de tener sentido.
  await removeEventsForHost(clean);
  return next;
}

// ── Escuchas de ventana y pestaña ────────────────────────────────────────────
//
// Se instalan SOLO mientras la proteccion esta activa. Con Browser Guard
// apagado, la extension no observa la creacion de ventanas ni de pestañas.

/**
 * Instala o retira las escuchas de ventana y pestaña segun el ajuste.
 *
 * Es el interruptor real de la observacion, y por eso importa que sea
 * simetrico: al APAGAR no basta con dejar de escuchar — se vacia ademas todo el
 * estado en memoria (ventanas correlacionadas, avisos por pestaña, ultimo
 * evento). Apagar la proteccion tiene que dejar a la extension como si nunca la
 * hubieran encendido.
 *
 * Idempotente: llamarla dos veces con el mismo estado no duplica listeners.
 *
 * @param {object} [settings] ajustes ya leidos; si falta, se leen del storage
 * @returns {Promise<void>}
 */
export async function syncPageGuardListeners(settings) {
  const cfg = settings ?? (await getPageGuardSettings());

  if (!cfg.pageGuardEnabled) {
    if (memory.listenersInstalled) {
      chrome.tabs.onCreated.removeListener(onTabCreated);
      chrome.tabs.onUpdated.removeListener(onTabUpdated);
      chrome.tabs.onRemoved.removeListener(onTabRemoved);
      chrome.windows?.onCreated?.removeListener(onWindowCreated);
      memory.listenersInstalled = false;
    }
    memory.nativeWindows = [];
    memory.seenByTab.clear();
    memory.alertsByTab.clear();
    memory.lastByTab.clear();
    return;
  }

  if (memory.listenersInstalled) return;
  chrome.tabs.onCreated.addListener(onTabCreated);
  chrome.tabs.onUpdated.addListener(onTabUpdated);
  chrome.tabs.onRemoved.addListener(onTabRemoved);
  chrome.windows?.onCreated?.addListener(onWindowCreated);
  memory.listenersInstalled = true;
}

function rememberNativeWindow(openerTabId) {
  const now = Date.now();
  memory.nativeWindows = memory.nativeWindows.filter((w) => now - w.at < NATIVE_WINDOW_WINDOW_MS);
  memory.nativeWindows.push({ openerTabId: Number.isInteger(openerTabId) ? openerTabId : null, at: now });
  if (memory.nativeWindows.length > 40) memory.nativeWindows.shift();
}

function onTabCreated(tab) {
  rememberNativeWindow(tab?.openerTabId);
}

function onWindowCreated() {
  rememberNativeWindow(null);
}

function onTabUpdated(tabId, changeInfo) {
  // Al navegar, lo observado en la pagina anterior deja de aplicar.
  if (changeInfo?.url) {
    memory.seenByTab.delete(tabId);
    memory.lastByTab.delete(tabId);
    clearBadge(tabId);
  }
}

function onTabRemoved(tabId) {
  memory.seenByTab.delete(tabId);
  memory.alertsByTab.delete(tabId);
  memory.lastByTab.delete(tabId);
}

/**
 * ¿Hubo una ventana o pestaña real correlacionada con esta pestaña?
 *
 * `openerTabId` cuando el navegador lo da; si no, basta con que se haya creado
 * CUALQUIER ventana real en la ventana de tiempo. Se prefiere equivocarse
 * hacia "si hubo popup real" — es decir, hacia NO acusar.
 */
function nativePopupObservedFor(tabId) {
  const now = Date.now();
  memory.nativeWindows = memory.nativeWindows.filter((w) => now - w.at < NATIVE_WINDOW_WINDOW_MS);
  return memory.nativeWindows.some((w) => w.openerTabId === null || w.openerTabId === tabId);
}

// ── Validacion del mensaje ───────────────────────────────────────────────────

/**
 * Valida el descriptor recibido de un content script.
 *
 * Se descarta toda clave desconocida, se acotan longitudes y arreglos, y se
 * rechaza cualquier intento de declarar el propio origen: el dominio real lo
 * pone el service worker, no la pagina.
 *
 * @param {unknown} raw
 * @returns {object|null}
 */
export function validateDescriptor(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const out = {};
  for (const key of PAGE_GUARD_DESCRIPTOR_KEYS) {
    if (!(key in raw)) continue;
    out[key] = raw[key];
  }

  // Rasgos: solo booleanos de la lista conocida.
  const features = {};
  const rawFeatures = out.features && typeof out.features === 'object' ? out.features : {};
  for (const key of PAGE_GUARD_FEATURE_KEYS) {
    if (rawFeatures[key] === true) features[key] = true;
  }
  out.features = features;

  // Hosts declarados: acotados, normalizados y sin repetir.
  out.claimedHosts = Array.isArray(out.claimedHosts)
    ? [...new Set(
        out.claimedHosts
          .slice(0, PAGE_GUARD_LIMITS.maxClaimedHosts * 4)
          .map((h) => (typeof h === 'string' ? h.slice(0, PAGE_GUARD_LIMITS.maxHostLength) : ''))
          .map(normalizeHostname)
          .filter(Boolean),
      )].slice(0, PAGE_GUARD_LIMITS.maxClaimedHosts)
    : [];

  if (typeof out.candidateId !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(out.candidateId)) {
    out.candidateId = '';
  }

  if (typeof out.observedAt !== 'string' || !Number.isFinite(Date.parse(out.observedAt))) return null;

  out.detector = Number.isInteger(out.detector) ? Math.min(1000, Math.max(0, out.detector)) : 0;
  out.geometry = out.geometry && typeof out.geometry === 'object' ? out.geometry : {};
  out.counts = out.counts && typeof out.counts === 'object' ? out.counts : {};

  return out;
}

// ── Manejo de un aviso ───────────────────────────────────────────────────────

/**
 * Procesa un aviso de un content script propio.
 *
 * @param {object} message
 * @param {object} sender
 * @returns {Promise<{enabled: boolean, accepted?: boolean, level?: string}>}
 */
export async function handlePageGuardReport(message, sender) {
  // Solo content scripts de ESTA extension, y solo desde una pestaña real.
  if (sender?.id && sender.id !== chrome.runtime.id) return { enabled: false };
  if (!sender?.tab || !Number.isInteger(sender.tab.id)) return { enabled: false };

  const settings = await getPageGuardSettings();
  if (!settings.pageGuardEnabled) return { enabled: false };

  const descriptor = validateDescriptor(message?.descriptor);
  if (!descriptor) return { enabled: true, accepted: false };

  // El dominio real SIEMPRE sale de la pestaña. Nunca del mensaje.
  const actualHost = normalizeHostname(hostOf(sender.tab.url));
  if (!actualHost) return { enabled: true, accepted: false };

  const tabId = sender.tab.id;

  const event = evaluatePageGuard(
    {
      ...descriptor,
      actualHost,
      noNativePopupObserved: !nativePopupObservedFor(tabId),
    },
    { trustedHosts: settings.pageGuardTrustedHosts },
  );

  if (!event || event.level === PAGE_GUARD_LEVEL.NONE) return { enabled: true, accepted: true, level: 'none' };

  // ── deduplicacion por pestaña y candidato ─────────────────────────────────
  const key = dedupeKey(event);
  const seen = memory.seenByTab.get(tabId) ?? new Set();
  if (seen.has(key)) return { enabled: true, accepted: true, level: 'duplicate' };
  seen.add(key);
  memory.seenByTab.set(tabId, seen);

  // ── freno de tormenta ─────────────────────────────────────────────────────
  const now = Date.now();
  const alerts = (memory.alertsByTab.get(tabId) ?? []).filter((t) => now - t < 60_000);
  if (alerts.length >= MAX_ALERTS_PER_TAB_PER_MINUTE) {
    memory.alertsByTab.set(tabId, alerts);
    return { enabled: true, accepted: true, level: 'throttled' };
  }
  alerts.push(now);
  memory.alertsByTab.set(tabId, alerts);

  memory.lastByTab.set(tabId, event);

  await persistEvent(event, settings);
  await paintTabBadge(tabId, event);
  await maybeNotify(event, settings);

  return { enabled: true, accepted: true, level: event.level };
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return '';
  }
}

// ── Persistencia minima ──────────────────────────────────────────────────────

/**
 * Guarda un evento sospechoso.
 *
 * NO se guarda cada navegacion ni cada analisis limpio: solo lo que supera el
 * umbral de advertencia. Sin rutas, sin query strings, sin fragmentos, sin
 * titulos de pagina, sin texto libre y sin identificadores de pestaña.
 */
async function persistEvent(event, settings) {
  const stored = await readEvents();
  const normalized = normalizePageThreatEvent(event);
  if (!normalized) return;

  const key = dedupeKey(normalized);
  const withoutDuplicate = stored.filter((e) => dedupeKey(e) !== key);

  const next = prunePageThreatEvents(
    [normalized, ...withoutDuplicate],
    settings.pageGuardRetentionHours,
  ).slice(0, Math.min(PAGE_GUARD_LIMITS.maxEvents, settings.pageGuardMaxEvents));

  await chrome.storage.local.set({ [STORAGE_EVENTS]: next });
}

/** Lee los eventos ya normalizados y sin caducar. */
export async function readEvents() {
  const stored = await chrome.storage.local.get({ [STORAGE_EVENTS]: [] });
  const settings = await getPageGuardSettings();
  const items = Array.isArray(stored[STORAGE_EVENTS]) ? stored[STORAGE_EVENTS] : [];
  return prunePageThreatEvents(
    items.map((e) => normalizePageThreatEvent(e)).filter(Boolean),
    settings.pageGuardRetentionHours,
  );
}

/** Borra el historial de Browser Guard. Accion explicita del usuario. */
export async function clearEvents() {
  await chrome.storage.local.set({ [STORAGE_EVENTS]: [] });
  memory.lastByTab.clear();
  memory.seenByTab.clear();
  for (const tabId of [...memory.alertsByTab.keys()]) clearBadge(tabId);
  memory.alertsByTab.clear();
}

async function removeEventsForHost(host) {
  const stored = await readEvents();
  await chrome.storage.local.set({
    [STORAGE_EVENTS]: stored.filter((e) => e.actualHost !== host),
  });
}

// ── Superficie para el snapshot ──────────────────────────────────────────────

/**
 * Superficie `pageThreats` del snapshot.
 *
 * Cuando la proteccion esta apagada NO se devuelve una lista vacia: se dice que
 * no esta disponible y por que. Un cero que en realidad significa "no mire" es
 * la mentira que este producto no comete.
 */
export async function collectPageThreats() {
  const settings = await getPageGuardSettings();

  if (!settings.pageGuardEnabled) {
    return { available: false, reason: 'browser-guard-desactivado-por-el-usuario', items: [] };
  }

  return {
    available: true,
    reason: `solo-eventos-sospechosos: retencion ${settings.pageGuardRetentionHours} h, maximo ${settings.pageGuardMaxEvents}`,
    items: await readEvents(),
  };
}

// ── Superficies de aviso controladas por la extension ────────────────────────
//
// La advertencia NUNCA se dibuja dentro del DOM de la pagina atacante: esa
// pagina controla su propio DOM y podria taparla, imitarla o borrarla.

async function paintTabBadge(tabId, event) {
  try {
    await chrome.action.setBadgeText({ tabId, text: event.level === PAGE_GUARD_LEVEL.CRITICAL ? '!!' : '!' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#f85149' });
    await chrome.action.setTitle({
      tabId,
      title: titleFor(event),
    });
  } catch {
    // Sin barra de accion disponible en esta pestaña: no es critico.
  }
}

function clearBadge(tabId) {
  try {
    chrome.action.setBadgeText({ tabId, text: '' });
    chrome.action.setTitle({ tabId, title: 'RootCause Web Inspector' });
  } catch {
    // La pestaña ya no existe.
  }
}

/** Texto del aviso. Deliberadamente dice "posible", no "confirmado". */
export function titleFor(event) {
  const claimed = event.claimedHosts?.length ? event.claimedHosts.join(', ') : '—';
  return event.kind === PAGE_GUARD_KINDS.BROWSER_IN_BROWSER
    ? [
        '⚠ Posible ventana falsa del navegador',
        `Dominio real: ${event.actualHost}`,
        `La ventana dice ser: ${claimed}`,
        'No escribas contraseña, OTP ni datos de pago.',
        'Deteccion heuristica — abre el popup de RootCause para ver la evidencia.',
      ].join('\n')
    : [
        '⚠ Dominio parecido a un proveedor conocido',
        `Dominio real: ${event.actualHost}`,
        'No escribas contraseña, OTP ni datos de pago.',
        'Deteccion heuristica — abre el popup de RootCause para ver la evidencia.',
      ].join('\n');
}

/**
 * Notificacion del sistema, si y solo si el usuario concedio el permiso
 * OPCIONAL `notifications`. Sin el, la deteccion sigue funcionando entera por
 * badge y por popup: el permiso mejora el aviso, no lo habilita.
 */
async function maybeNotify(event, settings) {
  if (!settings.pageGuardNotifications) return;
  if (!globalThis.chrome?.notifications) return;

  try {
    const granted = await chrome.permissions.contains({ permissions: ['notifications'] });
    if (!granted) return;

    await chrome.notifications.create(`rootcause-page-guard-${event.eventId}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: event.kind === PAGE_GUARD_KINDS.BROWSER_IN_BROWSER
        ? 'RootCause — posible ventana falsa'
        : 'RootCause — dominio parecido a uno conocido',
      message: titleFor(event),
      priority: 2,
    });
  } catch {
    // Notificaciones no disponibles: badge y popup siguen avisando igual.
  }
}

async function broadcastState(enabled) {
  try {
    for (const tab of await chrome.tabs.query({})) {
      if (!tab.id || !tab.url?.startsWith('http')) continue;
      chrome.tabs.sendMessage(tab.id, { type: 'page-guard/state', enabled }).catch(() => {});
    }
  } catch {
    // Sin permiso de pestañas o sin pestañas: el proximo `document_start` ya
    // preguntara por su cuenta.
  }
}

// ── Estado para el popup y la pagina de evidencia ────────────────────────────

/**
 * Estado que ve el popup: ajustes, ultimo evento de la pestaña activa y
 * recuento total.
 */
export async function pageGuardState(tabId) {
  const settings = await getPageGuardSettings();
  const events = await readEvents();

  let lastEvent = Number.isInteger(tabId) ? memory.lastByTab.get(tabId) ?? null : null;

  // El service worker se duerme y pierde el mapa en memoria. Como respaldo se
  // busca por dominio de la pestaña activa — nunca por un id persistido.
  if (!lastEvent && Number.isInteger(tabId)) {
    try {
      const tab = await chrome.tabs.get(tabId);
      const host = normalizeHostname(hostOf(tab?.url));
      lastEvent = host ? events.find((e) => e.actualHost === host) ?? null : null;
    } catch {
      lastEvent = null;
    }
  }

  let notificationsGranted = false;
  try {
    notificationsGranted = await chrome.permissions.contains({ permissions: ['notifications'] });
  } catch {
    notificationsGranted = false;
  }

  return { settings, lastEvent, events, notificationsGranted };
}
