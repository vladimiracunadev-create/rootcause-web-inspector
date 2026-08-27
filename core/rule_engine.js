// ─────────────────────────────────────────────────────────────────────────────
// Motor de reglas — RootCause Web Inspector
//
// JavaScript puro, sin dependencias y sin acceso a red, disco ni APIs del
// navegador: entra un Snapshot, sale un veredicto con hallazgos. Por eso se
// puede probar entero con `node --test`, sin navegador y sin extension.
//
// Es el mismo principio del rule engine de la edicion Windows (Rust) y de la
// Mobile (Dart), portado a la superficie que importa aqui: lo que el navegador
// guarda, lo que deja entrar y lo que deja salir.
//
// Dieciseis familias de regla. Ninguna promete mas de lo que la evidencia
// sostiene, y las dos de Browser Guard son explicitamente HEURISTICAS: dicen
// "posible", no "confirmado", y declaran en que se apoyan.
// ─────────────────────────────────────────────────────────────────────────────

import { SEVERITY, makeFinding, summarize, normalizeSnapshot, SURFACES } from './models.js';
import {
  resolveConfig,
  pageGuardThresholdsFrom,
  MAIL_PROVIDERS,
  TRACKER_DOMAINS,
  RISKY_EXTENSION_PERMISSIONS,
  DANGEROUS_SITE_PERMISSIONS,
  EXECUTABLE_EXTENSIONS,
} from './config.js';
import {
  PAGE_GUARD_KINDS,
  PAGE_GUARD_LEVEL,
  scorePageGuardSignals,
} from './page_guard_engine.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// ── utilidades de dominio ────────────────────────────────────────────────────

/** Quita el punto inicial de un dominio de cookie (`.github.com` → `github.com`). */
export function cleanDomain(domain) {
  return String(domain ?? '').replace(/^\./, '').toLowerCase();
}

/** ¿`domain` es igual a `suffix` o un subdominio suyo? */
export function domainMatches(domain, suffix) {
  const d = cleanDomain(domain);
  const s = cleanDomain(suffix);
  return d === s || d.endsWith(`.${s}`);
}

/** Proveedor de correo al que pertenece un dominio, o null. */
export function mailProviderFor(domain) {
  return MAIL_PROVIDERS.find((p) => p.domains.some((d) => domainMatches(domain, d))) ?? null;
}

/** ¿El dominio corresponde a un rastreador conocido de la lista del repo? */
export function isTrackerDomain(domain) {
  return TRACKER_DOMAINS.some((t) => domainMatches(domain, t));
}

/** Origenes locales: no se juzgan (son tus propios servidores de desarrollo). */
function isLocalDomain(domain) {
  const d = cleanDomain(domain);
  return d === 'localhost' || d === '127.0.0.1' || d === '::1' || d.endsWith('.local') || d.endsWith('.localhost');
}

/** Extension de archivo en minusculas, sin punto. */
export function fileExtension(filename) {
  const base = String(filename ?? '').split(/[\\/]/).pop() ?? '';
  const idx = base.lastIndexOf('.');
  return idx > 0 ? base.slice(idx + 1).toLowerCase() : '';
}

/** ¿El archivo ejecuta codigo al abrirse? */
export function isExecutableFile(filename) {
  return EXECUTABLE_EXTENSIONS.includes(fileExtension(filename));
}

/**
 * Puntaje de riesgo (0-100) de una extension a partir de sus permisos.
 *
 * No mide intencion — mide CAPACIDAD. Una extension con `<all_urls>` +
 * `cookies` puede leer la sesion de tu banco aunque nunca lo haga. El puntaje
 * dice cuanto podria hacer si quisiera o si la comprometieran.
 */
export function extensionRiskScore(extension) {
  const perms = [
    ...(extension?.permissions ?? []),
    ...(extension?.hostPermissions ?? []),
  ];
  let score = 0;
  const matched = [];

  for (const perm of perms) {
    const key = perm === '*://*/*' || perm === 'http://*/*' || perm === 'https://*/*' ? '<all_urls>' : perm;
    const weight = RISKY_EXTENSION_PERMISSIONS[key];
    if (weight) {
      score += weight;
      matched.push(key);
    }
  }

  return { score: Math.min(100, score), matched: [...new Set(matched)] };
}

