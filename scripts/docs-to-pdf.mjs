#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Genera los PDF de la documentacion del sistema — RootCause Web Inspector
//
//   node scripts/docs-to-pdf.mjs
//   node scripts/docs-to-pdf.mjs --only 03            solo los que empiecen por 03
//   node scripts/docs-to-pdf.mjs --chrome "C:\\ruta\\chrome.exe"
//   node scripts/docs-to-pdf.mjs --no-mermaid         sin renderizar diagramas
//
// El Markdown de `docs/system-documentation/` es la FUENTE. Los PDF son
// artefactos derivados: nunca se editan a mano y se regeneran cuando cambia el
// Markdown. Mantener dos versiones independientes seria mantener dos versiones
// que un dia dejan de coincidir — el mismo problema que ya resuelve
// `sync-page-guard.mjs` para el motor de Browser Guard.
//
// Herramienta de DESARROLLO: no forma parte del producto, no se empaqueta en el
// release y no corre en CI (necesita un Chromium instalado en el equipo).
//
// Cero dependencias, como todo el repositorio:
//
//   · Markdown → HTML con un renderizador propio, acotado a lo que esta
//     documentacion usa de verdad (titulos, parrafos, listas, tablas, citas,
//     bloques de codigo, enlaces y enfasis).
//   · HTML → PDF hablando con Chrome por el DevTools Protocol, igual que
//     `make-screenshots.mjs`.
//   · Los diagramas Mermaid se rasterizan con `mmdc` (mermaid-cli) SI esta
//     instalado. Si no lo esta, el diagrama sale como bloque de codigo con un
//     aviso visible — se degrada, no se miente.
// ─────────────────────────────────────────────────────────────────────────────

import { spawn, execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOCS_DIR = join(ROOT, 'docs', 'system-documentation');
const OUT_DIR = join(DOCS_DIR, 'pdf');

const DEBUG_PORT = 9334;

/** Metadatos de portada. La version sale de package.json: una sola fuente. */
const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const SYSTEM_NAME = 'RootCause Web Inspector';
const VERSION = PKG.version;

/** Fecha del build, en formato largo y en ISO para el pie. */
const BUILD_DATE = new Date();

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

/** A partir de cuantas secciones de nivel 2 se genera un indice en el PDF. */
const TOC_MIN_SECTIONS = 6;

// ─────────────────────────────────────────────────────────────────────────────
// Markdown → HTML
//
// Renderizador acotado a proposito. No aspira a cubrir CommonMark: cubre lo que
// `docs/system-documentation/` usa, y falla de forma visible si aparece algo
// que no entiende (lo deja como texto plano escapado, nunca como HTML crudo).
// ─────────────────────────────────────────────────────────────────────────────

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Convierte el marcado de linea (codigo, enfasis, enlaces) a HTML.
 *
 * Los tramos de codigo se extraen ANTES que nada y se reponen al final: dentro
 * de `` `a * b` `` un asterisco es un asterisco, no el inicio de una cursiva.
 *
 * @param {string} text
 * @returns {string}
 */
function inline(text) {
  const codes = [];
  let out = String(text).replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000CODE${codes.length - 1}\u0000`;
  });

  out = escapeHtml(out);

  // Imagenes antes que enlaces: comparten sintaxis salvo el `!` inicial.
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, alt, src) =>
    `<img src="${src}" alt="${alt}" />`);

  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_, label, href) =>
    `<a href="${href}">${label}</a>`);

  // Enlaces automaticos <https://…>, ya escapados a &lt;…&gt;.
  out = out.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1">$1</a>');

  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1<em>$2</em>');

  return out.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
}

/** Ancla estable para el indice, derivada del texto del titulo. */
function slug(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Renderiza un documento Markdown completo.
 *
 * @param {string} markdown
 * @returns {{html: string, sections: Array<{level: number, text: string, id: string}>, diagrams: string[]}}
 */
function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const sections = [];
  const diagrams = [];

  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // ── bloque de codigo ─────────────────────────────────────────────────────
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim().toLowerCase();
      const body = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // cierre

      if (lang === 'mermaid') {
        // Se guarda el codigo y se deja una marca; el rasterizado ocurre
        // despues, porque necesita un proceso externo.
        diagrams.push(body.join('\n'));
        html.push(`\u0000DIAGRAM${diagrams.length - 1}\u0000`);
      } else {
        const cls = lang ? ` class="lang-${escapeHtml(lang)}"` : '';
        html.push(`<pre${cls}><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      }
      continue;
    }

    // ── titulo ───────────────────────────────────────────────────────────────
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      const id = slug(text);
      if (level <= 3) sections.push({ level, text, id });
      html.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
      i += 1;
      continue;
    }

    // ── regla horizontal ─────────────────────────────────────────────────────
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      html.push('<hr />');
      i += 1;
      continue;
    }

    // ── tabla ────────────────────────────────────────────────────────────────
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      html.push(renderTable(header, rows));
      continue;
    }

    // ── cita ─────────────────────────────────────────────────────────────────
    if (/^\s*>\s?/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        body.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      const inner = renderMarkdown(body.join('\n'));
      // Una cita no aporta secciones al indice, pero si puede llevar diagramas.
      for (const d of inner.diagrams) diagrams.push(d);
      html.push(`<blockquote>${reindexDiagrams(inner.html, diagrams.length - inner.diagrams.length)}</blockquote>`);
      continue;
    }

    // ── lista ────────────────────────────────────────────────────────────────
    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const { block, next } = collectList(lines, i);
      html.push(block);
      i = next;
      continue;
    }

    // ── linea en blanco ──────────────────────────────────────────────────────
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // ── parrafo ──────────────────────────────────────────────────────────────
    const paragraph = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    if (paragraph.length > 0) html.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }

  return { html: html.join('\n'), sections, diagrams };
}

