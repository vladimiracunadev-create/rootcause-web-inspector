// ─────────────────────────────────────────────────────────────────────────────
// Panel local — RootCause Web Inspector
//
// Sin framework y sin bundler: el panel importa DIRECTAMENTE el mismo motor de
// reglas y la misma tabla de textos que usa el servidor (servidos en /core/).
// Una sola fuente de verdad — el front no puede desincronizarse del back.
//
// Regla dura de este archivo: NADA se pinta con innerHTML a partir de datos del
// snapshot. Un dominio de cookie es texto controlado por un tercero; una
// herramienta de seguridad que se auto-inyecta un XSS pintando su propia
// evidencia seria un chiste. Todo pasa por textContent.
// ─────────────────────────────────────────────────────────────────────────────

import { findingText, PAGE_GUARD, UI } from '/core/strings/es.js';
import { cleanDomain, extensionRiskScore, isExecutableFile, isTrackerDomain } from '/core/rule_engine.js';
import { VERDICT_LIGHT, SURFACES, SCHEMA_VERSION } from '/core/models.js';
import { scorePageGuardSignals } from '/core/page_guard_engine.js';

const state = {
  status: null,
  config: null,
  history: [],
  panel: 'resumen',
};

// ── helpers de DOM ───────────────────────────────────────────────────────────

/** Crea un elemento con clases, texto y atributos. Nunca interpreta HTML. */
function el(tag, { cls, text, attrs, children } = {}) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (children) for (const child of children) if (child) node.append(child);
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

const $ = (id) => document.getElementById(id);

/**
 * Construye una tabla a partir de columnas y filas.
 * @param {Array<{label: string, cls?: string}>} columns
 * @param {Array<Array<Node|string>>} rows
 */
function table(columns, rows, emptyText = 'Sin datos en esta superficie.') {
  if (rows.length === 0) {
    return el('div', {
      cls: 'empty',
      children: [el('strong', { text: 'Nada que mostrar' }), el('span', { text: emptyText })],
    });
  }

  const thead = el('thead', {
    children: [el('tr', { children: columns.map((c) => el('th', { text: c.label, cls: c.cls ?? '' })) })],
  });

  const tbody = el('tbody', {
    children: rows.map((cells) =>
      el('tr', {
        children: cells.map((cell, i) => {
          const td = el('td', { cls: columns[i]?.cls ?? '' });
          if (cell instanceof Node) td.append(cell);
          else td.textContent = cell ?? '';
          return td;
        }),
      }),
    ),
  });

  return el('table', { children: [thead, tbody] });
}

function pill(text, tone) {
  return el('span', { cls: `pill${tone ? ` ${tone}` : ''}`, text });
}

function bar(ratio) {
  const fill = el('div', { cls: 'bar-fill' });
  fill.style.width = `${Math.max(2, Math.min(100, Math.round(ratio * 100)))}%`;
  return el('div', { cls: 'bar', children: [fill] });
}

function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { node.hidden = true; }, 3200);
}

function fmtDate(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '—';
  return new Date(t).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
}

function fmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

// ── carga de datos ───────────────────────────────────────────────────────────

async function api(path, options) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.status === 204 ? null : res.json();
}

/**
 * Carga el estado completo del panel y repinta.
 *
 * Las tres llamadas son independientes salvo el historial, que se pide despues
 * porque su limite no depende de nada. Un fallo no deja el panel a medias: se
 * avisa con un toast y se conserva lo que ya estaba pintado — el usuario tiene
 * que poder distinguir «no hay datos» de «se cayo el panel local».
 *
 * @returns {Promise<void>}
 */
async function load() {
  try {
    const [status, config] = await Promise.all([api('/api/status'), api('/api/config')]);
    state.status = status.empty ? null : status;
    state.config = config;
    state.history = (await api('/api/history?limit=60')).entries;
    render();
  } catch (err) {
    toast(`No se pudo hablar con el panel local: ${err.message}`);
  }
}

