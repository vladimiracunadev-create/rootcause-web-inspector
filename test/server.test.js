// Tests del panel local — RootCause Web Inspector
//
// Son tests de integracion reales: levantan el servidor en un puerto efimero y
// le hablan por HTTP. Las guardas de seguridad (Host y Origin) son la unica
// barrera entre tu evidencia y cualquier pagina web abierta en el navegador —
// merecen probarse contra el servidor de verdad, no contra un mock.
//
// El directorio de datos se redirige a una carpeta temporal para no tocar el
// historial real de quien corre los tests.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let server;
let base;
let dataHome;

before(async () => {
  dataHome = await mkdtemp(join(tmpdir(), 'rootcause-web-test-'));
  process.env.ROOTCAUSE_WEB_HOME = dataHome;

  const { createServer } = await import('../server/server.js');
  server = createServer({ demo: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dataHome, { recursive: true, force: true });
  delete process.env.ROOTCAUSE_WEB_HOME;
});

/**
 * Peticion cruda por `node:http`: permite enviar cabeceras que `fetch`
 * prohibe, como Host. Es el unico camino para probar la guarda de rebinding.
 */
function rawRequest(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port: server.address().port, path, method: 'GET', headers },
      (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

/** fetch normal, con cabeceras JSON por defecto. */
function call(path, options = {}) {
  return fetch(`${base}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
  });
}

// ── superficie basica ────────────────────────────────────────────────────────

describe('API del panel', () => {
  test('GET /api/health identifica el producto y su version', async () => {
    const body = await (await call('/api/health')).json();
    assert.equal(body.product, 'rootcause-web-inspector');
    assert.match(body.version, /^\d+\.\d+\.\d+$/);
    assert.equal(body.hasSnapshot, true);
  });

  test('GET /api/status devuelve el veredicto de la demo con sus hallazgos', async () => {
    const body = await (await call('/api/status')).json();
    assert.equal(body.empty, false);
    assert.equal(body.snapshot.source, 'demo');
    assert.ok(body.findings.length > 0);
    assert.ok(['normal', 'warning', 'critical'].includes(body.verdict));
  });

  test('GET / sirve el panel', async () => {
    const res = await call('/');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /RootCause Web Inspector/);
  });

  test('el panel importa el mismo motor de reglas que el servidor', async () => {
    const res = await call('/core/rule_engine.js');
    assert.equal(res.status, 200);
    assert.match(await res.text(), /export function evaluate/);
  });

  test('una ruta desconocida de la API responde 404 con JSON', async () => {
    const res = await call('/api/no-existe');
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error, 'not-found');
  });
});

// ── ingesta y persistencia ───────────────────────────────────────────────────

describe('ingesta de snapshots', () => {
  test('POST /api/snapshot evalua, responde el veredicto y persiste en el historial', async () => {
    // Esquema 1 a proposito: comprueba que el panel sigue ingiriendo una
    // captura de la v0.1.0 sin romperse, ahora que el esquema vigente es el 2.
    const snapshot = {
      schema: 1,
      version: '0.1.0',
      capturedAt: new Date().toISOString(),
      source: 'extension',
      browser: { name: 'Test', thirdPartyCookies: 'blocked' },
      cookies: {
        available: true,
        reason: '',
        items: [{ domain: 'outlook.live.com', name: 'x', secure: false, session: true, expiresDays: 0 }],
      },
    };

    const res = await call('/api/snapshot', { method: 'POST', body: JSON.stringify(snapshot) });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).verdict, 'critical');

    const history = await (await call('/api/history')).json();
    assert.ok(history.entries.length >= 1);
    assert.equal(history.entries[0].source, 'extension');

    // Y quedo escrito en disco, no solo en memoria.
    const raw = await readFile(join(dataHome, 'history.jsonl'), 'utf8');
    assert.ok(raw.trim().length > 0);
  });

  test('un cuerpo que no es JSON se rechaza con 400', async () => {
    const res = await call('/api/snapshot', { method: 'POST', body: 'no-soy-json' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'invalid-json');
  });

  test('DELETE /api/history borra la evidencia local', async () => {
    assert.equal((await call('/api/history', { method: 'DELETE' })).status, 200);
    const history = await (await call('/api/history')).json();
    assert.equal(history.entries.length, 0);
  });

  test('POST /api/demo vuelve a cargar el snapshot de demostracion', async () => {
    assert.equal((await call('/api/demo', { method: 'POST' })).status, 200);
    const body = await (await call('/api/status')).json();
    assert.equal(body.snapshot.source, 'demo');
  });
});

// ── configuracion y export ───────────────────────────────────────────────────

describe('configuracion y export forense', () => {
  test('PUT /api/config guarda umbrales validos y reevalua la captura', async () => {
    const before = await (await call('/api/status')).json();

    const res = await call('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ cookieThirdPartyWarning: 1, cookieThirdPartyCritical: 2 }),
    });
    assert.equal((await res.json()).cookieThirdPartyWarning, 1);

    const after = await (await call('/api/status')).json();
    assert.equal(after.config.cookieThirdPartyCritical, 2);
    assert.ok(after.score >= before.score, 'bajar los umbrales no puede bajar el puntaje');
  });

  test('PUT /api/config descarta valores invalidos en vez de aceptarlos', async () => {
    const saved = await (await call('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ cookieLongLivedDays: 'muchos', inventado: 42, storageHeavyMb: -5 }),
    })).json();

    assert.equal(typeof saved.cookieLongLivedDays, 'number');
    assert.equal(saved.inventado, undefined);
    assert.ok(saved.storageHeavyMb > 0);
  });

  test('GET /api/export entrega el informe forense como descarga con huella', async () => {
    const res = await call('/api/export');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /attachment; filename="rootcause-web-.*\.json"/);

    const doc = await res.json();
    assert.match(doc.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(doc.product, 'rootcause-web-inspector');
  });
});

// ── guardas de seguridad ─────────────────────────────────────────────────────

describe('guardas de seguridad', () => {
  test('rechaza un Host que no sea loopback (defensa contra DNS rebinding)', async () => {
    // `fetch` no deja tocar la cabecera Host (es un nombre prohibido en la
    // spec), asi que este test baja a `node:http` — que es exactamente lo que
    // haria un atacante: hablarle al servidor sin pasar por un navegador.
    const res = await rawRequest('/api/status', { Host: 'evil.example.com' });
    assert.equal(res.status, 403);
    assert.equal(JSON.parse(res.body).error, 'host-not-allowed');
  });

  test('un Host loopback con puerto sigue siendo valido', async () => {
    const res = await rawRequest('/api/health', { Host: '127.0.0.1:9999' });
    assert.equal(res.status, 200);
  });

  test('rechaza a cualquier pagina web como origen de la API', async () => {
    const res = await call('/api/status', { headers: { Origin: 'https://sitio-cualquiera.example' } });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error, 'origin-not-allowed');
  });

  test('acepta a la extension del navegador', async () => {
    const res = await call('/api/status', {
      headers: { Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'chrome-extension://abcdefghijklmnopabcdefghijklmnop');
  });

  test('acepta al propio panel servido en loopback', async () => {
    const res = await call('/api/status', { headers: { Origin: base } });
    assert.equal(res.status, 200);
  });

  test('el preflight de un origen no permitido tambien se corta', async () => {
    const res = await call('/api/snapshot', {
      method: 'OPTIONS',
      headers: { Origin: 'https://sitio-cualquiera.example' },
    });
    assert.equal(res.status, 403);
  });

  test('bloquea el path traversal al servir estaticos', async () => {
    const res = await fetch(`${base}/../package.json`, { redirect: 'manual' });
    assert.notEqual(res.status, 200);
  });

  test('toda respuesta lleva CSP y nosniff', async () => {
    const res = await call('/');
    assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
  });
});
