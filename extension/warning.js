// ─────────────────────────────────────────────────────────────────────────────
// Pagina de evidencia de Browser Guard — extension RootCause Web Inspector
//
// Superficie controlada por la extension: la pagina sospechosa no puede tocar
// nada de aqui. Ese es justamente el motivo de que la advertencia viva en esta
// pagina interna y no dentro del DOM del sitio analizado.
//
// Regla dura, igual que en `web/app.js`: TODO se pinta con `textContent`. Un
// dominio observado es texto controlado por un tercero; una herramienta de
// seguridad que se auto-inyecta un XSS pintando su propia evidencia seria un
// chiste.
// ─────────────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

const KIND_LABEL = {
  'browser-in-browser-suspected': 'Posible ventana falsa del navegador (Browser-in-the-Browser)',
  'phishing-lookalike-domain': 'Dominio parecido a un proveedor de identidad conocido',
};

const CONFIDENCE_LABEL = { low: 'Baja', medium: 'Media', high: 'Alta' };

const SIGNAL_LABEL = {
  'fake-address-bar': 'Barra de direcciones dibujada dentro de la página',
  'claimed-host-mismatch': 'El dominio mostrado no es el dominio real de la pestaña',
  'sensitive-field-in-overlay': 'Campo de contraseña, código de un solo uso o pago dentro de esa ventana',
  'window-chrome-controls': 'Botones que imitan cerrar, minimizar o maximizar',
  'centered-high-zindex-overlay': 'Ventana flotante centrada, por encima de todo el contenido',
  'no-native-popup-observed': 'No se observó una ventana real del navegador (señal débil: una página puede abrir una de verdad para despistar)',
  'punycode-lookalike': 'El dominio real usa Punycode o caracteres que se dibujan como otros',
  'typosquat-lookalike': 'El dominio real está tipográficamente muy cerca de uno protegido',
};

const RECOMMENDATION =
  'No escribas tu contraseña, tu código de un solo uso ni datos de pago en esa ventana. ' +
  'Si necesitas entrar a ese servicio, ábrelo tú en una pestaña nueva escribiendo la dirección a mano ' +
  'y comprueba el dominio en la barra REAL del navegador, la de arriba del todo.';

function fmt(iso) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString('es-CL') : '—';
}

function paint(event) {
  if (!event) {
    $('warn-empty').hidden = false;
    $('warn-event').hidden = true;
    return;
  }

  $('warn-empty').hidden = true;
  $('warn-event').hidden = false;

  $('warn-title').textContent = KIND_LABEL[event.kind] ?? event.kind;
  $('fact-actual').textContent = event.actualHost || '—';
  $('fact-claimed').textContent = event.claimedHosts?.length
    ? event.claimedHosts.join(', ')
    : 'la ventana no declaró ningún dominio legible';
  $('fact-kind').textContent = event.kind;
  $('fact-score').textContent = `${event.score}/100 · ${event.level === 'critical' ? 'crítico' : 'advertencia'}`;
  $('fact-confidence').textContent = CONFIDENCE_LABEL[event.confidence] ?? event.confidence;
  $('fact-when').textContent = fmt(event.observedAt);
  $('fact-detector').textContent = `v${event.detector ?? 0}`;

  const list = $('warn-signal-list');
  while (list.firstChild) list.removeChild(list.firstChild);
  for (const signal of event.signals ?? []) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = signal;
    const span = document.createElement('span');
    span.textContent = ` — ${SIGNAL_LABEL[signal] ?? 'señal sin descripción'}`;
    li.append(strong, span);
    list.append(li);
  }

  $('warn-reco').textContent = RECOMMENDATION;
  $('warn-note').textContent =
    'Detección heurística de RootCause Browser Guard. Se apoya en la estructura de la página, ' +
    'no en una lista de sitios maliciosos, y no afirma que el sitio sea malicioso: afirma que ' +
    'esta ventana tiene la forma de una ventana falsa.';
}

async function load() {
  const params = new URLSearchParams(location.search);
  const wanted = params.get('event');
  const tabId = Number.parseInt(params.get('tab') ?? '', 10);

  try {
    const state = await chrome.runtime.sendMessage({
      type: 'page-guard/state',
      tabId: Number.isInteger(tabId) ? tabId : undefined,
    });

    const events = state?.events ?? [];
    const event = wanted
      ? events.find((e) => e.eventId === wanted) ?? state?.lastEvent ?? null
      : state?.lastEvent ?? events[0] ?? null;

    paint(event);
  } catch {
    paint(null);
  }
}

load();
