// ─────────────────────────────────────────────────────────────────────────────
// Popup — extension RootCause Web Inspector
//
// No colecta ni envia nada por su cuenta: le pide al service worker que lo
// haga. Toda la superficie de permisos se usa desde un solo sitio.
// ─────────────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

const KIND_LABEL = {
  'browser-in-browser-suspected': '⚠ Posible ventana falsa del navegador',
  'phishing-lookalike-domain': '⚠ Dominio parecido a un proveedor conocido',
};

const LIGHTS = { normal: '🟢', warning: '🟡', critical: '🔴' };
const TITLES = { normal: 'Normal', warning: 'Advertencia', critical: 'Critico' };

function send(message) {
  return chrome.runtime.sendMessage(message);
}

function paint({ settings, lastCapture, lastError }) {
  $('port').value = settings.port;
  $('auto').checked = settings.autoCapture;
  $('interval').value = settings.intervalMinutes;

  if (lastCapture?.verdict) {
    $('verdict').dataset.verdict = lastCapture.verdict;
    $('light').textContent = LIGHTS[lastCapture.verdict] ?? '⚪';
    $('title').textContent = TITLES[lastCapture.verdict] ?? lastCapture.verdict;
    $('sub').textContent = `${lastCapture.findings ?? 0} hallazgo(s) · ${new Date(lastCapture.at).toLocaleString('es-CL')}`;
  }

  $('status').textContent = lastError
    ? `⚠ ${lastError.message}`
    : lastCapture
      ? `Última captura enviada al panel local.`
      : 'Sin captura todavía.';
}

// ── Browser Guard ────────────────────────────────────────────────────────────
//
// Todo lo que viene de una pagina observada se pinta con `textContent`. Un
// dominio observado es texto de un tercero: aqui no entra por innerHTML.

const guard = { tabId: null, lastEvent: null };

async function activeTabId() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id ?? null;
  } catch {
    return null;
  }
}

function paintGuard(state) {
  const enabled = state?.settings?.pageGuardEnabled === true;

  $('guard-enabled').checked = enabled;
  $('guard-notifications').checked = state?.settings?.pageGuardNotifications === true;
  $('guard-notifications').disabled = !enabled;
  $('guard-state').textContent = enabled ? 'activada' : 'desactivada';
  $('guard-state').dataset.on = String(enabled);

  // Con la proteccion apagada el consentimiento queda abierto: lo primero que
  // se ve es QUE se analiza, no un interruptor sin contexto.
  $('guard-consent').open = !enabled;

  guard.lastEvent = state?.lastEvent ?? null;
  const total = state?.events?.length ?? 0;
  $('guard-count').textContent = enabled
    ? `${total} evento(s) sospechoso(s) guardado(s) · retención ${state?.settings?.pageGuardRetentionHours ?? 24} h`
    : 'Protección desactivada: no se instala ningún observador en las páginas.';

  const event = guard.lastEvent;
  $('guard-event').hidden = !event;
  $('guard-empty').hidden = Boolean(event);

  if (!event) {
    $('guard-empty').textContent = enabled
      ? 'Sin eventos sospechosos en esta pestaña.'
      : 'Actívala para que RootCause avise de ventanas falsas.';
    return;
  }

  $('guard-event-title').textContent = KIND_LABEL[event.kind] ?? event.kind;
  $('guard-actual').textContent = event.actualHost || '—';
  $('guard-claimed').textContent = event.claimedHosts?.length
    ? event.claimedHosts.join(', ')
    : 'sin dominio legible';
  $('guard-score').textContent =
    `${event.score}/100 · ${event.level === 'critical' ? 'crítico' : 'advertencia'} · confianza ${event.confidence}`;
}

async function refreshGuard() {
  guard.tabId = await activeTabId();
  paintGuard(await send({ type: 'page-guard/state', tabId: guard.tabId ?? undefined }));
}