// ── render ───────────────────────────────────────────────────────────────────

/**
 * Repinta el panel entero desde `state`. Es deliberadamente tonta: no decide
 * nada, no filtra y no calcula veredictos — todo eso ya vino resuelto del
 * motor. Repintar completo en vez de por partes evita el error clasico de
 * dejar una pestaña mostrando datos de la captura anterior.
 *
 * @returns {void}
 */
function render() {
  renderVerdict();
  renderCounts();
  renderMetrics();
  renderFindings();
  renderCookies();
  renderMail();
  renderExtensions();
  renderDownloads();
  renderPermissions();
  renderStorage();
  renderPageThreats();
  renderBrowser();
  renderHistory();
  renderConfig();

  const source = state.status?.snapshot?.source;
  $('demo-banner').hidden = source !== 'demo';
  $('captured-at').textContent = state.status
    ? `Captura: ${fmtDate(state.status.snapshot.capturedAt)} · origen: ${source}`
    : 'Sin captura';
  const version = `v${state.status?.version ?? '0.2.0'}`;
  $('foot-version').textContent = version;
  $('about-version').textContent = version;
}

function renderVerdict() {
  const card = $('verdict-card');
  if (!state.status) {
    card.dataset.verdict = 'normal';
    $('verdict-light').textContent = '⚪';
    $('verdict-title').textContent = 'Sin captura';
    $('verdict-sub').textContent = 'Instala la extensión colectora o pulsa «Demo» para ver el panel completo.';
    $('stat-score').textContent = '0';
    $('stat-findings').textContent = '0';
    return;
  }

  const { verdict, score, findings } = state.status;
  card.dataset.verdict = verdict;
  $('verdict-light').textContent = VERDICT_LIGHT[verdict] ?? '⚪';
  $('verdict-title').textContent = UI.verdict[verdict] ?? verdict;

  const criticals = findings.filter((f) => f.severity === 'critical').length;
  const warnings = findings.filter((f) => f.severity === 'warning').length;
  const partial = findings.some((f) => f.id === 'surface-unavailable');

  $('verdict-sub').textContent =
    `${criticals} crítico(s) · ${warnings} advertencia(s)` +
    (partial ? ' · diagnóstico PARCIAL: faltan superficies' : ' · todas las superficies leídas');

  $('stat-score').textContent = String(score);
  $('stat-findings').textContent = String(findings.length);
}

function renderCounts() {
  for (const node of document.querySelectorAll('[data-count]')) {
    const surface = node.dataset.count;
    const data = state.status?.snapshot?.[surface];
    node.textContent = data?.available ? String(data.items.length) : '—';
  }
}

function renderMetrics() {
  const grid = clear($('metric-grid'));
  if (!state.status) return;

  const snap = state.status.snapshot;
  const cookies = snap.cookies.items ?? [];
  const trackers = cookies.filter((c) => isTrackerDomain(c.domain)).length;
  const insecure = cookies.filter((c) => c.secure === false).length;
  const mail = (snap.mailSessions.items ?? []).filter((m) => m.active).length;
  const exts = (snap.extensions.items ?? []).filter((e) => e.enabled !== false).length;
  const execs = (snap.downloads.items ?? []).filter((d) => isExecutableFile(d.filename)).length;
  const sensors = (snap.sitePermissions.items ?? []).filter(
    (p) => p.state === 'allow' && p.permission !== 'notifications',
  ).length;

  const metrics = [
    { label: 'Cookies', value: cookies.length, note: `${trackers} de rastreo · ${insecure} sin Secure`, available: snap.cookies.available },
    { label: 'Sesiones de correo', value: mail, note: 'sesiones vivas detectadas', available: snap.mailSessions.available },
    { label: 'Extensiones activas', value: exts, note: 'con permisos concedidos', available: snap.extensions.available },
    { label: 'Ejecutables descargados', value: execs, note: 'entraron por el navegador', available: snap.downloads.available },
    { label: 'Permisos de sensor', value: sensors, note: 'cámara · micrófono · ubicación', available: snap.sitePermissions.available },
    { label: 'Orígenes con datos', value: (snap.storage.items ?? []).length, note: 'almacenamiento local', available: snap.storage.available },
    {
      label: 'Páginas sospechosas',
      value: (snap.pageThreats?.items ?? []).length,
      note: 'ventanas falsas y dominios parecidos',
      available: snap.pageThreats?.available === true,
    },
  ];

  for (const m of metrics) {
    grid.append(
      el('div', {
        cls: 'metric',
        children: [
          el('div', { cls: 'metric-label', text: m.label }),
          el('div', { cls: 'metric-value', text: m.available ? m.value : '—' }),
          el('div', {
            cls: m.available ? 'metric-note' : 'metric-note unavailable',
            text: m.available ? m.note : 'superficie no disponible',
          }),
        ],
      }),
    );
  }
}

