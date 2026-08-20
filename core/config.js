// ─────────────────────────────────────────────────────────────────────────────
// Configuracion del motor de reglas — RootCause Web Inspector
//
// Todo umbral que decide una severidad vive AQUI, no incrustado en la regla.
// Motivo practico: el panel deja modificarlos y el usuario tiene que poder ver
// exactamente contra que numero se le esta acusando de algo.
// ─────────────────────────────────────────────────────────────────────────────

import {
  PAGE_GUARD_THRESHOLDS,
  PAGE_GUARD_WEIGHTS,
  PAGE_GUARD_FAMILIES,
  PAGE_GUARD_LIMITS,
  PROTECTED_DOMAIN_GROUPS,
  PAGE_GUARD_TRUSTED_HOSTS,
} from './page_guard_engine.js';

export const DEFAULT_CONFIG = Object.freeze({
  // ── Cookies ───────────────────────────────────────────────────────────────
  /** Dias de vida a partir de los cuales una cookie se considera longeva. */
  cookieLongLivedDays: 400,
  /** Cookies de terceros a partir de las cuales se emite advertencia. */
  cookieThirdPartyWarning: 150,
  /** Cookies de terceros a partir de las cuales se emite critico. */
  cookieThirdPartyCritical: 500,

  // ── Descargas ─────────────────────────────────────────────────────────────
  /** Ventana de observacion de descargas, en dias. */
  downloadWindowDays: 30,
  /** Ejecutables descargados a partir de los cuales se emite critico. */
  downloadExecutableCritical: 5,

  // ── Extensiones ───────────────────────────────────────────────────────────
  /** Puntaje de riesgo (0-100) a partir del cual una extension es riesgosa. */
  extensionRiskWarning: 40,
  /** Puntaje de riesgo a partir del cual una extension es critica. */
  extensionRiskCritical: 70,

  // ── Almacenamiento ────────────────────────────────────────────────────────
  /** MB por origen a partir de los cuales el almacenamiento llama la atencion. */
  storageHeavyMb: 250,

  // ── Historial ─────────────────────────────────────────────────────────────
  /** Capturas conservadas en el historial local. */
  historyLimit: 500,

  // ── Browser Guard (paginas sospechosas) ───────────────────────────────────
  //
  // Los PESOS de cada señal viven en `core/page_guard_engine.js`, que es la
  // fuente canonica que la extension copia. Aqui viven solo los umbrales que
  // el usuario puede mover desde el panel.
  /** Puntaje 0-100 a partir del cual un evento se convierte en advertencia. */
  pageGuardWarningScore: PAGE_GUARD_THRESHOLDS.warning,
  /** Puntaje 0-100 a partir del cual un evento se convierte en critico. */
  pageGuardCriticalScore: PAGE_GUARD_THRESHOLDS.critical,
  /** Familias de evidencia independientes minimas para una advertencia. */
  pageGuardMinFamiliesWarning: PAGE_GUARD_THRESHOLDS.minFamiliesWarning,
  /** Familias de evidencia independientes minimas para un critico. */
  pageGuardMinFamiliesCritical: PAGE_GUARD_THRESHOLDS.minFamiliesCritical,
  /** Horas que se conserva un evento sospechoso antes de caducar. */
  pageGuardRetentionHours: 24,
  /** Eventos sospechosos conservados como maximo. */
  pageGuardMaxEvents: PAGE_GUARD_LIMITS.maxEvents,
});

/**
 * Traduce la configuracion del usuario a los umbrales que espera el motor de
 * Browser Guard. Una sola conversion, en un solo sitio.
 *
 * @param {object} cfg configuracion ya resuelta
 * @returns {object}
 */
export function pageGuardThresholdsFrom(cfg) {
  return {
    warning: cfg?.pageGuardWarningScore ?? PAGE_GUARD_THRESHOLDS.warning,
    critical: cfg?.pageGuardCriticalScore ?? PAGE_GUARD_THRESHOLDS.critical,
    minFamiliesWarning: cfg?.pageGuardMinFamiliesWarning ?? PAGE_GUARD_THRESHOLDS.minFamiliesWarning,
    minFamiliesCritical: cfg?.pageGuardMinFamiliesCritical ?? PAGE_GUARD_THRESHOLDS.minFamiliesCritical,
  };
}

