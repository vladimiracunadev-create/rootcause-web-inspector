#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Puerta de calidad 3/3: la frontera de privacidad de Browser Guard
//
//   node scripts/check-page-guard-privacy.mjs
//
// Browser Guard es la primera capacidad de RootCause que MIRA la estructura de
// las paginas que visitas. Eso obliga a mover una frase del README a una
// comprobacion ejecutable, igual que se hizo con "cero telemetria".
//
// Lo que este script hace cumplir, archivo por archivo:
//
//   1. Ni un `.value` de input, textarea o elemento editable.
//   2. Ni `innerHTML`, `outerHTML`, `insertAdjacentHTML` ni `document.write`.
//   3. Ni capturas de pestaña o de pantalla, ni `getDisplayMedia`,
//      ni `MediaRecorder`, ni `canvas.toDataURL` (que es OCR por la puerta de
//      atras).
//   4. Ni un listener de teclado, de pegado, de `input` o de `change`.
//   5. Ni `FormData`.
//   6. Ni `webRequest` / `declarativeNetRequest` — la renuncia deliberada del
//      producto no se toca ni para esto.
//   7. Ni `eval` ni `new Function`.
//   8. Ni un solo sumidero de red en los archivos de Browser Guard: no hay
//      destinos nuevos, ni loopback siquiera. El unico envio del producto
//      sigue viviendo en `background.js`.
//   9. El descriptor que sale de la pagina se filtra por una lista de claves
//      declarada, esa lista coincide con la del motor, y ninguna de sus claves
//      tiene forma de texto libre.
//  10. Ninguna clave con forma de texto libre (`text`, `html`, `title`,
//      `value`, `content`…) viaja al service worker.
//  11. El manifiesto declara el content script en mundo AISLADO, en
//      `document_start`, fuera del panel local, y `notifications` como permiso
//      OPCIONAL — no obligatorio.
//
// Los comentarios se ELIMINAN antes de analizar. Si no, este mismo archivo —y
// la cabecera del content script, que enumera lo prohibido— se acusarian solos.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Archivos que forman Browser Guard. Todos pasan por todas las reglas. */
const GUARD_FILES = [
  'core/page_guard_engine.js',
  'extension/page_guard_engine.js',
  'extension/page_guard_content.js',
  'extension/page_guard_background.js',
  'extension/warning.js',
];

const failures = [];
const notes = [];

// ── 1..8 · APIs prohibidas ───────────────────────────────────────────────────

