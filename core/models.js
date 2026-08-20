// ─────────────────────────────────────────────────────────────────────────────
// Modelos compartidos — RootCause Web Inspector
//
// Este archivo define la FORMA de un snapshot y de un hallazgo. Es el contrato
// entre las tres piezas del producto:
//
//   extension/  produce un Snapshot        (lee la superficie del navegador)
//   core/       lo evalua y produce Findings (motor de reglas puro)
//   server/     lo persiste y lo sirve al panel
//
// Regla de la casa: los ids de hallazgo son NEUTRALES AL IDIOMA
// (`cookie-insecure`, `download-executable`…). El texto vive en core/strings/.
// Asi un export forense es comparable entre equipos, entre idiomas y con las
// ediciones Windows y Mobile.
// ─────────────────────────────────────────────────────────────────────────────

import { normalizePageThreatEvents } from './page_guard_engine.js';

/** Version del esquema de snapshot. Sube si cambia la forma de los datos. */
export const SCHEMA_VERSION = 2;

/**
 * Primer esquema publicado (v0.1.0).
 *
 * Se conserva como constante porque el panel TIENE que poder distinguir "esta
 * superficie no se pudo leer" de "esta superficie no existia todavia cuando se
 * tomo la captura". Un snapshot antiguo no se rompe: se explica.
 */
export const SCHEMA_VERSION_INITIAL = 1;

/** Version del producto. Fuente de verdad: package.json. */
export const PRODUCT_VERSION = '0.2.0';

/** Severidades, de menor a mayor. El orden importa: el veredicto es el maximo. */
export const SEVERITY = Object.freeze({
  INFO: 'info',
  WARNING: 'warning',
  CRITICAL: 'critical',
});

const SEVERITY_ORDER = [SEVERITY.INFO, SEVERITY.WARNING, SEVERITY.CRITICAL];

/** Peso de cada severidad en el puntaje acumulado. */
const SEVERITY_WEIGHT = Object.freeze({
  [SEVERITY.INFO]: 0,
  [SEVERITY.WARNING]: 10,
  [SEVERITY.CRITICAL]: 30,
});

/** Veredicto global: el semaforo. */
export const VERDICT = Object.freeze({
  NORMAL: 'normal',
  WARNING: 'warning',
  CRITICAL: 'critical',
});

/** Emoji del semaforo por veredicto (usado por panel y export legible). */
export const VERDICT_LIGHT = Object.freeze({
  [VERDICT.NORMAL]: '🟢',
  [VERDICT.WARNING]: '🟡',
  [VERDICT.CRITICAL]: '🔴',
});

/**
 * Compara dos severidades.
 * @param {string} a
 * @param {string} b
 * @returns {number} negativo si a < b, 0 si iguales, positivo si a > b
 */
export function compareSeverity(a, b) {
  return SEVERITY_ORDER.indexOf(a) - SEVERITY_ORDER.indexOf(b);
}

/**
 * Crea un hallazgo con la forma canonica.
 *
 * @param {object} spec
 * @param {string} spec.id            id neutral al idioma (`cookie-insecure`)
 * @param {string} spec.severity      SEVERITY.*
 * @param {object} [spec.evidence]    datos concretos que sostienen el hallazgo
 * @param {string[]} [spec.subjects]  dominios / nombres implicados
 * @param {string} [spec.surface]     superficie de origen (`cookies`, `mail`…)
 * @returns {Finding}
 */
export function makeFinding({ id, severity, evidence = {}, subjects = [], surface = 'browser' }) {
  return { id, severity, surface, subjects, evidence };
}

/**
 * Calcula veredicto y puntaje a partir de los hallazgos.
 *
 * El veredicto es el MAXIMO de severidad (un solo critico manda), y el puntaje
 * es acumulativo: sirve para comparar dos capturas del mismo equipo entre si,
 * no para comparar equipos distintos.
 *
 * @param {Finding[]} findings
 * @returns {{verdict: string, score: number}}
 */
export function summarize(findings) {
  let verdict = VERDICT.NORMAL;
  let score = 0;

  for (const f of findings) {
    score += SEVERITY_WEIGHT[f.severity] ?? 0;
    if (f.severity === SEVERITY.CRITICAL) verdict = VERDICT.CRITICAL;
    else if (f.severity === SEVERITY.WARNING && verdict !== VERDICT.CRITICAL) {
      verdict = VERDICT.WARNING;
    }
  }

  return { verdict, score };
}