/** ¿Esta linea abre un bloque distinto de un parrafo? */
function isBlockStart(line, nextLine) {
  if (/^```/.test(line)) return true;
  if (/^#{1,6}\s/.test(line)) return true;
  if (/^\s*>/.test(line)) return true;
  if (/^\s*([-*+]|\d+\.)\s+/.test(line)) return true;
  if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return true;
  if (/^\s*\|/.test(line) && nextLine && /^\s*\|[\s:|-]+\|\s*$/.test(nextLine)) return true;
  return false;
}

/** Reajusta los indices de diagrama de un fragmento anidado. */
function reindexDiagrams(html, offset) {
  return html.replace(/\u0000DIAGRAM(\d+)\u0000/g, (_, n) => `\u0000DIAGRAM${Number(n) + offset}\u0000`);
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Renderiza una tabla, marcando su anchura con una clase.
 *
 * El número de columnas es la única forma de saber si una tabla va a ir
 * apretada, y CSS no sabe contarlas. Se marca aquí y la hoja de estilos ajusta
 * el cuerpo: sin esto, una tabla de nueve columnas parte los identificadores a
 * la mitad y se vuelve incómoda de leer en papel.
 *
 * @param {string[]} header
 * @param {string[][]} rows
 * @returns {string}
 */
function renderTable(header, rows) {
  const cols = header.length;
  const cls = cols >= 8 ? ' wide-xl' : cols >= 6 ? ' wide' : '';
  const head = header.map((cell) => `<th>${inline(cell)}</th>`).join('');
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`)
    .join('\n');
  return `<div class="table-wrap"><table class="cols-${cols}${cls}"><thead><tr>${head}</tr></thead><tbody>\n${body}\n</tbody></table></div>`;
}

/**
 * Recoge una lista completa, incluidas las anidadas por indentacion y las
 * lineas de continuacion de un mismo elemento.
 *
 * @param {string[]} lines
 * @param {number} start
 * @returns {{block: string, next: number}}
 */