// ── reglas ───────────────────────────────────────────────────────────────────

/**
 * Reglas 1-3 · Cookies — lo que el navegador guarda y reenvia solo.
 *
 * Regla de negocio: los origenes locales (`localhost`, `127.0.0.1`, `*.local`)
 * se excluyen antes de juzgar nada. Son el entorno de desarrollo del propio
 * usuario y acusarlos convertiria el semaforo en ruido para cualquiera que
 * programe.
 *
 * Emite `cookie-insecure` (escala a critico si la cookie sin `Secure` pertenece
 * a un proveedor de correo), `cookie-tracker` (severidad por umbral) y
 * `cookie-longlived`.
 *
 * @param {Snapshot} snapshot snapshot ya normalizado
 * @param {object} cfg        configuracion resuelta (`resolveConfig`)
 * @param {Finding[]} findings acumulador — SE MUTA: es el efecto secundario
 *                             deliberado de toda regla de este archivo
 * @returns {void} sale sin tocar nada si la superficie no estaba disponible
 */
function ruleCookies(snapshot, cfg, findings) {
  const surface = snapshot.cookies;
  if (!surface.available) return;

  const items = surface.items.filter((c) => !isLocalDomain(c.domain));

  // 1 · cookie-insecure — viaja sin exigir HTTPS.
  const insecure = items.filter((c) => c.secure === false);
  if (insecure.length > 0) {
    const onMail = insecure.filter((c) => mailProviderFor(c.domain));
    findings.push(makeFinding({
      id: 'cookie-insecure',
      severity: onMail.length > 0 ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'cookies',
      subjects: [...new Set(insecure.map((c) => cleanDomain(c.domain)))].slice(0, 10),
      evidence: {
        count: insecure.length,
        onMailProviders: onMail.length,
        sample: insecure.slice(0, 5).map((c) => `${cleanDomain(c.domain)} · ${c.name}`),
      },
    }));
  }

  // 2 · cookie-tracker — superficie de rastreo persistente.
  const trackers = items.filter((c) => isTrackerDomain(c.domain));
  if (trackers.length > 0) {
    let severity = SEVERITY.INFO;
    if (trackers.length >= cfg.cookieThirdPartyCritical) severity = SEVERITY.CRITICAL;
    else if (trackers.length >= cfg.cookieThirdPartyWarning) severity = SEVERITY.WARNING;

    const byDomain = countBy(trackers, (c) => cleanDomain(c.domain));
    findings.push(makeFinding({
      id: 'cookie-tracker',
      severity,
      surface: 'cookies',
      subjects: topKeys(byDomain, 10),
      evidence: {
        count: trackers.length,
        distinctDomains: Object.keys(byDomain).length,
        thresholdWarning: cfg.cookieThirdPartyWarning,
        thresholdCritical: cfg.cookieThirdPartyCritical,
        top: topKeys(byDomain, 5).map((d) => `${d} (${byDomain[d]})`),
      },
    }));
  }

  // 3 · cookie-longlived — te reconoce durante mas de un año.
  const longLived = items.filter((c) => Number(c.expiresDays) > cfg.cookieLongLivedDays);
  if (longLived.length > 0) {
    findings.push(makeFinding({
      id: 'cookie-longlived',
      severity: SEVERITY.WARNING,
      surface: 'cookies',
      subjects: [...new Set(longLived.map((c) => cleanDomain(c.domain)))].slice(0, 10),
      evidence: {
        count: longLived.length,
        thresholdDays: cfg.cookieLongLivedDays,
        maxDays: Math.round(Math.max(...longLived.map((c) => Number(c.expiresDays) || 0))),
        sample: longLived
          .slice()
          .sort((a, b) => Number(b.expiresDays) - Number(a.expiresDays))
          .slice(0, 5)
          .map((c) => `${cleanDomain(c.domain)} · ${Math.round(Number(c.expiresDays))} d`),
      },
    }));
  }
}

