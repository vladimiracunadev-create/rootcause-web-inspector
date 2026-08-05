#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// Genera los iconos PNG de la extension — RootCause Web Inspector
//
//   node scripts/make-icons.mjs
//
// Los PNG se versionan (Chrome no acepta SVG en `manifest.icons`), pero se
// generan desde codigo: el icono es reproducible y no hay un binario opaco en
// el repositorio que nadie sepa de donde salio.
//
// Codificador PNG completo con la biblioteca estandar de Node (`node:zlib`).
// Coherente con la regla de la casa: cero dependencias, ni siquiera para esto.
// ─────────────────────────────────────────────────────────────────────────────

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = join(fileURLToPath(new URL('..', import.meta.url)), 'extension', 'icons');
const SIZES = [16, 48, 128];

// Paleta de la casa (la misma de la landing y del panel).
const BG = [13, 17, 23, 255];       // #0d1117
const RING_OUT = [31, 111, 235, 255]; // #1f6feb
const RING_IN = [56, 139, 253, 255];  // #388bfd
const CORE = [63, 185, 80, 255];      // #3fb950

// ── codificador PNG ──────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/**
 * Codifica RGBA crudo a PNG.
 * @param {number} size lado en pixeles
 * @param {Uint8Array} rgba size*size*4 bytes
 */
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // profundidad de bits
  ihdr[9] = 6;   // color type: RGBA
  ihdr[10] = 0;  // compresion deflate
  ihdr[11] = 0;  // filtro adaptativo
  ihdr[12] = 0;  // sin entrelazado

  // Cada scanline lleva delante su byte de filtro (0 = ninguno).
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── dibujo ───────────────────────────────────────────────────────────────────

/**
 * Dibuja la diana de RootCause con antialias por supermuestreo 4x4.
 * Sin canvas ni librerias graficas: son cuatro circulos concentricos.
 */
function drawIcon(size) {
  const rgba = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  const SS = 4; // muestras por eje

  const rings = [
    { from: 0.00, to: 0.30, color: CORE },
    { from: 0.34, to: 0.46, color: RING_IN },
    { from: 0.58, to: 0.72, color: RING_OUT },
  ];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let acc = [0, 0, 0, 0];

      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const px = x + (sx + 0.5) / SS - 0.5;
          const py = y + (sy + 0.5) / SS - 0.5;
          const dist = Math.hypot(px - c, py - c) / (size / 2);

          let color = BG;
          if (dist > 0.95) color = [0, 0, 0, 0]; // esquinas transparentes
          else {
            for (const ring of rings) {
              if (dist >= ring.from && dist <= ring.to) { color = ring.color; break; }
            }
          }
          acc = acc.map((v, i) => v + color[i]);
        }
      }

      const idx = (y * size + x) * 4;
      const samples = SS * SS;
      for (let i = 0; i < 4; i += 1) rgba[idx + i] = Math.round(acc[i] / samples);
    }
  }

  return rgba;
}

// ── main ─────────────────────────────────────────────────────────────────────

mkdirSync(OUT_DIR, { recursive: true });

for (const size of SIZES) {
  const png = encodePng(size, drawIcon(size));
  const file = join(OUT_DIR, `icon-${size}.png`);
  writeFileSync(file, png);
  process.stdout.write(`  ✔ ${file} (${png.length} bytes)\n`);
}

process.stdout.write(`\n  ${SIZES.length} iconos generados.\n`);