function collectList(lines, start) {
  const baseIndent = lines[start].match(/^\s*/)[0].length;
  const ordered = /^\s*\d+\.\s/.test(lines[start]);
  const items = [];
  let i = start;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // Una linea en blanco solo corta la lista si lo que sigue no es lista.
      const nextRealIndex = nextNonEmpty(lines, i + 1);
      if (nextRealIndex === -1) break;
      const next = lines[nextRealIndex];
      const nextIndent = next.match(/^\s*/)[0].length;
      if (!/^\s*([-*+]|\d+\.)\s+/.test(next) || nextIndent < baseIndent) break;
      i = nextRealIndex;
      continue;
    }

    const indent = line.match(/^\s*/)[0].length;
    const isItem = /^\s*([-*+]|\d+\.)\s+/.test(line);

    if (isItem && indent === baseIndent) {
      items.push([line.replace(/^\s*([-*+]|\d+\.)\s+/, '')]);
      i += 1;
      continue;
    }

    if (indent > baseIndent && items.length > 0) {
      items[items.length - 1].push(line.slice(baseIndent));
      i += 1;
      continue;
    }

    break;
  }

  const tag = ordered ? 'ol' : 'ul';
  const rendered = items
    .map((chunk) => {
      const [first, ...rest] = chunk;
      // Si el resto contiene otra lista o un bloque, se renderiza recursivamente.
      if (rest.some((l) => /^\s*([-*+]|\d+\.)\s+/.test(l) || /^```/.test(l) || /^\s*\|/.test(l))) {
        const nested = renderMarkdown([first, ...rest.map((l) => l.replace(/^\s\s/, ''))].join('\n'));
        return `<li>${nested.html.replace(/^<p>|<\/p>$/g, '')}</li>`;
      }
      return `<li>${inline([first, ...rest.map((l) => l.trim())].join(' '))}</li>`;
    })
    .join('\n');

  return { block: `<${tag}>\n${rendered}\n</${tag}>`, next: i };
}

function nextNonEmpty(lines, from) {
  for (let i = from; i < lines.length; i += 1) if (lines[i].trim()) return i;
  return -1;
}

// ─────────────────────────────────────────────────────────────────────────────
// Diagramas Mermaid
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ejecuta un comando que en Windows puede ser un shim `.cmd`.
 *
 * `mmdc` se instala como `mmdc.cmd`, y Node >= 20.12 se niega a lanzar un
 * `.cmd` con `execFile` sin shell (endurecimiento por CVE-2024-27980). Por eso
 * en Windows se pasa por el shell con los argumentos entrecomillados a mano.
 * Los argumentos son rutas que genera este mismo script, nunca entrada de
 * usuario, asi que el entrecomillado simple es suficiente aqui.
 *
 * @param {string} command
 * @param {string[]} args
 * @returns {Promise<{stdout: string, stderr: string}>}
 */
function runShell(command, args) {
  const options = { windowsHide: true, maxBuffer: 16 * 1024 * 1024 };
  if (process.platform !== 'win32') return run(command, args, options);
  const quoted = args.map((a) => (/[\s"&|<>^()]/.test(a) ? `"${a}"` : a)).join(' ');
  return run(`${command} ${quoted}`.trim(), [], { ...options, shell: true });
}

/** ¿Esta `mmdc` disponible en este equipo? */
async function mermaidAvailable() {
  try {
    await runShell(mermaidCommand(), ['--version']);
    return true;
  } catch {
    return false;
  }
}

function mermaidCommand() {
  return process.platform === 'win32' ? 'mmdc.cmd' : 'mmdc';
}

/** Ancho util de la caja de texto en A4 con estos margenes, menos el marco. */
const PAGE_WIDTH_MM = 170;
/** Alto util seguro para que un diagrama NUNCA se parta entre dos paginas. */
const PAGE_HEIGHT_MM = 205;

/**
 * Ajusta un SVG de Mermaid para que quepa entero en una pagina.
 *
 * Sin esto, un diagrama mas alto que la caja de texto se parte por la mitad y
 * el PDF sale con medio diagrama en cada pagina — exactamente lo que un PDF de
 * documentacion no puede hacer. Se calcula el tamaño en milimetros a partir de
 * la relacion de aspecto del `viewBox` y se fija en el propio SVG, sustituyendo
 * el `max-width` en pixeles que emite Mermaid.
 *
 * @param {string} svg
 * @returns {string}
 */
function fitSvgToPage(svg) {
  const viewBox = /viewBox="([\d.\s-]+)"/.exec(svg);
  if (!viewBox) return svg;

  const [, , vw, vh] = viewBox[1].trim().split(/\s+/).map(Number);
  if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0) return svg;

  const aspect = vw / vh;
  const widthMm = Math.min(PAGE_WIDTH_MM, PAGE_HEIGHT_MM * aspect);
  const heightMm = widthMm / aspect;

  return svg.replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/\s(width|height)="[^"]*"/g, '')
      .replace(/\sstyle="[^"]*"/g, '')
      .replace(
        /<svg/,
        `<svg width="${widthMm.toFixed(1)}mm" height="${heightMm.toFixed(1)}mm" ` +
          'preserveAspectRatio="xMidYMid meet"',
      ));
}

/**
 * Rasteriza un diagrama Mermaid a SVG y devuelve el marcado listo para
 * incrustar. Si `mmdc` falla, devuelve el codigo como bloque con aviso: un
 * diagrama que no se pudo dibujar se dice, no se oculta.
 *
 * @param {string} source codigo Mermaid
 * @param {string} workDir directorio temporal
 * @param {number} index
 * @param {string} command
 * @returns {Promise<string>}
 */
async function renderDiagram(source, workDir, index, command) {
  const input = join(workDir, `diagram-${index}.mmd`);
  const output = join(workDir, `diagram-${index}.svg`);
  writeFileSync(input, source, 'utf8');

  try {
    await runShell(command, ['-i', input, '-o', output, '-b', 'white', '-t', 'neutral']);
    const svg = fitSvgToPage(readFileSync(output, 'utf8').replace(/<\?xml[^>]*\?>/, ''));
    return `<figure class="diagram">${svg}</figure>`;
  } catch {
    return (
      '<figure class="diagram diagram-fallback">' +
      '<p class="diagram-note">Diagrama Mermaid no rasterizado en este build ' +
      '(<code>mmdc</code> no disponible). El codigo fuente se conserva integro:</p>' +
      `<pre class="lang-mermaid"><code>${escapeHtml(source)}</code></pre>` +
      '</figure>'
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Plantilla del documento
// ─────────────────────────────────────────────────────────────────────────────

const STYLES = `
  @page { size: A4; margin: 20mm 16mm 18mm 16mm; }

  :root {
    --ink: #14181d;
    --muted: #59636e;
    --line: #d5dbe2;
    --accent: #1f6feb;
    --code-bg: #f4f6f8;
  }

  * { box-sizing: border-box; }

  body {
    font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 9.6pt;
    line-height: 1.5;
    color: var(--ink);
    margin: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* ── Portada ────────────────────────────────────────────────────────────── */
  .cover {
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 236mm;
    border-top: 4pt solid var(--accent);
    padding-top: 14mm;
  }
  .cover-eyebrow {
    font-size: 10pt; letter-spacing: .14em; text-transform: uppercase;
    color: var(--accent); font-weight: 700; margin: 0 0 6mm;
  }
  .cover-title { font-size: 27pt; line-height: 1.15; margin: 0 0 5mm; font-weight: 700; }
  .cover-sub { font-size: 12pt; color: var(--muted); margin: 0 0 16mm; }
  .cover-meta { border-top: 1pt solid var(--line); padding-top: 5mm; font-size: 9.5pt; }
  .cover-meta dl { display: grid; grid-template-columns: 46mm 1fr; gap: 2mm 4mm; margin: 0; }
  .cover-meta dt { color: var(--muted); }
  .cover-meta dd { margin: 0; font-weight: 600; }
  .cover-note { margin-top: 12mm; font-size: 8.5pt; color: var(--muted); }

  /* ── Indice ─────────────────────────────────────────────────────────────── */
  .toc { page-break-after: always; }
  .toc h2 { border: 0; margin-top: 0; }
  .toc ol { list-style: none; padding: 0; margin: 0; counter-reset: toc; }
  .toc li { padding: 1.6mm 0; border-bottom: .5pt dotted var(--line); }
  .toc li.lvl3 { padding-left: 8mm; font-size: 9pt; color: var(--muted); }
  .toc a { color: var(--ink); text-decoration: none; }

  /* ── Titulos ────────────────────────────────────────────────────────────── */
  h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 7mm 0 3mm; page-break-after: avoid; }
  h1 { font-size: 19pt; border-bottom: 2pt solid var(--accent); padding-bottom: 2mm; margin-top: 0; }
  h2 { font-size: 14pt; border-bottom: .75pt solid var(--line); padding-bottom: 1.6mm; margin-top: 9mm; }
  h3 { font-size: 11.5pt; }
  h4 { font-size: 10.2pt; }

  p { margin: 0 0 3mm; orphans: 3; widows: 3; }

  a { color: var(--accent); text-decoration: none; }

  /* ── Listas ─────────────────────────────────────────────────────────────── */
  ul, ol { margin: 0 0 3.5mm; padding-left: 6mm; }
  li { margin-bottom: 1.2mm; }
  li > ul, li > ol { margin-top: 1.2mm; }

  /* ── Codigo ─────────────────────────────────────────────────────────────── */
  code {
    font-family: "Cascadia Mono", Consolas, "SF Mono", Menlo, monospace;
    font-size: 8.4pt;
    background: var(--code-bg);
    padding: .3mm 1.1mm;
    border-radius: 1.4mm;
    word-break: break-word;
  }
  pre {
    background: var(--code-bg);
    border: .5pt solid var(--line);
    border-left: 2.5pt solid var(--accent);
    border-radius: 1.5mm;
    padding: 3mm 3.5mm;
    margin: 0 0 4mm;
    overflow: hidden;
    page-break-inside: avoid;
  }
  pre code {
    background: none; padding: 0; font-size: 8.1pt; line-height: 1.45;
    white-space: pre-wrap; word-break: break-word;
  }

  /* ── Tablas ─────────────────────────────────────────────────────────────── */
  .table-wrap { margin: 0 0 4.5mm; }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 8.4pt;
    page-break-inside: auto;
  }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td {
    border: .5pt solid var(--line);
    padding: 1.6mm 2mm;
    text-align: left;
    vertical-align: top;
    /* break-word y no anywhere: parte solo cuando no hay otra opcion, de modo
       que un identificador no se corte a mitad si cabe entero en su linea. */
    word-wrap: break-word;
    overflow-wrap: break-word;
    hyphens: auto;
  }
  th { background: #eef2f6; font-weight: 700; }
  tbody tr:nth-child(even) { background: #fafbfc; }
  td code, th code { font-size: 7.8pt; }

  /* Tablas anchas: el cuerpo baja para que las columnas dejen de estrangularse.
     El limite lo pone la legibilidad en papel, no el ancho de la pagina. */
  table.wide { font-size: 7.7pt; }
  table.wide th, table.wide td { padding: 1.2mm 1.4mm; }
  table.wide code { font-size: 7.1pt; }

  table.wide-xl { font-size: 6.9pt; }
  table.wide-xl th, table.wide-xl td { padding: 1mm 1.1mm; }
  table.wide-xl code { font-size: 6.5pt; letter-spacing: -.1pt; }

  /* ── Citas ──────────────────────────────────────────────────────────────── */
  blockquote {
    margin: 0 0 4mm; padding: 2.5mm 4mm;
    border-left: 2.5pt solid var(--accent);
    background: #f5f8fc;
    page-break-inside: avoid;
  }
  blockquote p:last-child { margin-bottom: 0; }

  hr { border: 0; border-top: .5pt solid var(--line); margin: 6mm 0; }

  /* ── Diagramas ──────────────────────────────────────────────────────────── */
  figure.diagram {
    margin: 0 0 5mm; padding: 3mm;
    border: .5pt solid var(--line); border-radius: 1.5mm;
    background: #fff; text-align: center;
    page-break-inside: avoid;
  }
  figure.diagram svg { max-width: 100%; max-height: 205mm; }
  .diagram-note { font-size: 8.2pt; color: var(--muted); text-align: left; margin: 0 0 2mm; }
  .diagram-fallback { border-color: #d29922; background: #fffbf0; }

  img { max-width: 100%; height: auto; }
`;

/**
 * Envuelve el cuerpo en la pagina completa: portada, indice y contenido.
 *
 * @param {object} spec
 * @returns {string}
 */
function page({ title, subtitle, body, sections, sourceFile, commit }) {
  const toc = sections.filter((s) => s.level === 2 || s.level === 3);
  const showToc = toc.filter((s) => s.level === 2).length >= TOC_MIN_SECTIONS;

  const tocHtml = showToc
    ? `<section class="toc">
         <h2>Índice del documento</h2>
         <ol>
           ${toc
             .map((s) => `<li class="lvl${s.level}"><a href="#${s.id}">${inline(s.text)}</a></li>`)
             .join('\n           ')}
         </ol>
       </section>`
    : '';

  const fecha = BUILD_DATE.toLocaleDateString('es-CL', { year: 'numeric', month: 'long', day: 'numeric' });

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(title)}</title>
<style>${STYLES}</style>
</head>
<body>

<section class="cover">
  <p class="cover-eyebrow">${escapeHtml(SYSTEM_NAME)} · Documentación del sistema</p>
  <h1 class="cover-title">${inline(title)}</h1>
  <p class="cover-sub">${escapeHtml(subtitle)}</p>
  <div class="cover-meta">
    <dl>
      <dt>Sistema</dt><dd>${escapeHtml(SYSTEM_NAME)}</dd>
      <dt>Versión analizada</dt><dd>v${escapeHtml(VERSION)}</dd>
      <dt>Commit</dt><dd>${escapeHtml(commit)}</dd>
      <dt>Documento</dt><dd>${escapeHtml(sourceFile)}</dd>
      <dt>Generado</dt><dd>${escapeHtml(fecha)}</dd>
      <dt>Licencia</dt><dd>Apache-2.0</dd>
    </dl>
  </div>
  <p class="cover-note">
    Documento generado automáticamente desde
    <code>docs/system-documentation/${escapeHtml(sourceFile)}</code>
    con <code>node scripts/docs-to-pdf.mjs</code>. El Markdown es la fuente:
    este PDF no se edita a mano.
  </p>
</section>

${tocHtml}

<main>
${body}
</main>

</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────────────────────
// CDP minimo — identico en espiritu a `make-screenshots.mjs`
// ─────────────────────────────────────────────────────────────────────────────

let nextId = 1;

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

function resolveChrome() {
  const flag = process.argv.indexOf('--chrome');
  if (flag > -1 && process.argv[flag + 1]) return process.argv[flag + 1];
  const found = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!found) {
    process.stderr.write(
      '\n  No encuentro un Chromium instalado.\n' +
        '  Pasalo a mano:  node scripts/docs-to-pdf.mjs --chrome "<ruta>"\n\n',
    );
    process.exit(1);
  }
  return found;
}

/** Cabecera y pie de cada pagina del PDF. Chrome exige estilos en linea. */
function headerTemplate(title) {
  return (
    '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:7pt;color:#8b949e;' +
    'width:100%;padding:0 16mm;display:flex;justify-content:space-between;">' +
    `<span>${escapeHtml(SYSTEM_NAME)} · v${escapeHtml(VERSION)}</span>` +
    `<span>${escapeHtml(title)}</span>` +
    '</div>'
  );
}

function footerTemplate() {
  // Fecha LOCAL, no UTC: la portada usa `toLocaleDateString` y un pie en UTC
  // mostraria el dia siguiente durante toda la tarde en husos negativos.
  const iso = [
    BUILD_DATE.getFullYear(),
    String(BUILD_DATE.getMonth() + 1).padStart(2, '0'),
    String(BUILD_DATE.getDate()).padStart(2, '0'),
  ].join('-');
  return (
    '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:7pt;color:#8b949e;' +
    'width:100%;padding:0 16mm;display:flex;justify-content:space-between;">' +
    `<span>Documentación del sistema · ${iso}</span>` +
    '<span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>' +
    '</div>'
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// main
// ─────────────────────────────────────────────────────────────────────────────

const onlyFlag = process.argv.indexOf('--only');
const only = onlyFlag > -1 ? process.argv[onlyFlag + 1] ?? '' : '';
const skipMermaid = process.argv.includes('--no-mermaid');

if (!existsSync(DOCS_DIR)) {
  process.stderr.write(`\n  No existe ${DOCS_DIR}\n\n`);
  process.exit(1);
}

const files = readdirSync(DOCS_DIR)
  .filter((f) => f.endsWith('.md'))
  .filter((f) => !only || f.startsWith(only))
  .sort((a, b) => (a === 'README.md' ? -1 : b === 'README.md' ? 1 : a.localeCompare(b)));

if (files.length === 0) {
  process.stderr.write('\n  No hay documentos Markdown que convertir.\n\n');
  process.exit(1);
}

let commit = 'no identificado';
try {
  const { stdout } = await run('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT });
  commit = stdout.trim();
} catch {
  // Fuera de un repositorio git: la portada lo dice en vez de inventarlo.
}

const mmdc = mermaidCommand();
const useMermaid = !skipMermaid && (await mermaidAvailable());

if (!useMermaid && !skipMermaid) {
  process.stdout.write(
    '\n  Aviso: `mmdc` (mermaid-cli) no esta disponible.\n' +
      '  Los diagramas saldran como bloque de codigo con aviso visible.\n' +
      '  Para rasterizarlos:  npm install -g @mermaid-js/mermaid-cli\n',
  );
}

const workDir = mkdtempSync(join(tmpdir(), 'rootcause-docs-'));
const profile = join(tmpdir(), `rootcause-pdf-${process.pid}`);
mkdirSync(OUT_DIR, { recursive: true });

process.stdout.write(`\n  Generando ${files.length} PDF en docs/system-documentation/pdf/\n\n`);

// ── 1 · Markdown → HTML, con los diagramas ya resueltos ──────────────────────

const documents = [];

for (const file of files) {
  const markdown = readFileSync(join(DOCS_DIR, file), 'utf8');
  const { html, sections, diagrams } = renderMarkdown(markdown);

  const title = sections.find((s) => s.level === 1)?.text ?? basename(file, '.md');
  const subtitle = file === 'README.md'
    ? 'Portada e índice del análisis del repositorio'
    : `Documento ${file.slice(0, 2)} de la documentación del sistema`;

  let body = html;
  for (let d = 0; d < diagrams.length; d += 1) {
    const rendered = useMermaid
      ? await renderDiagram(diagrams[d], workDir, `${file}-${d}`, mmdc)
      : await renderDiagram(diagrams[d], workDir, `${file}-${d}`, '__sin_mermaid__');
    body = body.replace(`\u0000DIAGRAM${d}\u0000`, () => rendered);
  }

  // El titulo de nivel 1 ya va en la portada: se quita del cuerpo.
  body = body.replace(/<h1 id="[^"]*">[\s\S]*?<\/h1>/, '');

  const htmlPath = join(workDir, `${basename(file, '.md')}.html`);
  writeFileSync(htmlPath, page({ title, subtitle, body, sections, sourceFile: file, commit }), 'utf8');

  documents.push({
    file,
    title,
    htmlPath,
    pdfPath: join(OUT_DIR, `${basename(file, '.md')}.pdf`),
    diagrams: diagrams.length,
  });
}

// ── 2 · HTML → PDF con Chrome ────────────────────────────────────────────────

const chromePath = resolveChrome();

const chrome = spawn(chromePath, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--allow-file-access-from-files',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${DEBUG_PORT}`,
  'about:blank',
], { stdio: 'ignore' });

let session;
let written = 0;

try {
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

  for (const doc of documents) {
    const url = new URL(`file:///${doc.htmlPath.replace(/\\/g, '/')}`).href;
    await session.send('Page.navigate', { url });
    await wait(700); // maquetacion y fuentes

    const { data } = await session.send('Page.printToPDF', {
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: headerTemplate(doc.title),
      footerTemplate: footerTemplate(),
      paperWidth: 8.27,   // A4
      paperHeight: 11.69,
      marginTop: 0.79,
      marginBottom: 0.71,
      marginLeft: 0.63,
      marginRight: 0.63,
      preferCSSPageSize: false,
    });

    writeFileSync(doc.pdfPath, Buffer.from(data, 'base64'));
    written += 1;

    const kb = Math.round(Buffer.from(data, 'base64').length / 1024);
    const diag = doc.diagrams > 0 ? ` · ${doc.diagrams} diagrama(s)` : '';
    process.stdout.write(`  ✔ ${basename(doc.pdfPath).padEnd(36)} ${String(kb).padStart(5)} KB${diag}\n`);
  }
} finally {
  session?.close();
  chrome.kill();
  try {
    rmSync(profile, { recursive: true, force: true });
    rmSync(workDir, { recursive: true, force: true });
  } catch {
    // Perfil temporal bloqueado por Chrome al cerrarse: se limpia solo.
  }
}

process.stdout.write(
  `\n  ${written} PDF en docs/system-documentation/pdf/` +
    `${useMermaid ? ' (diagramas rasterizados con mmdc)' : ' (sin rasterizar diagramas)'}\n\n`,
);