function renderFindings() {
  const list = clear($('findings-list'));
  if (!state.status) {
    list.append(
      el('div', {
        cls: 'empty',
        children: [
          el('strong', { text: 'Todavía no hay una captura' }),
          el('span', { text: 'Pulsa «Demo» para ver el panel con datos de ejemplo, o instala la extensión colectora.' }),
        ],
      }),
    );
    return;
  }

  if (state.status.findings.length === 0) {
    list.append(
      el('div', {
        cls: 'empty',
        children: [
          el('strong', { text: '🟢 Sin hallazgos' }),
          el('span', { text: 'Ninguna regla se activó con los umbrales actuales.' }),
        ],
      }),
    );
    return;
  }

  for (const finding of state.status.findings) {
    const text = findingText(finding.id);
    const detail = finding.evidence?.detail ?? finding.evidence?.sample ?? finding.evidence?.top ?? finding.evidence?.providers ?? finding.evidence?.issues;

    const evidence = Array.isArray(detail) && detail.length > 0
      ? el('ul', { cls: 'finding-evidence', children: detail.slice(0, 6).map((d) => el('li', { text: d })) })
      : null;

    list.append(
      el('article', {
        cls: 'finding',
        attrs: { 'data-severity': finding.severity },
        children: [
          el('div', {
            cls: 'finding-head',
            children: [
              el('span', { cls: 'finding-title', text: text.title }),
              el('span', { cls: 'badge', text: UI.severity[finding.severity] ?? finding.severity, attrs: { 'data-severity': finding.severity } }),
              el('span', { cls: 'finding-id', text: finding.id }),
            ],
          }),
          el('p', { cls: 'finding-desc', text: text.description }),
          evidence,
          el('p', { cls: 'finding-reco', text: text.recommendation }),
        ],
      }),
    );
  }
}

function renderCookies() {
  const host = clear($('cookies-table'));
  const surface = state.status?.snapshot?.cookies;
  if (!surface?.available) return host.append(unavailable(surface));

  const query = $('cookie-filter').value.trim().toLowerCase();
  const view = $('cookie-view').value;
  const longThreshold = state.config?.cookieLongLivedDays ?? 400;

  const items = surface.items.filter((c) => {
    if (query && !`${c.domain} ${c.name}`.toLowerCase().includes(query)) return false;
    if (view === 'tracker') return isTrackerDomain(c.domain);
    if (view === 'insecure') return c.secure === false;
    if (view === 'longlived') return Number(c.expiresDays) > longThreshold;
    return true;
  });

  $('cookie-count').textContent = `${items.length} de ${surface.items.length}`;

  host.append(
    table(
      [
        { label: 'Dominio', cls: 'mono' },
        { label: 'Nombre', cls: 'mono' },
        { label: 'Secure' },
        { label: 'HttpOnly' },
        { label: 'SameSite' },
        { label: 'Expira', cls: 'num' },
        { label: 'Tipo' },
      ],
      items
        .slice()
        .sort((a, b) => cleanDomain(a.domain).localeCompare(cleanDomain(b.domain)))
        .slice(0, 400)
        .map((c) => [
          cleanDomain(c.domain),
          c.name,
          c.secure ? pill('sí', 'ok') : pill('no', 'bad'),
          c.httpOnly ? pill('sí', 'ok') : pill('no', 'warn'),
          c.sameSite ?? '—',
          c.session ? 'sesión' : `${Math.round(Number(c.expiresDays) || 0)} d`,
          isTrackerDomain(c.domain) ? pill('rastreo', 'warn') : pill('sitio'),
        ]),
      'Ninguna cookie coincide con el filtro.',
    ),
  );
}