/**
 * Reglas 4-5 · Sesiones de correo vivas en este navegador.
 *
 * Regla de negocio: `mail-session-open` es INFORMATIVO a proposito — tener el
 * correo abierto no es una falta, es contexto que cambia el riesgo de todo lo
 * demas. `mail-session-insecure` en cambio es CRITICO siempre: el correo es
 * donde llegan los enlaces de recuperacion de contraseña del resto de servicios.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleMailSessions(snapshot, cfg, findings) {
  const surface = snapshot.mailSessions;
  if (!surface.available) return;

  const active = surface.items.filter((s) => s.active);
  if (active.length === 0) return;

  // 4 · mail-session-open — contexto, no acusacion. Saber que hay una sesion
  // de correo viva en este equipo es lo primero que cambia si el equipo se
  // comparte, se presta o se pierde.
  findings.push(makeFinding({
    id: 'mail-session-open',
    severity: SEVERITY.INFO,
    surface: 'mailSessions',
    subjects: active.map((s) => s.label ?? s.provider),
    evidence: {
      count: active.length,
      providers: active.map((s) => `${s.label ?? s.provider} (${s.cookieCount} cookies)`),
    },
  }));

  // 5 · mail-session-insecure — una sesion de correo con cookies sin Secure es
  // la puerta de entrada mas rentable que existe: el correo es donde llegan
  // TODOS los enlaces de recuperacion de contraseña de todo lo demas.
  const insecure = active.filter((s) => Number(s.insecureCookies) > 0);
  if (insecure.length > 0) {
    findings.push(makeFinding({
      id: 'mail-session-insecure',
      severity: SEVERITY.CRITICAL,
      surface: 'mailSessions',
      subjects: insecure.map((s) => s.label ?? s.provider),
      evidence: {
        count: insecure.length,
        detail: insecure.map((s) => `${s.label ?? s.provider}: ${s.insecureCookies} cookie(s) sin Secure`),
      },
    }));
  }
}

/**
 * Reglas 6-7 · Extensiones instaladas.
 *
 * Mide CAPACIDAD concedida, nunca comportamiento observado: una extension con
 * `<all_urls>` + `cookies` puede leer la sesion de tu banco aunque jamas lo
 * haga. Las desactivadas quedan fuera (no pueden hacer nada) y el propio
 * colector tambien, marcado con `isSelf` — decision documentada en
 * `docs/LIMITACIONES.md`, no escondida: su fila sigue visible en el panel.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg umbrales `extensionRiskWarning` / `extensionRiskCritical`
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleExtensions(snapshot, cfg, findings) {
  const surface = snapshot.extensions;
  if (!surface.available) return;

  // El colector de RootCause se incluye a si mismo en la lista y el panel
  // muestra su puntaje como el de cualquier otra. Lo que si queda fuera es la
  // REGLA: acusarse a si misma cada captura convertiria el semaforo en ruido
  // permanente. La decision esta documentada en docs/LIMITACIONES.md, no
  // escondida — su fila sigue visible en la pestaña Extensiones.
  const enabled = surface.items.filter((e) => e.enabled !== false && e.isSelf !== true);

  // 6 · extension-risky — capacidad concedida, no comportamiento observado.
  const scored = enabled
    .map((e) => ({ ext: e, ...extensionRiskScore(e) }))
    .filter((e) => e.score >= cfg.extensionRiskWarning)
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    const worst = scored[0].score;
    findings.push(makeFinding({
      id: 'extension-risky',
      severity: worst >= cfg.extensionRiskCritical ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'extensions',
      subjects: scored.map((s) => s.ext.name).slice(0, 10),
      evidence: {
        count: scored.length,
        maxScore: worst,
        thresholdWarning: cfg.extensionRiskWarning,
        thresholdCritical: cfg.extensionRiskCritical,
        detail: scored.slice(0, 5).map((s) => `${s.ext.name} — ${s.score}/100 · ${s.matched.join(', ')}`),
      },
    }));
  }

  // 7 · extension-sideloaded — instalada fuera de la tienda.
  const sideloaded = enabled.filter((e) => e.installType === 'sideload' || e.installType === 'development');
  if (sideloaded.length > 0) {
    const anyRisky = sideloaded.some((e) => extensionRiskScore(e).score >= cfg.extensionRiskCritical);
    findings.push(makeFinding({
      id: 'extension-sideloaded',
      severity: anyRisky ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'extensions',
      subjects: sideloaded.map((e) => e.name),
      evidence: {
        count: sideloaded.length,
        detail: sideloaded.map((e) => `${e.name} — origen: ${e.installType}`),
      },
    }));
  }
}

/**
 * Reglas 8-9 · Lo que entro al equipo por el navegador.
 *
 * Precondicion tacita y deliberada: una descarga con `startTime` ilegible se
 * CONSERVA en vez de descartarse. Preferir el falso positivo al silencio es la
 * postura correcta aqui — un ejecutable sin fecha valida sigue estando en el
 * disco.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg umbrales `downloadWindowDays` / `downloadExecutableCritical`
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleDownloads(snapshot, cfg, findings) {
  const surface = snapshot.downloads;
  if (!surface.available) return;

  const cutoff = Date.now() - cfg.downloadWindowDays * DAY_MS;
  const recent = surface.items.filter((d) => {
    const t = Date.parse(d.startTime ?? '');
    return Number.isNaN(t) ? true : t >= cutoff;
  });

  // 8 · download-executable — literalmente lo que entra a tu equipo desde el
  // navegador y puede ejecutarse. No dice que sea malware: dice que ahi esta.
  const executables = recent.filter((d) => isExecutableFile(d.filename));
  if (executables.length > 0) {
    findings.push(makeFinding({
      id: 'download-executable',
      severity: executables.length >= cfg.downloadExecutableCritical ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'downloads',
      subjects: executables.map((d) => baseName(d.filename)).slice(0, 10),
      evidence: {
        count: executables.length,
        windowDays: cfg.downloadWindowDays,
        threshold: cfg.downloadExecutableCritical,
        detail: executables.slice(0, 5).map((d) => `${baseName(d.filename)} ← ${originOf(d.url)}`),
      },
    }));
  }

  // 9 · download-insecure-origin — descargado por HTTP: manipulable en transito.
  const overHttp = recent.filter((d) => String(d.url ?? '').startsWith('http://') && !isLocalDomain(hostOf(d.url)));
  if (overHttp.length > 0) {
    const anyExecutable = overHttp.some((d) => isExecutableFile(d.filename));
    findings.push(makeFinding({
      id: 'download-insecure-origin',
      severity: anyExecutable ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'downloads',
      subjects: [...new Set(overHttp.map((d) => hostOf(d.url)))].slice(0, 10),
      evidence: {
        count: overHttp.length,
        executables: overHttp.filter((d) => isExecutableFile(d.filename)).length,
        detail: overHttp.slice(0, 5).map((d) => `${baseName(d.filename)} ← ${originOf(d.url)}`),
      },
    }));
  }
}

/**
 * Reglas 10-11 · Permisos de sitio concedidos de forma permanente.
 *
 * Solo se juzga lo concedido (`state === 'allow'`). Camara, microfono y
 * ubicacion son ADVERTENCIA; las notificaciones se separan como INFORMATIVO
 * porque son un canal legitimo de uso masivo y mezclarlas con los sensores
 * inflaria el semaforo de casi cualquiera.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg no se usa hoy; se mantiene por uniformidad de la firma
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleSitePermissions(snapshot, cfg, findings) {
  const surface = snapshot.sitePermissions;
  if (!surface.available) return;

  const granted = surface.items.filter((p) => p.state === 'allow');

  // 10 · site-permission-dangerous — sensores concedidos a un sitio web.
  const sensors = granted.filter((p) => DANGEROUS_SITE_PERMISSIONS.includes(p.permission) && p.permission !== 'notifications');
  if (sensors.length > 0) {
    findings.push(makeFinding({
      id: 'site-permission-dangerous',
      severity: SEVERITY.WARNING,
      surface: 'sitePermissions',
      subjects: [...new Set(sensors.map((p) => p.origin))].slice(0, 10),
      evidence: {
        count: sensors.length,
        detail: sensors.slice(0, 8).map((p) => `${p.origin} → ${p.permission}`),
      },
    }));
  }

  const notifications = granted.filter((p) => p.permission === 'notifications');
  if (notifications.length > 0) {
    findings.push(makeFinding({
      id: 'site-permission-notifications',
      severity: SEVERITY.INFO,
      surface: 'sitePermissions',
      subjects: notifications.map((p) => p.origin).slice(0, 10),
      evidence: { count: notifications.length },
    }));
  }
}

/**
 * Regla 12 · Origenes que acumulan mucho almacenamiento local.
 *
 * Señal ambigua por naturaleza y por eso nunca pasa de ADVERTENCIA: puede ser
 * una aplicacion web legitima o los restos de un sitio que ya no se usa. El
 * hallazgo aporta el dato y deja la lectura al usuario.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg umbral `storageHeavyMb`
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleStorage(snapshot, cfg, findings) {
  const surface = snapshot.storage;
  if (!surface.available) return;

  // 11 · storage-heavy-origin — un origen guardando mucho mas de lo esperable.
  const heavy = surface.items
    .filter((s) => Number(s.bytes) / (1024 * 1024) >= cfg.storageHeavyMb)
    .sort((a, b) => Number(b.bytes) - Number(a.bytes));

  if (heavy.length > 0) {
    findings.push(makeFinding({
      id: 'storage-heavy-origin',
      severity: SEVERITY.WARNING,
      surface: 'storage',
      subjects: heavy.map((s) => s.origin).slice(0, 10),
      evidence: {
        count: heavy.length,
        thresholdMb: cfg.storageHeavyMb,
        detail: heavy.slice(0, 5).map((s) => `${s.origin} — ${mb(s.bytes)} MB`),
      },
    }));
  }
}

/**
 * Regla 13 · Variables del propio navegador que amplian la exposicion.
 *
 * Un `thirdPartyCookies` en `'unknown'` NO produce hallazgo: sin el permiso
 * `privacy` el colector no puede saberlo, y afirmar algo sin poder mirarlo
 * seria justo lo que este producto no hace.
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg no se usa hoy; firma uniforme con el resto de reglas
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleBrowserSurface(snapshot, cfg, findings) {
  const b = snapshot.browser ?? {};

  // 12 · browser-surface-exposed — las variables del propio navegador.
  const issues = [];
  if (b.thirdPartyCookies === 'allowed') issues.push('cookies-de-terceros-permitidas');
  if (b.doNotTrack === false || b.doNotTrack === '0') issues.push('do-not-track-desactivado');
  if (b.cookiesEnabled === false) issues.push('cookies-deshabilitadas');

  if (issues.length > 0) {
    findings.push(makeFinding({
      id: 'browser-surface-exposed',
      severity: b.thirdPartyCookies === 'allowed' ? SEVERITY.WARNING : SEVERITY.INFO,
      surface: 'browser',
      subjects: issues,
      evidence: {
        browser: `${b.name ?? 'desconocido'} ${b.version ?? ''}`.trim(),
        platform: b.platform ?? '',
        issues,
      },
    }));
  }
}

/**
 * 15 y 16 · Browser Guard — paginas que simulan una ventana del navegador y
 * dominios que imitan a un proveedor de identidad protegido.
 *
 * El core NUNCA confia en el puntaje que manda la extension: lo RECALCULA
 * desde las señales con `scorePageGuardSignals()`. Un emisor manipulado que
 * mande `score: 100` con una sola señal debil sale con el puntaje que le toca.
 */
