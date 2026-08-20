#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Servidor de fixtures de Browser Guard — RootCause Web Inspector
//
//   node scripts/serve-fixtures.mjs [--port 8099]
//
// Sirve `test/fixtures/page-guard/` para poder probar Browser Guard a mano en
// un Chromium real. Es una herramienta de DESARROLLO: no forma parte del
// producto, no se empaqueta en el release y no toca la evidencia del usuario.
//
// Por que hace falta un servidor y no basta con abrir los archivos:
//
//   1. El content script solo se inyecta en `http://` y `https://`. Un
//      `file://` no se analiza — y eso es deliberado.
//   2. El manifiesto EXCLUYE `127.0.0.1` y `localhost`, que es donde vive el
//      panel: RootCause no se analiza a si mismo.
//
// De ahi la URL recomendada: `http://fixtures.localhost:8099/`. Chromium
// resuelve cualquier `*.localhost` a loopback (RFC 6761), asi que el trafico no
// sale del equipo, pero el host NO es `localhost` a secas y el content script
// si se inyecta. Sigue escuchando solo en 127.0.0.1.
// ─────────────────────────────────────────────────────────────────────────────

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../test/fixtures/page-guard', import.meta.url)));
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const portIndex = process.argv.indexOf('--port');
const port = portIndex > -1 ? Number.parseInt(process.argv[portIndex + 1] ?? '', 10) : 8099;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  process.stderr.write('  --port necesita un numero entre 1 y 65535\n');
  process.exit(2);
}

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://fixtures').pathname);
  const rel = path === '/' ? 'index.html' : path.slice(1);
  const target = resolve(join(ROOT, normalize(rel)));

  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 — fuera de la carpeta de fixtures');
  }

  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not-a-file');
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    return res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 — no encontrado');
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    process.stderr.write(`\n  El puerto ${port} ya esta en uso.\n  Prueba: node scripts/serve-fixtures.mjs --port ${port + 1}\n\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(port, HOST, () => {
  process.stdout.write(
    [
      '',
      '  Fixtures de RootCause Browser Guard',
      '',
      `  Abre:  http://fixtures.localhost:${port}/`,
      `  (evita http://localhost:${port}/ y http://127.0.0.1:${port}/ — el content script`,
      '   excluye el origen del panel local y ahi no se analizaria nada)',
      '',
      '  Son SIMULACIONES: no envian datos y no aceptan credenciales.',
      '  Ctrl+C para detener.',
      '',
    ].join('\n'),
  );
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
