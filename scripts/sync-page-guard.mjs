#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Sincroniza el motor de Browser Guard — RootCause Web Inspector
//
//   node scripts/sync-page-guard.mjs           regenera la copia
//   node scripts/sync-page-guard.mjs --check    falla si esta desincronizada
//
// El problema, dicho sin adornos: una extension cargada desde `extension/` NO
// puede importar un archivo que viva fuera de su raiz. El motor tiene que
// existir en los dos sitios. Y dos copias mantenidas a mano son dos copias que
// un dia dejan de coincidir — normalmente el dia en que alguien cambia un peso
// solo en una y el panel empieza a contradecir a la advertencia del navegador.
//
// Solucion: una FUENTE canonica (`core/page_guard_engine.js`) y una copia
// GENERADA (`extension/page_guard_engine.js`) con cabecera propia. CI regenera
// y corre `git diff --exit-code`; si alguien edito la copia, el build cae.
//
// Es el mismo principio que ya usan los iconos PNG de la extension: se
// versionan, pero se generan desde codigo.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = join(ROOT, 'core', 'page_guard_engine.js');
const TARGET = join(ROOT, 'extension', 'page_guard_engine.js');

const BANNER = [
  '// ─────────────────────────────────────────────────────────────────────────────',
  '// ARCHIVO GENERADO — NO EDITAR A MANO',
  '//',
  '// Copia exacta de `core/page_guard_engine.js`, producida por',
  '// `scripts/sync-page-guard.mjs`. Existe porque una extension MV3 no puede',
  '// importar modulos fuera de su propia raiz.',
  '//',
  '// Cualquier cambio se hace en la FUENTE y se regenera:',
  '//',
  '//     node scripts/sync-page-guard.mjs',
  '//',
  '// CI regenera y corre `git diff --exit-code`: una copia editada a mano tumba',
  '// el build antes de que el panel y la extension puedan contradecirse.',
  '// ─────────────────────────────────────────────────────────────────────────────',
  '',
  '',
].join('\n');

/** Contenido exacto que debe tener la copia. */
function render() {
  const source = readFileSync(SOURCE, 'utf8').replace(/\r\n/g, '\n');
  return BANNER + source;
}

const check = process.argv.includes('--check');
const expected = render();

if (check) {
  const actual = existsSync(TARGET) ? readFileSync(TARGET, 'utf8').replace(/\r\n/g, '\n') : null;

  if (actual === null) {
    process.stderr.write('\n  ✖ Falta extension/page_guard_engine.js.\n    Ejecuta: node scripts/sync-page-guard.mjs\n\n');
    process.exit(1);
  }

  if (actual !== expected) {
    process.stderr.write(
      '\n  ✖ El motor de Browser Guard esta DESINCRONIZADO.\n' +
        '    core/page_guard_engine.js (fuente) y extension/page_guard_engine.js (copia)\n' +
        '    no coinciden. Regenera con:\n\n      node scripts/sync-page-guard.mjs\n\n',
    );
    process.exit(1);
  }

  process.stdout.write('  ✔ Motor de Browser Guard sincronizado (core → extension).\n');
  process.exit(0);
}

writeFileSync(TARGET, expected, 'utf8');
process.stdout.write(
  `  ✔ extension/page_guard_engine.js regenerado desde core/page_guard_engine.js (${expected.length} bytes).\n`,
);