function rulePageThreats(snapshot, cfg, findings) {
  const surface = snapshot.pageThreats;
  if (!surface.available) return;

  const thresholds = pageGuardThresholdsFrom(cfg);

  // Se reevalua evento a evento y se descarta lo que no llega a advertencia.
  const scored = surface.items
    .map((event) => ({ event, ...scorePageGuardSignals(event.signals, thresholds) }))
    .filter((e) => e.level !== PAGE_GUARD_LEVEL.NONE);

  for (const kind of [PAGE_GUARD_KINDS.BROWSER_IN_BROWSER, PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN]) {
    const group = scored.filter((e) => e.event.kind === kind);
    if (group.length === 0) continue;

    const worst = group.reduce((a, b) => (b.score > a.score ? b : a));
    const critical = group.some((e) => e.level === PAGE_GUARD_LEVEL.CRITICAL);

    findings.push(makeFinding({
      id: kind,
      severity: critical ? SEVERITY.CRITICAL : SEVERITY.WARNING,
      surface: 'pageThreats',
      subjects: [...new Set(group.map((e) => e.event.actualHost))].slice(0, 10),
      evidence: {
        count: group.length,
        maxScore: worst.score,
        confidence: worst.confidence,
        thresholdWarning: thresholds.warning,
        thresholdCritical: thresholds.critical,
        families: [...new Set(group.flatMap((e) => e.families))].sort(),
        signals: [...new Set(group.flatMap((e) => e.signals))].sort(),
        detector: worst.event.detector ?? 0,
        detection: 'heuristica',
        detail: group.slice(0, 5).map((e) => {
          const claimed = e.event.claimedHosts?.length
            ? ` dice ser ${e.event.claimedHosts.join(', ')}`
            : ' sin dominio declarado en la ventana';
          return `${e.event.actualHost}${claimed} — ${e.score}/100 · confianza ${e.confidence}`;
        }),
      },
    }));
  }
}

