// ─────────────────────────────────────────────────────────────────────────────
// Rutas de datos locales — RootCause Web Inspector
//
// Toda la evidencia vive en el equipo del usuario, fuera del repositorio, para
// que un `git add .` distraido no publique jamas los dominios y las cookies de
// nadie. Por eso el directorio por defecto esta en HOME, no en el proyecto.
// ─────────────────────────────────────────────────────────────────────────────

import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

/** Raiz del repositorio (…/server/paths.js → …/). */
export const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** Carpeta con los archivos estaticos del panel. */
export const WEB_ROOT = join(REPO_ROOT, 'web');

/**
 * Directorio de datos locales.
 * Se puede mover con ROOTCAUSE_WEB_HOME (util para pruebas y para equipos
 * con perfil de usuario en red).
 */
export function dataDir() {
  const custom = process.env.ROOTCAUSE_WEB_HOME;
  return custom && custom.trim() ? resolve(custom) : join(homedir(), '.rootcause-web');
}

export function historyFile() {
  return join(dataDir(), 'history.jsonl');
}

export function configFile() {
  return join(dataDir(), 'config.json');
}

/** Crea el directorio de datos si no existe. Idempotente. */
export function ensureDataDir() {
  const dir = dataDir();
  mkdirSync(dir, { recursive: true });
  return dir;
}