function renderMail() {
  const host = clear($('mail-table'));
  const surface = state.status?.snapshot?.mailSessions;
  if (!surface?.available) return host.append(unavailable(surface));

  host.append(
    table(
      [
        { label: 'Proveedor' },
        { label: 'Sesión' },
        { label: 'Cookies', cls: 'num' },
        { label: 'Seguras', cls: 'num' },
        { label: 'Inseguras', cls: 'num' },
        { label: 'Dominios', cls: 'mono' },
      ],
      surface.items.map((m) => [
        m.label ?? m.provider,
        m.active ? pill('activa', 'warn') : pill('cerrada', 'ok'),
        String(m.cookieCount ?? 0),
        String(m.secureCookies ?? 0),
        Number(m.insecureCookies) > 0 ? pill(String(m.insecureCookies), 'bad') : '0',
        (m.domains ?? []).join(', ') || '—',
      ]),
    ),
  );
}

function renderExtensions() {
  const host = clear($('extensions-table'));
  const surface = state.status?.snapshot?.extensions;
  if (!surface?.available) return host.append(unavailable(surface));

  const warn = state.config?.extensionRiskWarning ?? 40;
  const crit = state.config?.extensionRiskCritical ?? 70;

  const rows = surface.items
    .map((e) => ({ ext: e, ...extensionRiskScore(e) }))
    .sort((a, b) => b.score - a.score)
    .map(({ ext, score, matched }) => [
      ext.name,
      ext.version ?? '—',
      ext.enabled === false ? pill('desactivada') : pill('activa', 'ok'),
      ext.installType === 'normal' ? pill('tienda', 'ok') : pill(ext.installType ?? '?', 'warn'),
      el('div', {
        children: [
          el('div', { text: `${score}/100` }),
          bar(score / 100),
        ],
      }),
      matched.join(', ') || '—',
    ]);

  host.append(
    table(
      [
        { label: 'Extensión' },
        { label: 'Versión', cls: 'mono' },
        { label: 'Estado' },
        { label: 'Origen' },
        { label: `Riesgo (aviso ${warn} · crítico ${crit})`, cls: 'num' },
        { label: 'Permisos que suman', cls: 'mono' },
      ],
      rows,
    ),
  );
}

function renderDownloads() {
  const host = clear($('downloads-table'));
  const surface = state.status?.snapshot?.downloads;
  if (!surface?.available) return host.append(unavailable(surface));

  const rows = surface.items
    .slice()
    .sort((a, b) => Date.parse(b.startTime ?? 0) - Date.parse(a.startTime ?? 0))
    .map((d) => {
      const insecure = String(d.url ?? '').startsWith('http://');
      return [
        String(d.filename ?? '').split(/[\\/]/).pop(),
        isExecutableFile(d.filename) ? pill('ejecutable', 'bad') : pill('archivo'),
        insecure ? pill('http', 'bad') : pill('https', 'ok'),
        originOf(d.url),
        fmtBytes(d.bytes),
        fmtDate(d.startTime),
      ];
    });

  host.append(
    table(
      [
        { label: 'Archivo', cls: 'mono' },
        { label: 'Tipo' },
        { label: 'Transporte' },
        { label: 'Origen', cls: 'mono' },
        { label: 'Tamaño', cls: 'num' },
        { label: 'Fecha' },
      ],
      rows,
    ),
  );
}

