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

const DEFAULTS = {
  port: 7317,
  autoCapture: true,
  intervalMinutes: 30,
  downloadWindowDays: 30,
};

const ALARM = 'rootcause-auto-capture';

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
  await paintBadge(null);
});

chrome.runtime.onStartup.addListener(async () => {
  await syncAlarm(await getSettings());
});

// ── mensajes del popup ───────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
      default:
        sendResponse({ error: 'unknown-message' });
    }
  })();
  return true; // respuesta asincrona
});
