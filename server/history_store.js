// ─────────────────────────────────────────────────────────────────────────────
// Historial y configuracion local — RootCause Web Inspector
//
// Formato: JSON Lines (una captura por linea). Elegido a proposito frente a
// SQLite: sin dependencias nativas, apendable sin reescribir el archivo, y
// legible con cualquier editor si un dia hay que auditar la evidencia a mano.
//
// Cada entrada guarda el VEREDICTO y los HALLAZGOS, no el snapshot crudo
// completo: el historial sirve para ver como evoluciona el estado, no para
// acumular indefinidamente cada cookie que tuviste en 2026.
// ─────────────────────────────────────────────────────────────────────────────

import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { ensureDataDir, historyFile, configFile } from './paths.js';
import { DEFAULT_CONFIG, resolveConfig } from '../core/config.js';
import { summarizeSurfaces } from '../core/snapshot_json.js';

/**
 * Convierte una evaluacion en la entrada compacta que se persiste.
 * @param {object} evaluation salida de `evaluate()`
 */
export function toHistoryEntry(evaluation) {
  return {
    id: `${Date.parse(evaluation.snapshot.capturedAt) || Date.now()}-${evaluation.verdict}`,
    capturedAt: evaluation.snapshot.capturedAt,
    source: evaluation.snapshot.source,
    verdict: evaluation.verdict,
    score: evaluation.score,
    browser: evaluation.snapshot.browser?.name ?? 'unknown',
    findings: evaluation.findings.map((f) => ({
      id: f.id,
      severity: f.severity,
      surface: f.surface,
      subjects: f.subjects,
      evidence: f.evidence,
    })),
    surfaces: summarizeSurfaces(evaluation.snapshot),
  };
}

/**
 * Añade una entrada al historial y aplica la retencion configurada.
 * @param {object} entry
 * @param {number} [limit]
 */
export async function appendHistory(entry, limit = DEFAULT_CONFIG.historyLimit) {
  ensureDataDir();
  await appendFile(historyFile(), `${JSON.stringify(entry)}\n`, 'utf8');
  await enforceLimit(limit);
}

/**
 * Lee el historial completo, de la captura mas reciente a la mas antigua.
 *
 * Una linea corrupta (corte de energia a media escritura) se descarta en vez
 * de tumbar el panel: el resto del historial sigue siendo evidencia valida.
 *
 * @param {number} [max]
 * @returns {Promise<object[]>}
 */
export async function readHistory(max = 0) {
  if (!existsSync(historyFile())) return [];

  const raw = await readFile(historyFile(), 'utf8');
  const entries = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed));
    } catch {
      // Linea corrupta: se ignora deliberadamente.
    }
  }

  entries.reverse();
  return max > 0 ? entries.slice(0, max) : entries;
}

/** Recorta el archivo a las ultimas `limit` entradas. */
async function enforceLimit(limit) {
  if (!Number.isFinite(limit) || limit <= 0) return;
  const raw = await readFile(historyFile(), 'utf8');
  const lines = raw.split('\n').filter((l) => l.trim());
  if (lines.length <= limit) return;
  await writeFile(historyFile(), `${lines.slice(-limit).join('\n')}\n`, 'utf8');
}

/** Borra el historial completo (accion explicita del usuario). */
export async function clearHistory() {
  ensureDataDir();
  await writeFile(historyFile(), '', 'utf8');
}

/** Lee la configuracion del usuario fundida con los defaults. */
export async function readConfig() {
  if (!existsSync(configFile())) return { ...DEFAULT_CONFIG };
  try {
    return resolveConfig(JSON.parse(await readFile(configFile(), 'utf8')));
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

/** Guarda la configuracion, descartando claves y valores no validos. */
export async function writeConfig(userConfig) {
  ensureDataDir();
  const resolved = resolveConfig(userConfig);
  await writeFile(configFile(), `${JSON.stringify(resolved, null, 2)}\n`, 'utf8');
  return resolved;
}