// Re-exportadas para que el core y el panel tengan un unico punto de entrada a
// la configuracion, sin que nadie tenga que saber en que archivo vive cada
// tabla. La fuente sigue siendo `page_guard_engine.js`.
export {
  PAGE_GUARD_WEIGHTS,
  PAGE_GUARD_FAMILIES,
  PAGE_GUARD_THRESHOLDS,
  PAGE_GUARD_LIMITS,
  PROTECTED_DOMAIN_GROUPS,
  PAGE_GUARD_TRUSTED_HOSTS,
};

/**
 * Dominios de correo web conocidos.
 *
 * Detectar una sesion activa aqui NO es leer tu correo: es ver que existe una
 * cookie de sesion viva para ese dominio. El producto reporta la superficie,
 * nunca el contenido.
 */
export const MAIL_PROVIDERS = Object.freeze([
  { id: 'gmail', label: 'Gmail', domains: ['mail.google.com', 'google.com', 'accounts.google.com'] },
  { id: 'outlook', label: 'Outlook / Microsoft', domains: ['outlook.live.com', 'outlook.office.com', 'login.microsoftonline.com'] },
  { id: 'yahoo', label: 'Yahoo Mail', domains: ['mail.yahoo.com', 'login.yahoo.com'] },
  { id: 'proton', label: 'Proton Mail', domains: ['mail.proton.me', 'account.proton.me'] },
  { id: 'zoho', label: 'Zoho Mail', domains: ['mail.zoho.com', 'accounts.zoho.com'] },
  { id: 'icloud', label: 'iCloud Mail', domains: ['www.icloud.com', 'icloud.com'] },
  { id: 'gmx', label: 'GMX', domains: ['navigator-bs.gmx.com', 'gmx.com', 'gmx.net'] },
  { id: 'aol', label: 'AOL Mail', domains: ['mail.aol.com', 'login.aol.com'] },
]);

/**
 * Sufijos de dominio de rastreo publicitario y analitica conocidos.
 *
 * Lista deliberadamente corta y verificable. No pretende ser un bloqueador:
 * sirve para CONTAR cuanta superficie de rastreo persistente hay, no para
 * prometer que estan todos.
 */
export const TRACKER_DOMAINS = Object.freeze([
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'analytics.google.com',
  'adnxs.com',
  'criteo.com',
  'scorecardresearch.com',
  'quantserve.com',
  'taboola.com',
  'outbrain.com',
  'rubiconproject.com',
  'pubmatic.com',
  'casalemedia.com',
  'facebook.com',
  'connect.facebook.net',
  'ads-twitter.com',
  'bing.com',
  'hotjar.com',
  'segment.io',
  'mixpanel.com',
  'amplitude.com',
  'branch.io',
  'appsflyer.com',
  'adsrvr.org',
]);

/**
 * Permisos de extension que amplian de verdad la superficie de ataque.
 * El peso es el aporte al puntaje de riesgo (0-100, se satura en 100).
 */
export const RISKY_EXTENSION_PERMISSIONS = Object.freeze({
  '<all_urls>': 30,
  cookies: 20,
  webRequest: 15,
  webRequestBlocking: 15,
  debugger: 30,
  proxy: 25,
  nativeMessaging: 20,
  history: 15,
  downloads: 10,
  management: 15,
  clipboardRead: 10,
  privacy: 10,
  tabs: 5,
  scripting: 10,
});

/** Permisos de sitio que dan acceso a sensores o a la atencion del usuario. */
export const DANGEROUS_SITE_PERMISSIONS = Object.freeze([
  'camera',
  'microphone',
  'location',
  'notifications',
]);

/** Extensiones de archivo que ejecutan codigo al abrirse en Windows/macOS/Linux. */
export const EXECUTABLE_EXTENSIONS = Object.freeze([
  'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'ps1', 'vbs', 'js', 'jse',
  'wsf', 'hta', 'jar', 'apk', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'sh',
  'msix', 'lnk', 'reg',
]);

/**
 * Funde la configuracion del usuario con los defaults, descartando claves
 * desconocidas y valores no numericos. Nadie rompe el motor mandando basura.
 *
 * @param {object} [userConfig]
 * @returns {object}
 */
export function resolveConfig(userConfig) {
  const out = { ...DEFAULT_CONFIG };
  if (!userConfig || typeof userConfig !== 'object') return out;

  for (const key of Object.keys(DEFAULT_CONFIG)) {
    const value = userConfig[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      out[key] = value;
    }
  }
  return out;
}