/**
 * Regla 16 · Honestidad del diagnostico: superficies que no se pudieron leer.
 *
 * Es la regla que impide que un verde parcial se lea como un verde completo.
 * Severidad INFO (no ensucia el veredicto) pero el panel la usa para marcar el
 * resumen como «diagnostico PARCIAL».
 *
 * @param {Snapshot} snapshot
 * @param {object} cfg no se usa; firma uniforme
 * @param {Finding[]} findings acumulador que se muta
 * @returns {void}
 */
function ruleSurfaceAvailability(snapshot, cfg, findings) {
  // Un diagnostico parcial que se presenta como completo es peor que no
  // diagnosticar. Si una superficie no se pudo leer, se dice — y el veredicto
  // verde queda explicitamente marcado como verde PARCIAL en el panel.
  const missing = SURFACES.filter((s) => !snapshot[s]?.available);
  if (missing.length === 0) return;

  findings.push(makeFinding({
    id: 'surface-unavailable',
    severity: SEVERITY.INFO,
    surface: 'browser',
    subjects: missing,
    evidence: {
      count: missing.length,
      detail: missing.map((s) => `${s}: ${snapshot[s]?.reason || 'sin datos'}`),
    },
  }));
}

const RULES = [
  ruleCookies,
  ruleMailSessions,
  ruleExtensions,
  ruleDownloads,
  ruleSitePermissions,
  ruleStorage,
  rulePageThreats,
  ruleBrowserSurface,
  ruleSurfaceAvailability,
];

