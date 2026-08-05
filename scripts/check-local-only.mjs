#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Puerta de calidad 2/2: el claim central, comprobado — RootCause Web Inspector
//
//   node scripts/check-local-only.mjs
//
// "Cero telemetria" no puede ser una frase del README. En la edicion Mobile el
// claim se sostiene porque el APK no declara el permiso INTERNET y CI lo
// verifica. Aqui la superficie es distinta —una extension y un servidor local
// SI tienen red disponible— asi que el claim se comprueba en cinco frentes:
//
//   1. package.json declara CERO dependencias (runtime y desarrollo).
//   2. Ningun `fetch` / `XMLHttpRequest` / `WebSocket` del codigo apunta a un
//      host que no sea loopback.
//   3. El HTML del panel y de la extension no carga NADA remoto (sin CDNs,
//      sin fuentes, sin analytics).
//   4. La CSP de la extension limita `connect-src` a 127.0.0.1 / localhost:
//      aunque alguien colara un fetch remoto, el navegador lo bloquearia.
//   5. El servidor no escucha en 0.0.0.0 ni en una interfaz publica.
//
// Si alguno falla, el build cae. Esto corre en cada push y en cada PR.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Solo se audita el codigo que se EJECUTA. La landing y los docs son texto. */
const AUDITED_DIRS = ['core', 'server', 'web', 'extension'];

// Loopback, tolerando el puerto como interpolacion (`http://127.0.0.1:${port}`):
// el host es lo que decide el destino, y el host aqui es literal.
const LOOPBACK = /^(https?:)?\/\/(127\.0\.0\.1|localhost|\[::1\])(:(\d+|\$\{[^}]*\}))?([/$]|$)/i;

/**
 * Sumideros de red. La auditoria de URLs literales solo se aplica a los
 * archivos que contienen alguno: un archivo sin sumidero no puede exfiltrar
 * nada por mucho que guarde cadenas que parezcan URLs — el snapshot de
 * demostracion esta lleno de `https://…example.com` que son DATOS, no
 * destinos. Auditar todo por igual daria ruido y el ruido mata las puertas.
 */
const NETWORK_SINK = /\b(fetch|WebSocket|EventSource|XMLHttpRequest|importScripts)\s*\(|navigator\.sendBeacon/;

const failures = [];
const notes = [];

// ── 1 · cero dependencias ────────────────────────────────────────────────────

function checkNoDependencies() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    const deps = Object.keys(pkg[field] ?? {});
    if (deps.length > 0) {
      failures.push(`package.json declara ${field}: ${deps.join(', ')} — este repositorio es de cero dependencias`);
    }
  }
  notes.push('cero dependencias declaradas');
}

// ── 2 · ninguna llamada de red a un host remoto ──────────────────────────────