function renderPermissions() {
  const host = clear($('permissions-table'));
  const surface = state.status?.snapshot?.sitePermissions;
  if (!surface?.available) return host.append(unavailable(surface));

  host.append(
    table(
      [{ label: 'Origen', cls: 'mono' }, { label: 'Permiso' }, { label: 'Estado' }],
      surface.items.map((p) => [
        p.origin,
        p.permission,
        p.state === 'allow' ? pill('concedido', p.permission === 'notifications' ? 'warn' : 'bad') : pill(p.state, 'ok'),
      ]),
    ),
  );
}

function renderStorage() {
  const host = clear($('storage-table'));
  const surface = state.status?.snapshot?.storage;
  if (!surface?.available) return host.append(unavailable(surface));

  const max = Math.max(1, ...surface.items.map((s) => Number(s.bytes) || 0));

  host.append(
    table(
      [
        { label: 'Origen', cls: 'mono' },
        { label: 'Almacenamiento', cls: 'num' },
        { label: 'Proporción' },
        { label: 'localStorage', cls: 'num' },
        { label: 'IndexedDB', cls: 'num' },
      ],
      surface.items
        .slice()
        .sort((a, b) => Number(b.bytes) - Number(a.bytes))
        .map((s) => [
          s.origin,
          fmtBytes(s.bytes),
          bar((Number(s.bytes) || 0) / max),
          String(s.localStorageKeys ?? '—'),
          String(s.indexedDbCount ?? '—'),
        ]),
    ),
  );
}

/**
 * Páginas sospechosas — RootCause Browser Guard.
 *
 * El puntaje se RECALCULA aquí desde las señales con el mismo motor que usa la
 * extensión. El número que venga en el evento se ignora: si alguien edita un
 * snapshot a mano y pone `score: 100`, la tabla enseña el puntaje de verdad.
 */
