#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Puerta de calidad 1/2: sintaxis y estilo minimo — RootCause Web Inspector
//
//   node scripts/check-syntax.mjs
//
// El repositorio no tiene linter externo a proposito (cero dependencias). Este
// script cubre lo que de verdad rompe un build o deja basura en el codigo:
//
//   1. Todo .js/.mjs parsea (via `node --check`, el propio parser de Node).
//   2. Ningun JSON del repo esta corrupto.
//   3. Nadie dejo un `console.log` ni un `debugger` olvidado.
//   4. Ningun archivo mezcla finales de linea CRLF y LF.
//
// `node --check` PARSEA sin EJECUTAR. La diferencia importa: los archivos de la
// extension hablan con `chrome.*`, que no existe en Node, y `cli.js` arrancaria
// un servidor. Validar ejecutando seria peor que no validar.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.rootcause-web', 'icons']);

const errors = [];
let checked = 0;

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') && entry.name !== '.github') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(full);
    } else {
      await checkFile(full);
    }
  }
}

async function checkFile(file) {
  const ext = extname(file);
  const rel = relative(ROOT, file).replace(/\\/g, '/');

  if (ext === '.json' || ext === '.jsonc') {
    checked += 1;
    try {
      JSON.parse(stripJsonComments(readFileSync(file, 'utf8')));
    } catch (err) {
      errors.push(`${rel}: JSON invalido — ${err.message}`);
    }
    return;
  }

  if (ext !== '.js' && ext !== '.mjs') return;
  checked += 1;

  try {
    await run(process.execPath, ['--check', file]);
  } catch (err) {
    errors.push(`${rel}: ${firstLine(err.stderr ?? err.message)}`);
  }

  const source = readFileSync(file, 'utf8');

  // Solo la SENTENCIA `debugger` en su propia linea. La palabra tambien es un
  // permiso legitimo de extension (`chrome.debugger`) y aparece en esta misma
  // regla: buscarla suelta daria falsos positivos eternos.
  for (const [index, line] of source.split('\n').entries()) {
    if (/^\s*(\/\/|\*)/.test(line)) continue;
    if (/^\s*debugger\s*;?\s*$/.test(line)) errors.push(`${rel}:${index + 1}: quedo un \`debugger\``);
    if (/(^|[^.\w])console\.log\s*\(/.test(line)) errors.push(`${rel}:${index + 1}: quedo un \`console.log\``);
  }

  const crlf = (source.match(/\r\n/g) ?? []).length;
  const lf = (source.match(/(?<!\r)\n/g) ?? []).length;
  if (crlf > 0 && lf > 0) errors.push(`${rel}: mezcla finales de linea CRLF y LF`);
}

/** Los .jsonc del repo (markdownlint) llevan comentarios de linea. */
function stripJsonComments(text) {
  return text.replace(/^\s*\/\/.*$/gm, '');
}

function firstLine(text) {
  return String(text).split('\n').filter(Boolean).slice(0, 3).join(' | ');
}

await walk(ROOT);

if (errors.length > 0) {
  process.stderr.write(`\n  ✖ ${errors.length} problema(s) de sintaxis o estilo:\n\n`);
  for (const e of errors) process.stderr.write(`    ${e}\n`);
  process.stderr.write('\n');
  process.exit(1);
}

process.stdout.write(`  ✔ ${checked} archivo(s) revisados: sintaxis correcta, sin restos de depuracion.\n`);