/**
 * Snapshot vacio con todas las superficies declaradas.
 *
 * Cada superficie lleva su propio flag `available`: si el navegador no permite
 * observarla, se dice — no se inventa un cero. Esa distincion entre "no hay
 * nada" y "no puedo mirar" es la que sostiene la honestidad del producto.
 *
 * @returns {Snapshot}
 */
export function emptySnapshot() {
  return {
    schema: SCHEMA_VERSION,
    version: PRODUCT_VERSION,
    capturedAt: new Date().toISOString(),
    source: 'unknown',
    browser: {
      name: 'unknown',
      version: '',
      platform: '',
      language: '',
      cookiesEnabled: null,
      doNotTrack: null,
      thirdPartyCookies: 'unknown',
    },
    cookies: { available: false, reason: 'not-collected', items: [] },
    mailSessions: { available: false, reason: 'not-collected', items: [] },
    extensions: { available: false, reason: 'not-collected', items: [] },
    downloads: { available: false, reason: 'not-collected', items: [] },
    sitePermissions: { available: false, reason: 'not-collected', items: [] },
    storage: { available: false, reason: 'not-collected', items: [] },
    pageThreats: { available: false, reason: 'not-collected', items: [] },
  };
}

/** Superficies que un snapshot puede traer, en orden de presentacion. */
export const SURFACES = Object.freeze([
  'cookies',
  'mailSessions',
  'extensions',
  'downloads',
  'sitePermissions',
  'storage',
  'pageThreats',
]);

/**
 * Superficies que ya existian en el esquema 1.
 *
 * Sirve para no acusar a una captura antigua de "no haber leido" algo que
 * todavia no existia. La honestidad tambien va hacia atras.
 */
export const SURFACES_SCHEMA_1 = Object.freeze([
  'cookies',
  'mailSessions',
  'extensions',
  'downloads',
  'sitePermissions',
  'storage',
]);

/** Superficies que llevan normalizacion propia y estricta. */
const STRICT_SURFACES = Object.freeze({
  pageThreats: normalizePageThreatEvents,
});

/**
 * Normaliza un snapshot recibido de fuera (la extension, un archivo importado)
 * para que el motor de reglas nunca vea `undefined`.
 *
 * No confia en el emisor: toda superficie ausente se marca como NO disponible
 * en vez de como vacia. Un snapshot manipulado no puede "apagar" hallazgos
 * fingiendo que una superficie estaba limpia.
 *
 * @param {object} raw
 * @returns {Snapshot}
 */
export function normalizeSnapshot(raw) {
  const base = emptySnapshot();
  if (!raw || typeof raw !== 'object') return base;

  const out = {
    ...base,
    schema: Number.isInteger(raw.schema) ? raw.schema : base.schema,
    version: typeof raw.version === 'string' ? raw.version : base.version,
    capturedAt: typeof raw.capturedAt === 'string' ? raw.capturedAt : base.capturedAt,
    source: typeof raw.source === 'string' ? raw.source : base.source,
    browser: { ...base.browser, ...(raw.browser ?? {}) },
  };

  for (const surface of SURFACES) {
    const incoming = raw[surface];

    if (!incoming || !Array.isArray(incoming.items)) {
      // Una captura del esquema 1 no omitio `pageThreats`: es que esa
      // superficie no existia. Se dice con ese motivo exacto en vez de dejar
      // un 'not-collected' que sugeriria un fallo del colector.
      if (surface === 'pageThreats' && out.schema < SCHEMA_VERSION) {
        out[surface] = {
          available: false,
          reason: `no-disponible-en-esquema-${out.schema}`,
          items: [],
        };
      }
      continue;
    }

    const strict = STRICT_SURFACES[surface];
    out[surface] = {
      available: incoming.available === true,
      reason: typeof incoming.reason === 'string' ? incoming.reason.slice(0, 200) : '',
      items: strict ? strict(incoming.items) : incoming.items,
    };
  }

  return out;
}

/**
 * @typedef {object} Finding
 * @property {string} id
 * @property {string} severity
 * @property {string} surface
 * @property {string[]} subjects
 * @property {object} evidence
 */

/**
 * @typedef {object} Snapshot
 * @property {number} schema
 * @property {string} version
 * @property {string} capturedAt
 * @property {string} source
 * @property {object} browser
 */