function renderPageThreats() {
  const host = clear($('pagethreats-table'));
  const surface = state.status?.snapshot?.pageThreats;
  if (!surface) return;

  if (!surface.available) {
    // Un snapshot del esquema 1 no "falló": es que esta superficie no existía.
    // Decirlo es la diferencia entre un diagnóstico parcial y uno mentiroso.
    const schema = state.status?.snapshot?.schema ?? SCHEMA_VERSION;
    host.append(
      el('div', {
        cls: 'empty',
        children: [
          el('strong', { text: schema < SCHEMA_VERSION ? 'Captura anterior a esta superficie' : 'Superficie no disponible' }),
          el('span', {
            text: schema < SCHEMA_VERSION
              ? `Esta captura usa el esquema ${schema} y Browser Guard llegó en el esquema ${SCHEMA_VERSION}. No es que no se detectara nada: es que todavía no se miraba. Motivo declarado: ${surface.reason || 'sin datos'}.`
              : `Motivo: ${surface.reason || 'sin datos'}. Activa «Protección contra páginas falsas» en el popup de la extensión para que esta superficie se lea.`,
          }),
        ],
      }),
    );
    return;
  }

  const thresholds = {
    warning: state.config?.pageGuardWarningScore,
    critical: state.config?.pageGuardCriticalScore,
    minFamiliesWarning: state.config?.pageGuardMinFamiliesWarning,
    minFamiliesCritical: state.config?.pageGuardMinFamiliesCritical,
  };

  const rows = surface.items
    .slice()
    .sort((a, b) => Date.parse(b.observedAt ?? 0) - Date.parse(a.observedAt ?? 0))
    .map((event) => {
      const scored = scorePageGuardSignals(event.signals, thresholds);
      const text = findingText(event.kind);
      const confianza = PAGE_GUARD.confidence[scored.confidence] ?? scored.confidence;

      return [
        fmtDate(event.observedAt),
        // Dominio real y reclamado van juntos: la comparación ENTRE los dos es
        // el hallazgo, y separarlos en dos columnas obligaba a leer a saltos.
        el('div', {
          cls: 'host-pair',
          children: [
            el('div', { cls: 'host-real', text: event.actualHost ?? '—' }),
            (event.claimedHosts ?? []).length > 0
              ? el('div', { cls: 'host-claimed', text: `dice ser  ${event.claimedHosts.join(', ')}` })
              : el('div', { cls: 'host-claimed muted', text: 'sin dominio declarado en la ventana' }),
          ],
        }),
        el('div', {
          children: [
            el('div', { text: text.title }),
            el('div', { cls: 'metric-note', text: event.kind }),
          ],
        }),
        el('div', {
          children: [
            el('div', { text: `${scored.score}/100` }),
            bar(scored.score / 100),
            el('div', { cls: 'metric-note', text: `confianza ${confianza.toLowerCase()}` }),
          ],
        }),
        scored.level === 'critical'
          ? pill('crítico', 'bad')
          : scored.level === 'warning'
            ? pill('advertencia', 'warn')
            : pill('sin advertencia', 'ok'),
        el('ul', {
          cls: 'finding-evidence',
          children: (scored.signals ?? []).map((signal) =>
            el('li', { text: PAGE_GUARD.signals[signal] ?? signal }),
          ),
        }),
      ];
    });

  host.append(
    table(
      [
        { label: 'Fecha', cls: 'nowrap' },
        { label: 'Dominio real → reclamado', cls: 'mono' },
        { label: 'Tipo de detección' },
        { label: 'Puntaje', cls: 'num' },
        { label: 'Nivel' },
        { label: 'Señales observadas' },
      ],
      rows,
      'Browser Guard está activo y no ha registrado ningún evento sospechoso. Solo se guarda lo que supera el umbral de advertencia: una navegación normal no deja rastro aquí.',
    ),
  );

  // La recomendación y el aviso de heurística son los MISMOS para cada evento.
  // Repetirlos fila a fila estrujaba la tabla y no añadía nada: van una vez.
  if (surface.items.length > 0) {
    host.append(
      el('div', {
        cls: 'guard-footnote',
        children: [
          el('p', { cls: 'guard-reco', text: PAGE_GUARD.recommendation }),
          el('p', { cls: 'guard-heuristic', text: PAGE_GUARD.heuristicNotice }),
        ],
      }),
    );
  }
}

function renderBrowser() {
  const host = clear($('browser-table'));
  const coverage = clear($('coverage-table'));
  if (!state.status) return;

  const b = state.status.snapshot.browser ?? {};
  host.append(
    table(
      [{ label: 'Variable' }, { label: 'Valor', cls: 'mono' }, { label: 'Lectura' }],
      [
        ['Navegador', `${b.name ?? '—'} ${b.version ?? ''}`.trim(), pill('informativo')],
        ['Plataforma', b.platform ?? '—', pill('informativo')],
        ['Idioma', b.language ?? '—', pill('informativo')],
        ['Cookies habilitadas', String(b.cookiesEnabled), b.cookiesEnabled === false ? pill('atención', 'warn') : pill('normal', 'ok')],
        ['Do Not Track', String(b.doNotTrack), b.doNotTrack ? pill('activo', 'ok') : pill('desactivado', 'warn')],
        ['Cookies de terceros', String(b.thirdPartyCookies), b.thirdPartyCookies === 'allowed' ? pill('permitidas', 'bad') : pill('restringidas', 'ok')],
      ],
    ),
  );

  coverage.append(
    table(
      [{ label: 'Superficie' }, { label: 'Disponible' }, { label: 'Elementos', cls: 'num' }, { label: 'Motivo' }],
      SURFACES.map((key) => {
        const s = state.status.snapshot[key] ?? {};
        return [
          UI.surfaces[key] ?? key,
          s.available ? pill('sí', 'ok') : pill('no', 'warn'),
          s.available ? String(s.items.length) : '—',
          s.available ? '—' : (s.reason || 'sin datos'),
        ];
      }),
    ),
  );
}

