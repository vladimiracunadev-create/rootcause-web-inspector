#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// CLI — RootCause Web Inspector
//
//   node server/cli.js                 arranca el panel en http://127.0.0.1:7317
//   node server/cli.js --port 8080     otro puerto
//   node server/cli.js --no-demo       arranca vacio, esperando a la extension
//   node server/cli.js --open          abre el navegador al arrancar
//   node server/cli.js --check         evalua el snapshot demo y sale (util en CI)
//   node server/cli.js --help
//
// El host NO es configurable a proposito: exponer este panel en 0.0.0.0 seria
// publicar la evidencia de tu navegador en la red local. Si alguien lo necesita
// de verdad, que ponga un tunel delante y asuma la decision explicitamente.
// ─────────────────────────────────────────────────────────────────────────────

import { spawn } from 'node:child_process';
import { createServer } from './server.js';
import { evaluate } from '../core/rule_engine.js';
import { demoSnapshot } from '../core/demo_snapshot.js';
import { PRODUCT_VERSION, VERDICT_LIGHT } from '../core/models.js';
import { findingText, UI } from '../core/strings/es.js';

const HOST = '127.0.0.1';

const args = parseArgs(process.argv.slice(2));

if (args.help) {
  printHelp();
  process.exit(0);
}

if (args.version) {
  process.stdout.write(`rootcause-web-inspector ${PRODUCT_VERSION}\n`);
  process.exit(0);
}

if (args.check) {
  printEvaluation(evaluate(demoSnapshot()));
  process.exit(0);
}

const server = createServer({ port: args.port, host: HOST, demo: !args.noDemo });

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    process.stderr.write(
      `\n  El puerto ${args.port} ya esta en uso.\n` +
        `  Prueba: node server/cli.js --port ${args.port + 1}\n\n`,
    );
    process.exit(1);
  }
  throw err;
});

server.listen(args.port, HOST, () => {
  if (args.open) openBrowser(`http://${HOST}:${args.port}/`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    process.stdout.write('\n  Deteniendo el panel…\n');
    server.close(() => process.exit(0));
  });
}

// ── utilidades ───────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const out = { port: 7317, open: false, noDemo: false, help: false, version: false, check: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      const value = Number.parseInt(argv[++i] ?? '', 10);
      if (!Number.isInteger(value) || value < 1 || value > 65535) {
        process.stderr.write('  --port necesita un numero entre 1 y 65535\n');
        process.exit(2);
      }
      out.port = value;
    } else if (arg === '--open') out.open = true;
    else if (arg === '--no-demo') out.noDemo = true;
    else if (arg === '--check') out.check = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--version' || arg === '-v') out.version = true;
    else {
      process.stderr.write(`  Argumento desconocido: ${arg}\n  Usa --help\n`);
      process.exit(2);
    }
  }

  return out;
}

function printHelp() {
  process.stdout.write(`
  RootCause Web Inspector v${PRODUCT_VERSION}
  ${UI.tagline}

  Uso: node server/cli.js [opciones]

    -p, --port <n>   Puerto del panel local (por defecto 7317)
        --open       Abre el navegador al arrancar
        --no-demo    Arranca vacio, esperando la captura de la extension
        --check      Evalua el snapshot de demostracion y sale (sin servidor)
    -h, --help       Esta ayuda
    -v, --version    Version del producto

  El panel escucha SOLO en 127.0.0.1. No es alcanzable desde la red.

`);
}

/** Imprime una evaluacion en la consola. Es lo que usa --check en CI. */
function printEvaluation(evaluation) {
  const light = VERDICT_LIGHT[evaluation.verdict];
  process.stdout.write(`\n  ${light}  Veredicto: ${UI.verdict[evaluation.verdict]}  ·  puntaje ${evaluation.score}\n\n`);

  for (const finding of evaluation.findings) {
    const text = findingText(finding.id);
    const mark = finding.severity === 'critical' ? '🔴' : finding.severity === 'warning' ? '🟡' : 'ℹ️ ';
    process.stdout.write(`  ${mark} [${finding.id}] ${text.title}\n`);
    const detail = finding.evidence?.detail ?? finding.evidence?.sample ?? finding.evidence?.top;
    if (Array.isArray(detail)) {
      for (const line of detail.slice(0, 3)) process.stdout.write(`        · ${line}\n`);
    }
  }

  process.stdout.write(`\n  ${evaluation.findings.length} hallazgo(s).\n\n`);
}

/** Abre la URL en el navegador por defecto del sistema. */
function openBrowser(url) {
  const [cmd, cmdArgs] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];

  try {
    spawn(cmd, cmdArgs, { stdio: 'ignore', detached: true }).unref();
  } catch {
    // Sin navegador disponible (servidor headless): no es un error, el panel
    // sigue levantado y la URL ya se imprimio.
  }
}
