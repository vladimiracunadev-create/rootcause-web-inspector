// ─────────────────────────────────────────────────────────────────────────────
// Panel local — RootCause Web Inspector
//
// Servidor HTTP con la biblioteca estandar de Node. Cero dependencias: lo que
// no se instala no se puede comprometer, y una herramienta de seguridad que
// arrastra 300 paquetes transitivos se contradice sola.
//
// Postura de seguridad de este servidor (documentada en SECURITY.md):
//
//   1. Escucha SOLO en loopback (127.0.0.1). No es alcanzable desde la red.
//   2. Valida la cabecera Host — defensa contra DNS rebinding, que es como una
//      pagina web cualquiera podria hablarle a un servidor de tu localhost.
//   3. Valida Origin: acepta la extension (chrome-extension:// …) y el propio
//      panel; rechaza cualquier pagina web. Un sitio no puede leer tu
//      evidencia ni inyectar un snapshot falso.
//   4. No hace NINGUNA peticion saliente. Nunca. Verificado en CI por
//      scripts/check-local-only.mjs.
// ─────────────────────────────────────────────────────────────────────────────

import { createServer as createHttpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

import { evaluate } from '../core/rule_engine.js';
import { demoSnapshot } from '../core/demo_snapshot.js';
import { buildForensicExport } from '../core/snapshot_json.js';
import { PRODUCT_VERSION } from '../core/models.js';
import { REPO_ROOT, WEB_ROOT, dataDir } from './paths.js';
import {
  appendHistory,
  clearHistory,
  readConfig,
  readHistory,
  toHistoryEntry,
  writeConfig,
} from './history_store.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** Tamaño maximo de un snapshot entrante. Un navegador cargado ronda 1-2 MB. */
const MAX_BODY_BYTES = 12 * 1024 * 1024;

/** Origenes de extension aceptados como emisores de snapshots. */
const EXTENSION_ORIGIN = /^(chrome-extension|moz-extension|extension|safari-web-extension):\/\/[a-z0-9-]+$/i;

/**
 * Crea el servidor del panel.
 *
 * @param {object} [options]
 * @param {number} [options.port]
 * @param {string} [options.host]
 * @param {boolean} [options.demo] arrancar con el snapshot de demostracion
 * @returns {import('node:http').Server}
 */
export function createServer({ port = 7317, host = '127.0.0.1', demo = true } = {}) {
  /** Estado en memoria: la ultima captura evaluada. */
  const state = { evaluation: null };

  if (demo) {
    state.evaluation = evaluate(demoSnapshot());
  }

  const server = createHttpServer(async (req, res) => {
    try {
      await handle(req, res, { state, port });
    } catch (err) {
      sendJson(res, 500, { error: 'internal-error', detail: String(err?.message ?? err) });
    }
  });

  server.on('listening', () => {
    const addr = server.address();
    const shown = typeof addr === 'object' && addr ? `${addr.address}:${addr.port}` : String(addr);
    process.stdout.write(
      [
        '',
        `  RootCause Web Inspector v${PRODUCT_VERSION}`,
        `  Panel local:  http://${shown.replace('::1', '[::1]')}/`,
        `  Datos:        ${dataDir()}`,
        `  Modo:         ${demo ? 'demostracion (datos de ejemplo)' : 'a la espera de la extension'}`,
        '',
        '  Escuchando solo en loopback. Ctrl+C para detener.',
        '',
      ].join('\n'),
    );
  });

  server.__rootcause = { state, port, host };
  return server;
}

// ── enrutado ─────────────────────────────────────────────────────────────────

/**
 * Punto de entrada de TODA peticion. El orden de las guardas es la postura de
 * seguridad del panel y no es intercambiable:
 *
 *   1. `Host` de loopback  → corta el DNS rebinding antes de mirar nada mas.
 *   2. `OPTIONS`           → preflight, que responde su propia guarda.
 *   3. `Origin` permitido  → solo para `/api/`; los estaticos no lo necesitan.
 *   4. metodo              → los estaticos son solo GET/HEAD.
 *
 * Invertir 1 y 3 dejaria que una pagina web llegase a la API con un `Origin`
 * falsificable. Las cuatro guardas tienen test de integracion en
 * `test/server.test.js`.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{state: {evaluation: object|null}, port: number}} ctx estado del servidor
 * @returns {Promise<void>} siempre responde; nunca lanza hacia el llamador
 */
async function handle(req, res, ctx) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = decodeURIComponent(url.pathname);

  if (!hostIsLoopback(req)) {
    return sendJson(res, 403, {
      error: 'host-not-allowed',
      detail: 'Este panel solo acepta peticiones dirigidas a 127.0.0.1 o localhost.',
    });
  }

  if (req.method === 'OPTIONS') return handlePreflight(req, res);

  if (path.startsWith('/api/')) {
    if (!originIsAllowed(req)) {
      return sendJson(res, 403, {
        error: 'origin-not-allowed',
        detail: 'Solo el panel local y la extension colectora pueden usar esta API.',
      });
    }
    applyCors(req, res);
    return handleApi(req, res, ctx, path, url);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'method-not-allowed' });
  }

  return serveStatic(res, path);
}