const BANNED = [
  [/\.value(?![\w$])/, 'lee `.value` — el contenido de un campo jamas se toca'],
  [/\bvalueOf\s*\(\s*\)\s*\.\s*value/, 'intenta llegar al valor de un campo por un rodeo'],
  [/\b(innerHTML|outerHTML|insertAdjacentHTML)\b/, 'usa HTML crudo — todo se pinta con textContent'],
  [/\bdocument\s*\.\s*write\b/, 'usa document.write'],
  [/\bcaptureVisibleTab\b/, 'captura la pestaña — no se toman capturas de pantalla'],
  [/\bgetDisplayMedia\b/, 'captura la pantalla'],
  [/\bMediaRecorder\b/, 'graba medios'],
  [/\btoDataURL\b|\bgetImageData\b|\btoBlob\b/, 'rasteriza un canvas — la puerta de atras del OCR'],
  [
    /addEventListener\s*\(\s*['"`](keydown|keyup|keypress|input|beforeinput|paste|cut|copy|change|compositionstart|compositionupdate|compositionend)['"`]/,
    'instala un listener de teclado, pegado o entrada',
  ],
  [/\bon(keydown|keyup|keypress|paste|input|change)\s*=/, 'asigna un manejador de teclado, pegado o entrada'],
  [/\bnew\s+FormData\b|\bFormData\s*\(/, 'usa FormData'],
  [/\bchrome\s*\.\s*webRequest\b|\bwebRequestBlocking\b|\bdeclarativeNetRequest\b/, 'usa inspeccion de trafico'],
  [/\beval\s*\(/, 'usa eval'],
  [/\bnew\s+Function\s*\(/, 'usa new Function'],
  [/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\s*\(|\bEventSource\s*\(|sendBeacon|\bimportScripts\s*\(/,
    'abre un sumidero de red — Browser Guard no envia nada a ningun sitio'],
];

/** Claves con forma de texto libre. Ninguna puede salir de la pagina. */
const FREE_TEXT_KEY = /^(text|textcontent|innertext|html|innerhtml|outerhtml|content|title|value|label|dom|markup|snippet|body|excerpt)$/i;

// ── utilidades ───────────────────────────────────────────────────────────────

/**
 * Elimina comentarios respetando cadenas y plantillas.
 *
 * Necesario de verdad: la cabecera del content script ENUMERA lo prohibido
 * (`.value`, `innerHTML`…) para que quien lo lea sepa donde esta la linea. Sin
 * este paso, el documento que explica la regla romperia la regla.
 */
function stripComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n) {
        out += source[i];
        if (source[i] === '\\') {
          out += source[i + 1] ?? '';
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function lineOf(source, index) {
  return source.slice(0, index).split('\n').length;
}

/** Extrae el arreglo de literales de cadena de `const NAME = [ … ];`. */
function stringArrayLiteral(source, name) {
  const match = new RegExp(`const\\s+${name}\\s*=\\s*\\[([^\\]]*)\\]`).exec(source);
  if (!match) return null;
  return [...match[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]);
}

/** Extrae `export const NAME = Object.freeze([ … ]);`. */
function frozenStringArray(source, name) {
  const match = new RegExp(`export\\s+const\\s+${name}\\s*=\\s*Object\\.freeze\\(\\[([^\\]]*)\\]`).exec(source);
  if (!match) return null;
  return [...match[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2]);
}

// ── main ─────────────────────────────────────────────────────────────────────

const sources = new Map();

for (const rel of GUARD_FILES) {
  const full = join(ROOT, rel);
  if (!existsSync(full)) {
    failures.push(`${rel}: falta un archivo de Browser Guard`);
    continue;
  }
  const raw = readFileSync(full, 'utf8');
  sources.set(rel, { raw, code: stripComments(raw) });
}

// 1..8 · APIs prohibidas
for (const [rel, { code }] of sources) {
  for (const [pattern, why] of BANNED) {
    const re = new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`);
    for (const match of code.matchAll(re)) {
      failures.push(`${rel}:${lineOf(code, match.index)}: ${why} → ${match[0].trim()}`);
    }
  }
}
notes.push(`${sources.size} archivo(s) de Browser Guard sin APIs prohibidas`);

// 9 · el descriptor se filtra por una lista declarada, y las dos coinciden
const content = sources.get('extension/page_guard_content.js');
const engine = sources.get('core/page_guard_engine.js');

if (content && engine) {
  const declared = stringArrayLiteral(content.code, 'DESCRIPTOR_KEYS');
  const canonical = frozenStringArray(engine.code, 'PAGE_GUARD_DESCRIPTOR_KEYS');

  if (!declared) {
    failures.push('extension/page_guard_content.js: no declara `const DESCRIPTOR_KEYS = [...]`');
  } else if (!canonical) {
    failures.push('core/page_guard_engine.js: no declara `PAGE_GUARD_DESCRIPTOR_KEYS`');
  } else {
    const a = [...declared].sort().join(',');
    const b = [...canonical].sort().join(',');
    if (a !== b) {
      failures.push(
        'la lista de claves del descriptor DIVERGE entre el content script y el motor:\n' +
          `        content script: ${a}\n` +
          `        motor:          ${b}`,
      );
    } else {
      notes.push(`descriptor limitado a ${declared.length} clave(s): ${a}`);
    }
  }

  // 10 · ninguna clave con forma de texto libre
  for (const key of declared ?? []) {
    if (FREE_TEXT_KEY.test(key)) {
      failures.push(`extension/page_guard_content.js: la clave \`${key}\` del descriptor tiene forma de texto libre`);
    }
  }

  // El envio TIENE que pasar por el filtro. Sin esto, la lista seria decorativa.
  if (!/return\s+pick\s*\(\s*descriptor\s*,\s*DESCRIPTOR_KEYS\s*\)/.test(content.code)) {
    failures.push(
      'extension/page_guard_content.js: el descriptor no se filtra con `pick(descriptor, DESCRIPTOR_KEYS)` ' +
        'antes de salir del frame',
    );
  }

  // El texto que se mira NUNCA puede viajar en un mensaje.
  for (const match of content.code.matchAll(/sendMessage\s*\(([\s\S]{0,400}?)\)\s*[;.]/g)) {
    if (/textContent|innerText|outerHTML|innerHTML/.test(match[1])) {
      failures.push(
        `extension/page_guard_content.js:${lineOf(content.code, match.index)}: ` +
          'un mensaje al service worker lleva texto de la pagina',
      );
    }
  }

  // La lectura de texto esta acotada y declarada.
  const textReads = [...content.code.matchAll(/\.textContent/g)];
  if (!/maxHeaderTextChars/.test(content.code)) {
    failures.push('extension/page_guard_content.js: lee texto sin un limite `maxHeaderTextChars` declarado');
  }
  for (const match of textReads) {
    const window = content.code.slice(match.index, match.index + 160);
    if (!/\.slice\s*\(\s*0\s*,\s*LIMITS\.maxHeaderTextChars\s*\)/.test(window)) {
      failures.push(
        `extension/page_guard_content.js:${lineOf(content.code, match.index)}: ` +
          'lectura de `textContent` sin acotar a `LIMITS.maxHeaderTextChars`',
      );
    }
  }
  notes.push(`${textReads.length} lectura(s) de textContent, todas acotadas y solo para extraer hostnames`);
}

// 11 · manifiesto
const manifestPath = join(ROOT, 'extension', 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const scripts = manifest.content_scripts ?? [];
  const guard = scripts.find((s) => (s.js ?? []).includes('page_guard_content.js'));

  if (!guard) {
    failures.push('extension/manifest.json: no declara el content script de Browser Guard');
  } else {
    if (guard.world && guard.world !== 'ISOLATED') {
      failures.push(`extension/manifest.json: el content script corre en el mundo \`${guard.world}\` — debe ser ISOLATED`);
    }
    if (guard.run_at !== 'document_start') {
      failures.push('extension/manifest.json: el content script debe correr en `document_start`');
    }
    for (const pattern of guard.matches ?? []) {
      if (!/^https?:\/\//.test(pattern)) {
        failures.push(`extension/manifest.json: el content script se inyecta en un esquema no HTTP → ${pattern}`);
      }
    }
    const excluded = (guard.exclude_matches ?? []).join(' ');
    if (!/127\.0\.0\.1/.test(excluded) || !/localhost/.test(excluded)) {
      failures.push('extension/manifest.json: el content script deberia excluir el panel local (127.0.0.1 y localhost)');
    }
    notes.push('content script: mundo aislado, document_start, solo http/https, panel local excluido');
  }

  if ((manifest.permissions ?? []).includes('notifications')) {
    failures.push('extension/manifest.json: `notifications` debe ser un permiso OPCIONAL, no obligatorio');
  }
  if (!(manifest.optional_permissions ?? []).includes('notifications')) {
    failures.push('extension/manifest.json: falta `notifications` en `optional_permissions`');
  }
  for (const banned of ['webRequest', 'webRequestBlocking', 'declarativeNetRequest', 'proxy', 'debugger']) {
    if ((manifest.permissions ?? []).includes(banned)) {
      failures.push(`extension/manifest.json: permiso prohibido por diseño → ${banned}`);
    }
  }
  notes.push('notifications es opcional; sin webRequest, proxy ni debugger');
}

// ── salida ───────────────────────────────────────────────────────────────────

if (failures.length > 0) {
  process.stderr.write('\n  ✖ La frontera de privacidad de Browser Guard NO se sostiene:\n\n');
  for (const f of failures) process.stderr.write(`    ${f}\n`);
  process.stderr.write('\n');
  process.exit(1);
}

process.stdout.write('\n  ✔ Frontera de privacidad de Browser Guard, comprobada:\n');
for (const note of notes) process.stdout.write(`    · ${note}\n`);
process.stdout.write('    · sin lectura de campos, sin HTML crudo, sin capturas ni OCR\n');
process.stdout.write('    · sin listeners de teclado, pegado o entrada, sin FormData\n');
process.stdout.write('    · sin webRequest y sin un solo destino de red nuevo\n\n');
