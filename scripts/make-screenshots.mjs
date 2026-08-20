#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Genera las capturas de pantalla de la documentacion — RootCause Web Inspector
//
//   node scripts/make-screenshots.mjs
//   node scripts/make-screenshots.mjs --chrome "C:\\ruta\\a\\chrome.exe"
//
// Las capturas se versionan en `docs/img/`, pero se GENERAN desde codigo — la
// misma regla que ya se aplica a los iconos PNG de la extension. Motivo: una
// imagen en un repositorio de seguridad es una afirmacion sobre el producto, y
// una afirmacion que nadie puede reproducir vale lo mismo que un rumor.
//
// Herramienta de DESARROLLO: no forma parte del producto, no se empaqueta en el
// release y no corre en CI (necesita un Chromium instalado en el equipo).
//
// Requisitos:
//   · Chrome, Edge o cualquier Chromium instalado.
//   · El panel local corriendo:      node server/cli.js
//   · El servidor de fixtures:       node scripts/serve-fixtures.mjs
//
// Cero dependencias, como todo el repositorio: se habla con Chrome por el
// DevTools Protocol usando el `WebSocket` nativo de Node >= 22.
// ─────────────────────────────────────────────────────────────────────────────

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_DIR = join(ROOT, 'docs', 'img');

const PANEL = 'http://127.0.0.1:7317';
const FIXTURES = 'http://fixtures.localhost:8099';

const VIEWPORT = { width: 1440, height: 900 };
const DEBUG_PORT = 9333;

/** Rutas habituales de un Chromium en cada plataforma. */
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

/**
 * Las capturas que van a la documentacion.
 *
 * `panel` es el `data-panel` de la pestaña del panel local; el script la
 * selecciona antes de disparar, para que cada imagen enseñe lo que dice.
 */
const SHOTS = [
  {
    file: 'panel-resumen.png',
    url: `${PANEL}/`,
    panel: 'resumen',
    alt: 'Pestaña Resumen del panel local, con el semaforo en critico y el hallazgo de Browser Guard',
  },
  {
    file: 'panel-paginas-sospechosas.png',
    url: `${PANEL}/`,
    panel: 'paginas',
    fullPage: true,
    alt: 'Pestaña Paginas sospechosas, con el evento Browser-in-the-Browser y sus señales',
  },
  {
    file: 'panel-configuracion.png',
    url: `${PANEL}/`,
    panel: 'configuracion',
    alt: 'Pestaña Configuracion, con los umbrales de Browser Guard editables',
  },
  {
    file: 'panel-navegador-cobertura.png',
    url: `${PANEL}/`,
    panel: 'navegador',
    alt: 'Pestaña Navegador con la tabla de cobertura de la captura',
  },
  {
    file: 'fixture-bitb.png',
    url: `${FIXTURES}/bitb-simulado.html`,
    alt: 'Fixture de simulacion: una ventana falsa del navegador dibujada dentro de la pagina',
  },
];

// ── CDP minimo ───────────────────────────────────────────────────────────────

let nextId = 1;

/** Abre una sesion del DevTools Protocol contra una pestaña de Chrome. */
async function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  const pending = new Map();

  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error('no se pudo abrir la sesion CDP')), { once: true });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const resolver = pending.get(message.id);
    if (!resolver) return;
    pending.delete(message.id);
    if (message.error) resolver.reject(new Error(message.error.message));
    else resolver.resolve(message.result);
  });

  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close: () => socket.close(),
  };
}

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} respondio ${res.status}`);
  return res.json();
}

// ── main ─────────────────────────────────────────────────────────────────────

function resolveChrome() {
  const flag = process.argv.indexOf('--chrome');
  if (flag > -1 && process.argv[flag + 1]) return process.argv[flag + 1];
  const found = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!found) {
    process.stderr.write(
      '\n  No encuentro un Chromium instalado.\n' +
        '  Pasalo a mano:  node scripts/make-screenshots.mjs --chrome "<ruta>"\n\n',
    );
    process.exit(1);
  }
  return found;
}

async function assertServersUp() {
  // Ojo: Node NO resuelve `*.localhost` a loopback como hace Chromium, asi que
  // la comprobacion va contra 127.0.0.1 aunque la captura use `fixtures.localhost`.
  for (const [name, url] of [['panel local', `${PANEL}/api/health`], ['fixtures', 'http://127.0.0.1:8099/']]) {
    try {
      await fetch(url);
    } catch {
      process.stderr.write(
        `\n  El servidor de ${name} no responde en ${url}.\n` +
          '  Arranca los dos antes de generar las capturas:\n\n' +
          '    node server/cli.js\n' +
          '    node scripts/serve-fixtures.mjs\n\n',
      );
      process.exit(1);
    }
  }
}

await assertServersUp();

const chromePath = resolveChrome();
const profile = join(tmpdir(), `rootcause-shots-${process.pid}`);
mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
  'about:blank',
], { stdio: 'ignore' });

let session;
try {
  // Esperar a que el puerto de depuracion conteste.
  let target = null;
  for (let i = 0; i < 40 && !target; i += 1) {
    await wait(250);
    try {
      const tabs = await fetchJson(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      target = tabs.find((t) => t.type === 'page') ?? null;
    } catch {
      target = null;
    }
  }
  if (!target) throw new Error('Chrome no expuso ninguna pestaña por el puerto de depuracion');

  session = await connect(target.webSocketDebuggerUrl);
  await session.send('Page.enable');
  await session.send('Runtime.enable');

  for (const shot of SHOTS) {
    await session.send('Page.navigate', { url: shot.url });
    await wait(1400); // el panel carga sus datos por fetch

    if (shot.panel) {
      await session.send('Runtime.evaluate', {
        expression: `document.querySelector('[data-panel="${shot.panel}"]').click()`,
      });
      await wait(400);
    }

    // `captureBeyondViewport` recorta menos la verdad: una captura que corta el
    // segundo hallazgo justo por debajo del pliegue enseña menos de lo que hay.
    const { data } = await session.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: shot.fullPage === true,
    });
    const target = join(OUT_DIR, shot.file);
    writeFileSync(target, Buffer.from(data, 'base64'));
    process.stdout.write(`  ✔ ${shot.file}\n`);
  }
} finally {
  session?.close();
  chrome.kill();
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // Perfil temporal bloqueado por Chrome al cerrarse: se limpia solo.
  }
}

process.stdout.write(`\n  ${SHOTS.length} captura(s) en docs/img/\n\n`);