/**
 * Enrutador de `/api/`. Tabla plana a proposito: son ocho rutas y un `if` por
 * ruta se lee de un vistazo — un router generico aqui seria mas codigo que
 * rutas.
 *
 * Efectos secundarios por ruta: `POST /api/snapshot` MUTA `ctx.state` y ESCRIBE
 * en el historial del disco; `PUT /api/config` escribe la configuracion y
 * reevalua la captura en memoria; `DELETE /api/history` borra evidencia. El
 * resto solo lee.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{state: {evaluation: object|null}, port: number}} ctx
 * @param {string} path pathname ya decodificado
 * @param {URL} url URL completa, para leer `searchParams`
 * @returns {Promise<void>} responde 404 JSON si ninguna ruta coincide
 */
async function handleApi(req, res, ctx, path, url) {
  const { state } = ctx;

  // ── GET /api/health ────────────────────────────────────────────────────────
  if (path === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      product: 'rootcause-web-inspector',
      version: PRODUCT_VERSION,
      hasSnapshot: state.evaluation !== null,
      source: state.evaluation?.snapshot.source ?? null,
    });
  }

  // ── GET /api/status ────────────────────────────────────────────────────────
  if (path === '/api/status' && req.method === 'GET') {
    if (!state.evaluation) {
      return sendJson(res, 200, { empty: true, version: PRODUCT_VERSION });
    }
    return sendJson(res, 200, {
      empty: false,
      version: PRODUCT_VERSION,
      verdict: state.evaluation.verdict,
      score: state.evaluation.score,
      findings: state.evaluation.findings,
      snapshot: state.evaluation.snapshot,
      config: state.evaluation.config,
    });
  }

  // ── POST /api/snapshot ─────────────────────────────────────────────────────
  if (path === '/api/snapshot' && req.method === 'POST') {
    const body = await readBody(req, res);
    if (body === undefined) return;

    const config = await readConfig();
    const evaluation = evaluate(body, config);
    state.evaluation = evaluation;
    await appendHistory(toHistoryEntry(evaluation), config.historyLimit);

    return sendJson(res, 201, {
      verdict: evaluation.verdict,
      score: evaluation.score,
      findings: evaluation.findings.length,
    });
  }

  // ── POST /api/demo ─────────────────────────────────────────────────────────
  if (path === '/api/demo' && req.method === 'POST') {
    const config = await readConfig();
    state.evaluation = evaluate(demoSnapshot(), config);
    return sendJson(res, 200, { loaded: true, verdict: state.evaluation.verdict });
  }

  // ── GET / DELETE /api/history ──────────────────────────────────────────────
  if (path === '/api/history' && req.method === 'GET') {
    const limit = Number.parseInt(url.searchParams.get('limit') ?? '0', 10);
    return sendJson(res, 200, { entries: await readHistory(Number.isFinite(limit) ? limit : 0) });
  }

  if (path === '/api/history' && req.method === 'DELETE') {
    await clearHistory();
    return sendJson(res, 200, { cleared: true });
  }

  // ── GET / PUT /api/config ──────────────────────────────────────────────────
  if (path === '/api/config' && req.method === 'GET') {
    return sendJson(res, 200, await readConfig());
  }

  if (path === '/api/config' && req.method === 'PUT') {
    const body = await readBody(req, res);
    if (body === undefined) return;
    const saved = await writeConfig(body);
    if (state.evaluation) state.evaluation = evaluate(state.evaluation.snapshot, saved);
    return sendJson(res, 200, saved);
  }

  // ── GET /api/export ────────────────────────────────────────────────────────
  if (path === '/api/export' && req.method === 'GET') {
    if (!state.evaluation) return sendJson(res, 409, { error: 'no-snapshot' });
    const doc = await buildForensicExport(state.evaluation);
    const stamp = state.evaluation.snapshot.capturedAt.replace(/[:.]/g, '-');
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="rootcause-web-${stamp}.json"`,
      ...securityHeaders(),
    });
    return res.end(JSON.stringify(doc, null, 2));
  }

  return sendJson(res, 404, { error: 'not-found', path });
}

// ── estaticos ────────────────────────────────────────────────────────────────

/**
 * Sirve `web/` en la raiz y `core/` bajo /core/ — asi el panel importa el MISMO
 * motor de reglas y los MISMOS textos que usa el servidor. Una sola fuente de
 * verdad, sin duplicar la tabla de hallazgos en el front.
 */
async function serveStatic(res, path) {
  const mapped = path.startsWith('/core/')
    ? { root: join(REPO_ROOT, 'core'), rel: path.slice('/core/'.length) }
    : { root: WEB_ROOT, rel: path === '/' ? 'index.html' : path.slice(1) };

  const target = resolve(join(mapped.root, normalize(mapped.rel)));
  if (target !== mapped.root && !target.startsWith(mapped.root + sep)) {
    return sendJson(res, 403, { error: 'path-traversal-blocked' });
  }

  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not-a-file');
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      ...securityHeaders(),
    });
    return res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...securityHeaders() });
    return res.end('404 — no encontrado');
  }
}

// ── guardas ──────────────────────────────────────────────────────────────────

/**
 * Defensa contra DNS rebinding: una pagina web puede resolver su dominio a
 * 127.0.0.1 y hablarle a este servidor. Lo que NO puede es cambiar la cabecera
 * Host que envia el navegador — asi que exigir un Host de loopback corta el
 * ataque de raiz.
 */
export function hostIsLoopback(req) {
  const raw = req.headers?.host;
  if (!raw) return false;
  const hostname = String(raw).replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

/**
 * Solo el panel local y una extension de navegador pueden usar la API.
 * Una peticion sin Origin (curl, la propia extension en algunos navegadores)
 * se acepta: ya paso el filtro de Host y solo es alcanzable desde el equipo.
 */
export function originIsAllowed(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  if (EXTENSION_ORIGIN.test(origin)) return true;
  try {
    const url = new URL(origin);
    return url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  } catch {
    return false;
  }
}

function applyCors(req, res) {
  const origin = req.headers?.origin;
  if (origin && originIsAllowed(req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function handlePreflight(req, res) {
  if (!originIsAllowed(req)) {
    res.writeHead(403);
    return res.end();
  }
  applyCors(req, res);
  res.writeHead(204, securityHeaders());
  return res.end();
}

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    // El panel no carga NADA de fuera: sin CDNs, sin fuentes remotas, sin
    // analytics. La CSP lo convierte en una regla del navegador, no en una
    // promesa del README.
    'Content-Security-Policy':
      "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  };
}

// ── utilidades ───────────────────────────────────────────────────────────────

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...securityHeaders(),
  });
  res.end(body);
}

/**
 * Lee y parsea el cuerpo JSON. Devuelve `undefined` y responde el error si el
 * cuerpo es invalido o demasiado grande — el llamador solo tiene que salir.
 */
async function readBody(req, res) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      sendJson(res, 413, { error: 'payload-too-large', maxBytes: MAX_BODY_BYTES });
      req.destroy();
      return undefined;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    sendJson(res, 400, { error: 'invalid-json' });
    return undefined;
  }
}