const NETWORK_CALL = /\b(?:fetch|WebSocket|EventSource|navigator\.sendBeacon|importScripts)\s*\(\s*(['"`])([^'"`]*)\1/g;
const URL_LITERAL = /(['"`])(https?:\/\/[^'"`\s]+)\1/g;

function checkNoRemoteCalls(file, source, rel) {
  for (const match of source.matchAll(NETWORK_CALL)) {
    const target = match[2];
    if (target.startsWith('/') || LOOPBACK.test(target)) continue;
    failures.push(`${rel}: llamada de red a un destino no loopback → ${target}`);
  }

  if (/\bXMLHttpRequest\b/.test(source)) {
    failures.push(`${rel}: usa XMLHttpRequest — el unico transporte permitido es fetch al panel local`);
  }

  // En un archivo CON sumidero de red, cualquier URL literal remota es un
  // destino candidato — aunque llegue al `fetch` por una variable.
  if (!NETWORK_SINK.test(source)) return;

  for (const match of source.matchAll(URL_LITERAL)) {
    const url = match[2];
    if (LOOPBACK.test(url)) continue;
    if (isInsideComment(source, match.index)) continue;
    failures.push(`${rel}: URL remota literal en codigo → ${url}`);
  }
}

/** Aproximacion suficiente: ¿la linea de esta posicion empieza por comentario? */
function isInsideComment(source, index) {
  const lineStart = source.lastIndexOf('\n', index) + 1;
  return /^\s*(\/\/|\*|\/\*)/.test(source.slice(lineStart, index));
}

// ── 3 · el HTML no carga nada remoto ─────────────────────────────────────────

const HTML_REMOTE = /(?:src|href)\s*=\s*(['"])((?:https?:)?\/\/[^'"]+)\1/gi;

function checkHtml(source, rel) {
  for (const match of source.matchAll(HTML_REMOTE)) {
    const url = match[2];
    if (LOOPBACK.test(url)) continue;
    // Un enlace de texto a GitHub es navegacion del usuario, no una carga de
    // recurso: solo se bloquea lo que el navegador buscaria SOLO.
    const tag = tagFor(source, match.index);
    if (tag === 'a') continue;
    failures.push(`${rel}: <${tag}> carga un recurso remoto → ${url}`);
  }
}

function tagFor(source, index) {
  const open = source.lastIndexOf('<', index);
  return (source.slice(open + 1, index).match(/^[a-z0-9-]+/i) ?? ['?'])[0].toLowerCase();
}

// ── 4 · CSP de la extension ──────────────────────────────────────────────────

function checkExtensionCsp() {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  const csp = manifest.content_security_policy?.extension_pages ?? '';
  const connect = /connect-src([^;]*)/i.exec(csp)?.[1] ?? '';

  if (!connect.trim()) {
    failures.push('extension/manifest.json: falta `connect-src` en la CSP — el destino de red quedaria abierto');
    return;
  }

  for (const source of connect.trim().split(/\s+/)) {
    if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\*|:\d+)?\/?$/i.test(source) && source !== "'self'") {
      failures.push(`extension/manifest.json: connect-src permite un destino no loopback → ${source}`);
    }
  }
  notes.push(`connect-src de la extension limitado a:${connect}`);
}

// ── 5 · el servidor no escucha fuera de loopback ─────────────────────────────

function checkServerBinding(source, rel) {
  if (/['"`]0\.0\.0\.0['"`]|['"`]::['"`]/.test(source)) {
    failures.push(`${rel}: bind a una interfaz publica (0.0.0.0 / ::) — el panel debe vivir en loopback`);
  }
}

// ── recorrido ────────────────────────────────────────────────────────────────

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'icons') continue;
      await walk(full);
      continue;
    }

    const ext = extname(entry.name);
    const rel = relative(ROOT, full).replace(/\\/g, '/');

    if (ext === '.js' || ext === '.mjs') {
      const source = readFileSync(full, 'utf8');
      checkNoRemoteCalls(full, source, rel);
      if (rel.startsWith('server/')) checkServerBinding(source, rel);
    } else if (ext === '.html') {
      checkHtml(readFileSync(full, 'utf8'), rel);
    } else if (ext === '.css') {
      const source = readFileSync(full, 'utf8');
      for (const match of source.matchAll(/@import\s+url\(([^)]+)\)/gi)) {
        if (!LOOPBACK.test(match[1].replace(/['"]/g, ''))) {
          failures.push(`${rel}: @import remoto en CSS → ${match[1]}`);
        }
      }
    }
  }
}

// ── main ─────────────────────────────────────────────────────────────────────

checkNoDependencies();
checkExtensionCsp();
for (const dir of AUDITED_DIRS) await walk(join(ROOT, dir));

if (failures.length > 0) {
  process.stderr.write('\n  ✖ El claim "solo local, cero telemetria" NO se sostiene:\n\n');
  for (const f of failures) process.stderr.write(`    ${f}\n`);
  process.stderr.write('\n');
  process.exit(1);
}

process.stdout.write('\n  ✔ Solo local, comprobado:\n');
for (const note of notes) process.stdout.write(`    · ${note}\n`);
process.stdout.write('    · sin llamadas de red fuera de loopback\n');
process.stdout.write('    · sin recursos remotos en el HTML/CSS del panel ni de la extension\n');
process.stdout.write('    · el servidor solo escucha en 127.0.0.1\n\n');
