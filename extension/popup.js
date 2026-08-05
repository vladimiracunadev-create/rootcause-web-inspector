// ─────────────────────────────────────────────────────────────────────────────
// Popup — extension RootCause Web Inspector
//
// No colecta ni envia nada por su cuenta: le pide al service worker que lo
// haga. Toda la superficie de permisos se usa desde un solo sitio.
// ─────────────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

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

async function refresh() {
  paint(await send({ type: 'get-state' }));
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
