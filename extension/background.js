// ─────────────────────────────────────────────────────────────────────────────
// Service worker — extension RootCause Web Inspector
//
// Unico destino de red posible: http://127.0.0.1:<puerto>/api/snapshot.
// Esta escrito una sola vez, en `panelUrl()`, y la CSP de la extension
// (`connect-src http://127.0.0.1:* http://localhost:*`) impide fisicamente que
// haya otro. Ese es el claim central del producto y no depende de confiar en
// nadie: lo hace cumplir el propio navegador.
// ─────────────────────────────────────────────────────────────────────────────

import { captureSnapshot } from './collectors.js';
import {
  PAGE_GUARD_DEFAULTS,
  clearEvents,
  getPageGuardSettings,
  handlePageGuardReport,
  pageGuardState,
  setPageGuardSettings,
  syncPageGuardListeners,
  trustHost,
} from './page_guard_background.js';
import { PAGE_GUARD_LEVEL } from './page_guard_engine.js';

const DEFAULTS = {
  port: 7317,
  autoCapture: true,
  intervalMinutes: 30,
  downloadWindowDays: 30,
  ...PAGE_GUARD_DEFAULTS,
};

const ALARM = 'rootcause-auto-capture';

/**
 * Un evento critico de Browser Guard dispara una captura completa para que el
 * panel se entere sin que el usuario tenga que pulsar nada.
 *
 * Con debounce, y por el MISMO canal de siempre (`POST 127.0.0.1/api/snapshot`).
 * No se abre un canal nuevo, no se inventa una API y no aparece un destino de
 * red que no existiera antes.
 */
const CAPTURE_DEBOUNCE_MS = 4000;
let captureTimer = null;

function scheduleCapture() {
  clearTimeout(captureTimer);
  captureTimer = setTimeout(() => { captureAndSend(); }, CAPTURE_DEBOUNCE_MS);
}

// ── configuracion local de la extension ──────────────────────────────────────

export async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  return { ...DEFAULTS, ...stored };
}

async function setSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set(next);
  await syncAlarm(next);
  return next;
}

function panelUrl(port, path) {
  return `http://127.0.0.1:${port}${path}`;
}

// ── captura y envio ──────────────────────────────────────────────────────────

/**
 * Captura la superficie del navegador y la envia al panel local.
 * @returns {Promise<{ok: boolean, verdict?: string, error?: string}>}
 */
export async function captureAndSend() {
  const settings = await getSettings();

  let snapshot;
  try {
    snapshot = await captureSnapshot({ downloadWindowDays: settings.downloadWindowDays });
  } catch (err) {
    return fail(`No se pudo leer la superficie del navegador: ${err?.message ?? err}`);
  }

  try {
    const res = await fetch(panelUrl(settings.port, '/api/snapshot'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });

    if (!res.ok) return fail(`El panel respondio ${res.status}`);

    const result = await res.json();
    await chrome.storage.local.set({
      lastCapture: { at: new Date().toISOString(), verdict: result.verdict, findings: result.findings },
      lastError: null,
    });
    await paintBadge(result.verdict);
    return { ok: true, verdict: result.verdict, findings: result.findings };
  } catch (err) {
    // El caso habitual no es un fallo: es que el panel local no esta corriendo.
    return fail(`El panel local no responde en 127.0.0.1:${settings.port}. Arrancalo con "npm start".`);
  }
}

async function fail(message) {
  await chrome.storage.local.set({ lastError: { at: new Date().toISOString(), message } });
  await paintBadge(null);
  return { ok: false, error: message };
}

/** Color del icono segun el veredicto — el semaforo, en la barra del navegador. */
async function paintBadge(verdict) {
  const map = {
    normal: { text: 'OK', color: '#3fb950' },
    warning: { text: '!', color: '#d29922' },
    critical: { text: '!!', color: '#f85149' },
  };
  const badge = map[verdict] ?? { text: '?', color: '#8b949e' };
  try {
    await chrome.action.setBadgeText({ text: badge.text });
    await chrome.action.setBadgeBackgroundColor({ color: badge.color });
  } catch {
    // Sin barra de accion disponible: no es critico.
  }
}

// ── auto-captura ─────────────────────────────────────────────────────────────

async function syncAlarm(settings) {
  await chrome.alarms.clear(ALARM);
  if (settings.autoCapture) {
    chrome.alarms.create(ALARM, { periodInMinutes: Math.max(1, settings.intervalMinutes) });
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) captureAndSend();
});

chrome.runtime.onInstalled.addListener(async () => {
  await syncAlarm(await getSettings());
  await syncPageGuardListeners();
  await paintBadge(null);
});

chrome.runtime.onStartup.addListener(async () => {
  await syncAlarm(await getSettings());
  await syncPageGuardListeners();
});

// ── mensajes del popup ───────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case 'capture':
        sendResponse(await captureAndSend());
        break;
      case 'get-state':
        sendResponse({
          settings: await getSettings(),
          ...(await chrome.storage.local.get(['lastCapture', 'lastError'])),
        });
        break;
      case 'set-settings':
        sendResponse(await setSettings(message.patch ?? {}));
        break;

      // ── Browser Guard ─────────────────────────────────────────────────────
      //
      // `page-guard/enabled` es lo PRIMERO que pregunta cada content script al
      // arrancar. Si la respuesta es `false`, ese frame no instala observadores
      // y no mira el DOM.
      case 'page-guard/enabled':
        sendResponse({ enabled: (await getPageGuardSettings()).pageGuardEnabled === true });
        break;

      case 'page-guard/report': {
        const result = await handlePageGuardReport(message, sender);
        if (result?.level === PAGE_GUARD_LEVEL.CRITICAL) scheduleCapture();
        sendResponse(result);
        break;
      }

      case 'page-guard/state':
        sendResponse(await pageGuardState(message.tabId));
        break;

      case 'page-guard/set':
        sendResponse(await setPageGuardSettings(message.patch ?? {}));
        break;

      case 'page-guard/trust':
        sendResponse(await trustHost(message.host));
        break;

      case 'page-guard/clear':
        await clearEvents();
        sendResponse({ cleared: true });
        break;

      default:
        sendResponse({ error: 'unknown-message' });
    }
  })();
  return true; // respuesta asincrona
});