function renderHistory() {
  const host = clear($('history-table'));
  $('history-count').textContent = `${state.history.length} captura(s) guardada(s)`;

  host.append(
    table(
      [
        { label: 'Fecha' },
        { label: 'Veredicto' },
        { label: 'Puntaje', cls: 'num' },
        { label: 'Hallazgos', cls: 'num' },
        { label: 'Origen' },
      ],
      state.history.map((h) => [
        fmtDate(h.capturedAt),
        el('span', { text: `${VERDICT_LIGHT[h.verdict] ?? ''} ${UI.verdict[h.verdict] ?? h.verdict}` }),
        String(h.score),
        String(h.findings?.length ?? 0),
        h.source ?? '—',
      ]),
      'Todavía no hay capturas guardadas. Cada snapshot que envíe la extensión queda aquí.',
    ),
  );
}

const CONFIG_LABELS = {
  cookieLongLivedDays: ['Cookie longeva (días)', 'A partir de aquí una cookie se considera de larga duración.'],
  cookieThirdPartyWarning: ['Cookies de rastreo — aviso', 'Cantidad que dispara una advertencia.'],
  cookieThirdPartyCritical: ['Cookies de rastreo — crítico', 'Cantidad que dispara un crítico.'],
  downloadWindowDays: ['Ventana de descargas (días)', 'Cuánto hacia atrás se miran las descargas.'],
  downloadExecutableCritical: ['Ejecutables — crítico', 'Ejecutables descargados que disparan un crítico.'],
  extensionRiskWarning: ['Riesgo de extensión — aviso', 'Puntaje 0-100 que dispara una advertencia.'],
  extensionRiskCritical: ['Riesgo de extensión — crítico', 'Puntaje 0-100 que dispara un crítico.'],
  storageHeavyMb: ['Almacenamiento por origen (MB)', 'Volumen a partir del cual un origen llama la atención.'],
  historyLimit: ['Capturas en el historial', 'Cuántas capturas se conservan localmente.'],
  pageGuardWarningScore: ['Browser Guard — aviso', 'Puntaje 0-100 que convierte un evento en advertencia.'],
  pageGuardCriticalScore: ['Browser Guard — crítico', 'Puntaje 0-100 que convierte un evento en crítico.'],
  pageGuardMinFamiliesWarning: ['Browser Guard — familias para aviso', 'Familias de evidencia independientes mínimas para advertir.'],
  pageGuardMinFamiliesCritical: ['Browser Guard — familias para crítico', 'Familias de evidencia independientes mínimas para un crítico. Impide que un montón de señales del mismo tipo se acumulen hasta parecer una prueba.'],
  pageGuardRetentionHours: ['Browser Guard — retención (horas)', 'Cuánto se conserva un evento sospechoso antes de caducar.'],
  pageGuardMaxEvents: ['Browser Guard — eventos máximos', 'Cuántos eventos sospechosos se conservan como máximo.'],
};

function renderConfig() {
  const grid = clear($('config-grid'));
  if (!state.config) return;

  for (const [key, value] of Object.entries(state.config)) {
    const [label, hint] = CONFIG_LABELS[key] ?? [key, ''];
    const input = el('input', { attrs: { type: 'number', min: '0', step: '1', value: String(value), 'data-config': key } });
    grid.append(
      el('div', {
        cls: 'config-row',
        children: [
          el('label', { text: label, attrs: { for: `cfg-${key}` } }),
          el('div', { cls: 'hint', text: hint }),
          input,
        ],
      }),
    );
    input.id = `cfg-${key}`;
  }
}