$('guard-enabled').addEventListener('change', async (event) => {
  const enabled = event.target.checked;

  // Activar exige haber visto la explicacion: se abre y se confirma.
  if (enabled) {
    $('guard-consent').open = true;
    const ok = window.confirm(
      [
        'Browser Guard analizará localmente la estructura de las páginas que visites: geometría, ' +
          'atributos y tipos de campo, más los nombres de dominio visibles en una ventana sospechosa.',
        'Nunca leerá lo que escribes, el texto de la página, el HTML ni capturas de pantalla, y no hará ' +
          'ninguna petición fuera de tu equipo.',
        '¿Activar la protección?',
      ].join(String.fromCharCode(10, 10)),
    );
    if (!ok) {
      event.target.checked = false;
      return;
    }
  }

  await send({ type: 'page-guard/set', patch: { pageGuardEnabled: enabled } });
  await refreshGuard();
});

$('guard-notifications').addEventListener('change', async (event) => {
  const wanted = event.target.checked;

  if (wanted) {
    // Permiso OPCIONAL: si el usuario lo niega, la deteccion sigue avisando
    // por badge y por este popup. La notificacion mejora el aviso, no lo crea.
    let granted = false;
    try {
      granted = await chrome.permissions.request({ permissions: ['notifications'] });
    } catch {
      granted = false;
    }
    if (!granted) {
      event.target.checked = false;
      $('status').textContent = 'Sin permiso de notificaciones: el aviso sigue en el icono y en este popup.';
      return;
    }
  }

  await send({ type: 'page-guard/set', patch: { pageGuardNotifications: wanted } });
  await refreshGuard();
});

$('btn-guard-evidence').addEventListener('click', async () => {
  const params = new URLSearchParams();
  if (guard.lastEvent?.eventId) params.set('event', guard.lastEvent.eventId);
  if (Number.isInteger(guard.tabId)) params.set('tab', String(guard.tabId));
  chrome.tabs.create({ url: chrome.runtime.getURL(`warning.html?${params.toString()}`) });
});

$('btn-guard-trust').addEventListener('click', async () => {
  const host = guard.lastEvent?.actualHost;
  if (!host) {
    $('status').textContent = 'No hay ningún dominio observado que marcar como confiable.';
    return;
  }
  if (!window.confirm(`Marcar ${host} como confiable. RootCause dejará de avisar sobre este dominio. ¿Continuar?`)) return;
  await send({ type: 'page-guard/trust', host });
  await refreshGuard();
  $('status').textContent = `${host} marcado como confiable.`;
});

$('btn-guard-clear').addEventListener('click', async () => {
  if (!window.confirm('¿Borrar el historial de Browser Guard de este equipo? No se puede deshacer.')) return;
  await send({ type: 'page-guard/clear' });
  await refreshGuard();
  $('status').textContent = 'Historial de Browser Guard borrado.';
});

async function refresh() {
  paint(await send({ type: 'get-state' }));
  await refreshGuard();
}

$('btn-capture').addEventListener('click', async () => {
  $('btn-capture').disabled = true;
  $('status').textContent = 'Capturando…';
  const result = await send({ type: 'capture' });
  $('btn-capture').disabled = false;
  if (!result.ok) $('status').textContent = `⚠ ${result.error}`;
  await refresh();
});

$('btn-panel').addEventListener('click', async () => {
  const { settings } = await send({ type: 'get-state' });
  chrome.tabs.create({ url: `http://127.0.0.1:${settings.port}/` });
});

for (const [id, key, cast] of [
  ['port', 'port', Number],
  ['auto', 'autoCapture', Boolean],
  ['interval', 'intervalMinutes', Number],
]) {
  $(id).addEventListener('change', async (event) => {
    const value = id === 'auto' ? event.target.checked : cast(event.target.value);
    await send({ type: 'set-settings', patch: { [key]: value } });
    await refresh();
  });
}

refresh();