/**
 * Evalua un snapshot completo.
 *
 * @param {object} rawSnapshot  snapshot crudo (extension, demo o importado)
 * @param {object} [userConfig] umbrales del usuario
 * @returns {{verdict: string, score: number, findings: object[], snapshot: object, config: object}}
 */
export function evaluate(rawSnapshot, userConfig) {
  const snapshot = normalizeSnapshot(rawSnapshot);
  const cfg = resolveConfig(userConfig);
  const findings = [];

  for (const rule of RULES) rule(snapshot, cfg, findings);

  findings.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

  const { verdict, score } = summarize(findings);
  return { verdict, score, findings, snapshot, config: cfg };
}

// ── helpers internos ─────────────────────────────────────────────────────────

function severityRank(s) {
  return s === SEVERITY.CRITICAL ? 2 : s === SEVERITY.WARNING ? 1 : 0;
}

function countBy(list, keyFn) {
  const out = {};
  for (const item of list) {
    const k = keyFn(item);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function topKeys(counts, n) {
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, n);
}

function baseName(path) {
  return String(path ?? '').split(/[\\/]/).pop() ?? '';
}

function hostOf(url) {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return '';
  }
}

function originOf(url) {
  try {
    return new URL(String(url)).origin;
  } catch {
    return String(url ?? '').slice(0, 60);
  }
}

function mb(bytes) {
  return Math.round((Number(bytes) || 0) / (1024 * 1024));
}