function unavailable(surface) {
  return el('div', {
    cls: 'empty',
    children: [
      el('strong', { text: 'Superficie no disponible' }),
      el('span', {
        text: surface?.reason
          ? `Motivo: ${surface.reason}. Instala la extensión colectora para leer esta superficie.`
          : 'Esta captura no incluye datos de esta superficie. Instala la extensión colectora.',
      }),
    ],
  });
}

function originOf(url) {
  try {
    return new URL(String(url)).origin;
  } catch {
    return String(url ?? '').slice(0, 60);
  }
}

// ── navegacion y acciones ────────────────────────────────────────────────────

/**
 * Cambia la seccion visible. El panel no usa rutas ni `history.pushState`: es
 * una herramienta local de una sola pantalla, y una URL con estado seria una
 * URL con evidencia dentro.
 *
 * @param {string} name sufijo del id de seccion (`resumen` → `#panel-resumen`)
 * @returns {void}
 */
function showPanel(name) {
  state.panel = name;
  for (const btn of document.querySelectorAll('.nav-item')) {
    if (btn.dataset.panel === name) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
    if (btn.dataset.panel === name) $('panel-title').textContent = btn.textContent.trim().replace(/\s+\d+$|\s+—$/, '');
  }
  for (const panel of document.querySelectorAll('.panel')) {
    panel.hidden = panel.id !== `panel-${name}`;
  }
}

/**
 * Conecta todos los manejadores de evento. Se llama UNA vez al arrancar, antes
 * del primer `load()`: los listeners viven en nodos estaticos del HTML, nunca
 * en las filas que `render()` reemplaza, asi que repintar no los pierde ni los
 * duplica.
 *
 * @returns {void}
 */
function wire() {
  $('nav').addEventListener('click', (event) => {
    const btn = event.target.closest('.nav-item');
    if (btn) showPanel(btn.dataset.panel);
  });

  $('btn-refresh').addEventListener('click', () => load().then(() => toast('Panel actualizado.')));

  $('btn-demo').addEventListener('click', async () => {
    await api('/api/demo', { method: 'POST' });
    await load();
    toast('Snapshot de demostración cargado.');
  });

  $('btn-export').addEventListener('click', () => {
    if (!state.status) return toast('No hay captura que exportar.');
    window.location.href = '/api/export';
  });

  $('btn-theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('rootcause-theme', next);
  });

  $('cookie-filter').addEventListener('input', renderCookies);
  $('cookie-view').addEventListener('change', renderCookies);

  $('btn-clear-history').addEventListener('click', async () => {
    if (!window.confirm('¿Borrar todas las capturas guardadas en este equipo? No se puede deshacer.')) return;
    await api('/api/history', { method: 'DELETE' });
    await load();
    toast('Historial borrado.');
  });

  $('btn-save-config').addEventListener('click', async () => {
    const payload = {};
    for (const input of document.querySelectorAll('[data-config]')) {
      payload[input.dataset.config] = Number(input.value);
    }
    state.config = await api('/api/config', { method: 'PUT', body: JSON.stringify(payload) });
    await load();
    toast('Umbrales guardados. Captura reevaluada.');
  });

  $('btn-reset-config').addEventListener('click', async () => {
    state.config = await api('/api/config', { method: 'PUT', body: JSON.stringify({}) });
    await load();
    toast('Umbrales restaurados.');
  });

  // Ctrl+1..9 salta entre secciones, como en la edicion Windows.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'F5') return;
    if (!event.ctrlKey) return;
    const index = Number.parseInt(event.key, 10);
    const items = [...document.querySelectorAll('.nav-item')];
    if (Number.isInteger(index) && index >= 1 && index <= items.length) {
      event.preventDefault();
      showPanel(items[index - 1].dataset.panel);
    }
  });
}

// ── arranque ─────────────────────────────────────────────────────────────────

const savedTheme = localStorage.getItem('rootcause-theme');
if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;

wire();
showPanel('resumen');
load();
