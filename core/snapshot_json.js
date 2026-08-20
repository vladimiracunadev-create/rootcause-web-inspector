// ─────────────────────────────────────────────────────────────────────────────
// Export forense — RootCause Web Inspector
//
// Un export tiene que servir dentro de un año, en otro equipo y en otro idioma.
// Por eso: ids de hallazgo neutrales, JSON canonico (claves ordenadas) y una
// huella SHA-256 del propio contenido. Si alguien edita el archivo, la huella
// deja de cuadrar.
//
// Usa Web Crypto (`crypto.subtle`), disponible tanto en Node >= 20 como en el
// navegador: el mismo codigo produce la misma huella en los dos lados.
// ─────────────────────────────────────────────────────────────────────────────

import { VERDICT_LIGHT, SURFACES } from './models.js';

/**
 * Serializa un valor con las claves de todo objeto ordenadas alfabeticamente.
 *
 * Sin esto, dos exports con el mismo contenido pero distinto orden de claves
 * darian huellas distintas — y la huella dejaria de significar nada.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalJson(value) {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortDeep(value[key]);
    return out;
  }
  return value;
}

/**
 * Huella SHA-256 en hexadecimal de un texto.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Construye el documento forense a partir de una evaluacion.
 *
 * @param {object} evaluation  salida de `evaluate()`
 * @param {object} [meta]      metadatos del entorno que genera el export
 * @returns {Promise<object>}  documento con `fingerprint` incluido
 */
export async function buildForensicExport(evaluation, meta = {}) {
  const body = {
    product: 'rootcause-web-inspector',
    productVersion: evaluation.snapshot.version,
    schema: evaluation.snapshot.schema,
    generatedAt: meta.generatedAt ?? new Date().toISOString(),
    capturedAt: evaluation.snapshot.capturedAt,
    source: evaluation.snapshot.source,
    verdict: evaluation.verdict,
    light: VERDICT_LIGHT[evaluation.verdict],
    score: evaluation.score,
    thresholds: evaluation.config,
    browser: evaluation.snapshot.browser,
    findings: evaluation.findings.map((f) => ({
      id: f.id,
      severity: f.severity,
      surface: f.surface,
      subjects: f.subjects,
      evidence: f.evidence,
    })),
    surfaces: summarizeSurfaces(evaluation.snapshot),
  };

  const fingerprint = await sha256Hex(canonicalJson(body));
  return { ...body, fingerprint, fingerprintAlgorithm: 'sha256-canonical-json' };
}

/**
 * Recuento por superficie: cuantos elementos trajo y si estaba disponible.
 * Va en el export porque un cero solo se interpreta sabiendo si se pudo mirar.
 */
export function summarizeSurfaces(snapshot) {
  const out = {};
  // Se recorre SURFACES, no una lista copiada: añadir una superficie al
  // modelo la mete en el export forense sin que nadie tenga que acordarse.
  for (const key of SURFACES) {
    const surface = snapshot[key];
    out[key] = {
      available: surface?.available === true,
      count: Array.isArray(surface?.items) ? surface.items.length : 0,
      reason: surface?.reason ?? '',
    };
  }
  return out;
}

/**
 * Verifica la huella de un export previamente generado.
 * @param {object} document
 * @returns {Promise<boolean>}
 */
export async function verifyForensicExport(document) {
  if (!document || typeof document !== 'object' || typeof document.fingerprint !== 'string') return false;
  const { fingerprint, fingerprintAlgorithm, ...body } = document;
  const recomputed = await sha256Hex(canonicalJson(body));
  return recomputed === fingerprint;
}
