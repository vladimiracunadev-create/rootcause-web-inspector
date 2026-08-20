// ─────────────────────────────────────────────────────────────────────────────
// ARCHIVO GENERADO — NO EDITAR A MANO
//
// Copia exacta de `core/page_guard_engine.js`, producida por
// `scripts/sync-page-guard.mjs`. Existe porque una extension MV3 no puede
// importar modulos fuera de su propia raiz.
//
// Cualquier cambio se hace en la FUENTE y se regenera:
//
//     node scripts/sync-page-guard.mjs
//
// CI regenera y corre `git diff --exit-code`: una copia editada a mano tumba
// el build antes de que el panel y la extension puedan contradecirse.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// RootCause Browser Guard — motor puro
//
// FUENTE CANONICA. `extension/page_guard_engine.js` es una COPIA GENERADA por
// `scripts/sync-page-guard.mjs`; CI regenera y corre `git diff --exit-code`, asi
// que las dos no pueden divergir. Nunca edites la copia.
//
// Este archivo NO importa nada, a proposito: una extension cargada desde
// `extension/` no puede importar fuera de su raiz, y un motor duplicado a mano
// es un motor que un dia deja de coincidir consigo mismo.
//
// Reglas de la casa que este archivo respeta:
//
//   · Sin APIs del navegador, sin red, sin disco, sin reloj propio salvo el
//     que se le pasa. Entra un descriptor normalizado, sale un veredicto.
//   · Determinista: el mismo descriptor da siempre el mismo puntaje.
//   · Nunca ve texto libre, HTML, valores de formulario ni capturas. Solo
//     booleanos, recuentos acotados, geometria resumida y nombres de host.
//
// Que detecta y que NO: docs/DETECCION_AMENAZAS.md y docs/LIMITACIONES.md.
// ─────────────────────────────────────────────────────────────────────────────

/** Version del detector. Sube cuando cambian señales, pesos o umbrales. */
export const PAGE_GUARD_DETECTOR_VERSION = 1;

/** Tipos de evento que este motor sabe emitir. Ids neutrales al idioma. */
export const PAGE_GUARD_KINDS = Object.freeze({
  BROWSER_IN_BROWSER: 'browser-in-browser-suspected',
  LOOKALIKE_DOMAIN: 'phishing-lookalike-domain',
});

/** Recomendacion emitida (id neutral; el texto vive en core/strings/). */
export const PAGE_GUARD_RECOMMENDATION = 'do-not-enter-credentials';

// ─────────────────────────────────────────────────────────────────────────────
// Señales, pesos y familias
//
// TODOS los pesos viven aqui, en una sola tabla auditable. Ningun archivo del
// producto puede sumar puntos por su cuenta: si una señal no esta en esta
// tabla, vale cero.
// ─────────────────────────────────────────────────────────────────────────────

export const PAGE_GUARD_WEIGHTS = Object.freeze({
  /** Zona superior del overlay dibujada como una barra de direcciones. */
  'fake-address-bar': 20,
  /** El host que la ventana dice mostrar no es el host real de la pestaña. */
  'claimed-host-mismatch': 45,
  /** Contraseña, OTP o datos de pago DENTRO del mismo overlay. */
  'sensitive-field-in-overlay': 25,
  /** Botones que imitan cerrar / minimizar / maximizar. */
  'window-chrome-controls': 10,
  /** Overlay centrado, de tamaño de popup y con z-index alto. */
  'centered-high-zindex-overlay': 10,
  /** No se observo una ventana real del navegador correlacionada. */
  'no-native-popup-observed': 5,
  /** El host REAL lleva Punycode u homografos de un dominio protegido. */
  'punycode-lookalike': 50,
  /** El host REAL es tipograficamente parecido a un dominio protegido. */
  'typosquat-lookalike': 35,
});

/**
 * Familia de evidencia de cada señal.
 *
 * Existe para una sola cosa: impedir que un monton de señales del MISMO tipo
 * de observacion se acumulen hasta parecer una conclusion solida. Un overlay
 * centrado, con controles y con barra falsa es UNA observacion (la pagina
 * dibuja una ventana), no tres pruebas independientes.
 *
 * `window-correlation` es deliberadamente una familia que NO cuenta: una
 * pagina puede abrir una ventana real para evadir la correlacion, asi que su
 * ausencia jamas puede sostener un hallazgo por si sola.
 */
export const PAGE_GUARD_FAMILIES = Object.freeze({
  'fake-address-bar': 'chrome-mimicry',
  'window-chrome-controls': 'chrome-mimicry',
  'centered-high-zindex-overlay': 'chrome-mimicry',
  'claimed-host-mismatch': 'identity-mismatch',
  'sensitive-field-in-overlay': 'credential-capture',
  'punycode-lookalike': 'deceptive-hostname',
  'typosquat-lookalike': 'deceptive-hostname',
  'no-native-popup-observed': 'window-correlation',
});

/** Familias que NO cuentan para el recuento de evidencia independiente. */
const WEAK_FAMILIES = Object.freeze(['window-correlation']);

/** Señales conocidas, en orden estable. Cualquier otra cosa se descarta. */
export const PAGE_GUARD_SIGNALS = Object.freeze(Object.keys(PAGE_GUARD_WEIGHTS).sort());

/**
 * Umbrales por defecto. Configurables desde `core/config.js` y desde el panel;
 * el motor nunca los incrusta, los recibe.
 */
export const PAGE_GUARD_THRESHOLDS = Object.freeze({
  /** 0-49 → sin advertencia. */
  warning: 50,
  /** 80-100 → critico, si ademas hay evidencia independiente suficiente. */
  critical: 80,
  /** Familias independientes minimas para emitir `warning`. */
  minFamiliesWarning: 2,
  /** Familias independientes minimas para emitir `critical`. */
  minFamiliesCritical: 3,
});

/** Niveles que puede devolver el motor. */
export const PAGE_GUARD_LEVEL = Object.freeze({
  NONE: 'none',
  WARNING: 'warning',
  CRITICAL: 'critical',
});

// ─────────────────────────────────────────────────────────────────────────────
// Dominios protegidos
//
// Lista corta, local y revisable de proveedores de identidad de alto valor.
// Se guardan HOSTNAMES, no URLs. No pretende ser exhaustiva: sirve para
// comparar contra los destinos que un atacante quiere suplantar.
//
// `hosts`  → comparacion exacta y por subdominio (es el dominio de verdad).
// `brands` → etiquetas seguras para comparacion difusa. Solo entran marcas
//            que NO son palabras comunes: `meta` esta fuera a proposito
//            (`meta.stackexchange.com` seria un falso positivo eterno).
// ─────────────────────────────────────────────────────────────────────────────

export const PROTECTED_DOMAIN_GROUPS = Object.freeze([
  Object.freeze({
    id: 'google',
    label: 'Google',
    hosts: Object.freeze(['google.com', 'accounts.google.com', 'mail.google.com', 'gmail.com', 'youtube.com']),
    brands: Object.freeze(['google', 'youtube']),
  }),
  Object.freeze({
    id: 'microsoft',
    label: 'Microsoft',
    hosts: Object.freeze(['microsoft.com', 'login.microsoftonline.com', 'microsoftonline.com', 'outlook.com', 'outlook.live.com', 'outlook.office.com', 'live.com', 'office.com']),
    brands: Object.freeze(['microsoft', 'outlook']),
  }),
  Object.freeze({
    id: 'apple',
    label: 'Apple',
    hosts: Object.freeze(['apple.com', 'appleid.apple.com', 'icloud.com']),
    brands: Object.freeze(['apple', 'icloud']),
  }),
  Object.freeze({
    id: 'github',
    label: 'GitHub',
    hosts: Object.freeze(['github.com', 'gist.github.com']),
    brands: Object.freeze(['github']),
  }),
  Object.freeze({
    id: 'meta',
    label: 'Meta / Facebook',
    hosts: Object.freeze(['facebook.com', 'meta.com', 'instagram.com', 'whatsapp.com']),
    brands: Object.freeze(['facebook', 'instagram', 'whatsapp']),
  }),
  Object.freeze({
    id: 'amazon',
    label: 'Amazon',
    hosts: Object.freeze(['amazon.com', 'aws.amazon.com']),
    brands: Object.freeze(['amazon']),
  }),
  Object.freeze({
    id: 'paypal',
    label: 'PayPal',
    hosts: Object.freeze(['paypal.com', 'paypal.me']),
    brands: Object.freeze(['paypal']),
  }),
]);

/**
 * Excepciones locales: hosts legitimos que la comparacion difusa marcaria.
 *
 * `github.io` es el caso de manual: cualquier `mi-proyecto.github.io` lleva la
 * etiqueta `github` y seria un falso positivo permanente.
 */
export const PAGE_GUARD_TRUSTED_HOSTS = Object.freeze([
  'github.io',
  'githubusercontent.com',
  'githubassets.com',
  'googleusercontent.com',
  'googleapis.com',
  'gstatic.com',
  'ggpht.com',
  'youtu.be',
  'fbcdn.net',
  'cdninstagram.com',
  'amazonaws.com',
  'media-amazon.com',
  'paypalobjects.com',
  'icloud-content.com',
  'cdn-apple.com',
  'sharepoint.com',
  'azureedge.net',
  'windows.net',
]);

// ─────────────────────────────────────────────────────────────────────────────
// Frontera de privacidad del descriptor
//
// Estas son las UNICAS claves que un content script puede mandar al service
// worker. `scripts/check-page-guard-privacy.mjs` comprueba que la lista no
// contenga nada con forma de texto libre y que el content script filtre por
// ella antes de enviar.
// ─────────────────────────────────────────────────────────────────────────────

export const PAGE_GUARD_DESCRIPTOR_KEYS = Object.freeze([
  'candidateId',
  'claimedHosts',
  'counts',
  'detector',
  'features',
  'geometry',
  'observedAt',
]);

/** Rasgos booleanos aceptados. Cualquier otro se descarta en la normalizacion. */
export const PAGE_GUARD_FEATURE_KEYS = Object.freeze([
  'appearedAfterAuthAction',
  'canvasOrImageHeader',
  'centered',
  'fixedOrAbsolute',
  'highZIndex',
  'hostTextInHeader',
  'otpField',
  'passwordField',
  'paymentField',
  'popupLikeSize',
  'titleBarLike',
  'windowControls',
]);

/** Recuentos aceptados, siempre enteros acotados. */
export const PAGE_GUARD_COUNT_KEYS = Object.freeze(['candidateNodes', 'sensitiveFields']);

/** Geometria aceptada, siempre entera y acotada. */
export const PAGE_GUARD_GEOMETRY_KEYS = Object.freeze([
  'height',
  'left',
  'top',
  'viewportHeight',
  'viewportWidth',
  'width',
  'zIndex',
]);

/** Limites duros del esquema. Nadie manda un arreglo de diez mil hosts. */
export const PAGE_GUARD_LIMITS = Object.freeze({
  maxClaimedHosts: 5,
  maxHostLength: 253,
  maxSignals: PAGE_GUARD_SIGNALS.length,
  maxIdLength: 64,
  maxCount: 999,
  maxPixels: 100_000,
  maxZIndex: 2_147_483_647,
  maxEvents: 100,
  /** Caracteres de `textContent` que el detector puede mirar por candidato. */
  maxHeaderTextChars: 240,
});

// ─────────────────────────────────────────────────────────────────────────────
// Normalizacion de hostnames
// ─────────────────────────────────────────────────────────────────────────────

const HOSTNAME_RE = /^[a-z0-9¡-￿]([a-z0-9¡-￿-]*[a-z0-9¡-￿])?(\.[a-z0-9¡-￿]([a-z0-9¡-￿-]*[a-z0-9¡-￿])?)+$/i;

/**
 * Normaliza un hostname: minusculas, sin punto final, sin puerto, sin
 * credenciales y convertido a su forma ASCII (IDN → Punycode) por el propio
 * `URL` del entorno. Devuelve '' si no es un hostname plausible.
 *
 * Se usa `URL` a proposito: implementar IDNA a mano seria otra superficie de
 * error, y tanto Node >= 20 como el navegador ya traen la conversion correcta.
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeHostname(raw) {
  let value = String(raw ?? '').trim().toLowerCase();
  if (!value) return '';

  // Un usuario puede pegar una URL entera; nos quedamos con el host.
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  value = value.split('/')[0].split('?')[0].split('#')[0];
  value = value.split('@').pop() ?? '';
  value = value.replace(/:\d+$/, '');
  value = value.replace(/\.+$/, '');

  if (!value || value.length > PAGE_GUARD_LIMITS.maxHostLength) return '';
  if (!HOSTNAME_RE.test(value)) return '';

  try {
    const host = new URL(`https://${value}`).hostname;
    return host && host.length <= PAGE_GUARD_LIMITS.maxHostLength ? host.replace(/\.+$/, '') : '';
  } catch {
    return '';
  }
}

/** ¿`host` es igual a `suffix` o un subdominio suyo? */
export function hostMatches(host, suffix) {
  const h = String(host ?? '').toLowerCase();
  const s = String(suffix ?? '').toLowerCase();
  if (!h || !s) return false;
  return h === s || h.endsWith(`.${s}`);
}

/** Etiquetas del host (`accounts.google.com` → ['accounts','google','com']). */
function labelsOf(host) {
  return String(host ?? '').split('.').filter(Boolean);
}

/**
 * Etiquetas partidas tambien por guion.
 *
 * `secure-paypal.net` no tiene ninguna etiqueta igual a `paypal`, y sin embargo
 * es exactamente el patron que se quiere ver. El guion es el separador barato
 * con el que se pega una marca ajena a un dominio propio.
 */
function wordsOf(host) {
  return labelsOf(host).flatMap((label) => label.split('-')).filter(Boolean);
}

// ── Punycode: solo decodificacion (RFC 3492) ─────────────────────────────────
//
// Sin dependencias, como todo el repositorio. Se decodifica para poder MIRAR
// lo que el usuario ve: `xn--ggle-55da.com` no se parece a `google.com` en
// ASCII, pero `gοοgle.com` si se parece a simple vista. Comparar en ASCII seria
// no comparar nada.

const PUNY_BASE = 36;
const PUNY_TMIN = 1;
const PUNY_TMAX = 26;
const PUNY_SKEW = 38;
const PUNY_DAMP = 700;
const PUNY_INITIAL_BIAS = 72;
const PUNY_INITIAL_N = 128;

function punyAdapt(delta, numPoints, firstTime) {
  let d = firstTime ? Math.floor(delta / PUNY_DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((PUNY_BASE - PUNY_TMIN) * PUNY_TMAX) >> 1) {
    d = Math.floor(d / (PUNY_BASE - PUNY_TMIN));
    k += PUNY_BASE;
  }
  return k + Math.floor(((PUNY_BASE - PUNY_TMIN + 1) * d) / (d + PUNY_SKEW));
}

function punyDigit(codePoint) {
  if (codePoint >= 0x30 && codePoint <= 0x39) return codePoint - 0x30 + 26;
  if (codePoint >= 0x61 && codePoint <= 0x7a) return codePoint - 0x61;
  if (codePoint >= 0x41 && codePoint <= 0x5a) return codePoint - 0x41;
  return PUNY_BASE;
}

/**
 * Decodifica una etiqueta `xn--…` a su texto Unicode. Devuelve null si la
 * etiqueta no es Punycode valido — no se adivina.
 *
 * @param {string} label
 * @returns {string|null}
 */
export function punycodeDecodeLabel(label) {
  const raw = String(label ?? '');
  if (!/^xn--/i.test(raw)) return null;

  const encoded = raw.slice(4);
  if (!encoded) return null;

  const output = [];
  const delimiter = encoded.lastIndexOf('-');

  if (delimiter > -1) {
    for (let j = 0; j < delimiter; j += 1) {
      const code = encoded.charCodeAt(j);
      if (code > 0x7f) return null;
      output.push(code);
    }
  }

  let n = PUNY_INITIAL_N;
  let i = 0;
  let bias = PUNY_INITIAL_BIAS;

  for (let index = delimiter > -1 ? delimiter + 1 : 0; index < encoded.length;) {
    const oldi = i;
    for (let w = 1, k = PUNY_BASE; ; k += PUNY_BASE) {
      if (index >= encoded.length) return null;
      const digit = punyDigit(encoded.charCodeAt(index));
      index += 1;
      if (digit >= PUNY_BASE) return null;
      i += digit * w;
      const t = k <= bias ? PUNY_TMIN : k >= bias + PUNY_TMAX ? PUNY_TMAX : k - bias;
      if (digit < t) break;
      w *= PUNY_BASE - t;
      if (w > Number.MAX_SAFE_INTEGER) return null;
    }
    bias = punyAdapt(i - oldi, output.length + 1, oldi === 0);
    n += Math.floor(i / (output.length + 1));
    if (n > 0x10ffff) return null;
    i %= output.length + 1;
    output.splice(i, 0, n);
    i += 1;
  }

  try {
    return String.fromCodePoint(...output);
  } catch {
    return null;
  }
}

/** ¿Alguna etiqueta del host viene codificada en Punycode? */
export function hasPunycodeLabel(host) {
  return labelsOf(host).some((label) => /^xn--/i.test(label));
}

/** Host en su forma legible: cada etiqueta `xn--…` decodificada. */
export function toUnicodeHost(host) {
  return labelsOf(host)
    .map((label) => punycodeDecodeLabel(label) ?? label)
    .join('.');
}

// ── confusables y plegado ────────────────────────────────────────────────────

/**
 * Homografos habituales: cirilico y griego que se dibujan como latinos.
 *
 * Lista corta y auditable, no la tabla completa de Unicode. Cubre lo que se ve
 * de verdad en campañas reales; lo que falte se dice en LIMITACIONES.md.
 */
const CONFUSABLES = Object.freeze({
  // Cirilico
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c',
  'у': 'y', 'х': 'x', 'і': 'i', 'ѕ': 's', 'ј': 'j',
  'һ': 'h', 'ԁ': 'd', 'ԛ': 'q', 'ɡ': 'g', 'ӏ': 'l',
  'м': 'm', 'т': 't', 'н': 'h', 'в': 'b', 'к': 'k',
  // Griego
  'ο': 'o', 'α': 'a', 'ε': 'e', 'ρ': 'p', 'υ': 'u',
  'ν': 'v', 'τ': 't', 'κ': 'k', 'ι': 'i', 'γ': 'y',
  'χ': 'x', 'μ': 'u', 'η': 'n', 'σ': 'o',
  // Latino extendido y matematicos
  'ı': 'i', 'ɑ': 'a', 'ǝ': 'e', 'ł': 'l', 'ø': 'o',
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a',
  'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i',
  'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
  'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u',
});

/** Digitos y digrafos que se usan para imitar letras (`paypa1`, `rn` → `m`). */
const ASCII_LOOKALIKES = Object.freeze([
  ['rn', 'm'],
  ['vv', 'w'],
  ['0', 'o'],
  ['1', 'l'],
  ['3', 'e'],
  ['4', 'a'],
  ['5', 's'],
  ['7', 't'],
  ['9', 'g'],
]);

/**
 * Reduce un texto a su "esqueleto": lo que el ojo humano ve. Es la unica forma
 * honesta de comparar `gοοgle` con `google` — y de comparar `paypa1` tambien.
 *
 * @param {string} text
 * @returns {string}
 */
export function foldConfusables(text) {
  let out = '';
  for (const ch of String(text ?? '').toLowerCase()) {
    out += CONFUSABLES[ch] ?? ch;
  }
  for (const [from, to] of ASCII_LOOKALIKES) out = out.split(from).join(to);
  return out;
}

/** Alfabetos presentes en un texto. Solo los que producen homografos. */
function scriptsOf(text) {
  const found = new Set();
  for (const ch of String(text ?? '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x61 && cp <= 0x7a) found.add('latin');
    else if (cp >= 0x0400 && cp <= 0x04ff) found.add('cyrillic');
    else if (cp >= 0x0370 && cp <= 0x03ff) found.add('greek');
    else if (cp >= 0x0590 && cp <= 0x05ff) found.add('hebrew');
    else if (cp >= 0x0600 && cp <= 0x06ff) found.add('arabic');
  }
  return found;
}

/**
 * Mezcla de alfabetos DENTRO de una misma etiqueta.
 *
 * Se comprueba etiqueta a etiqueta a proposito: un dominio ruso legitimo
 * `сайт.рф` es cirilico entero y no mezcla nada. Lo sospechoso es `gοοgle`.
 *
 * @param {string} unicodeHost
 * @returns {boolean}
 */
export function hasMixedScripts(unicodeHost) {
  return labelsOf(unicodeHost).some((label) => scriptsOf(label).size > 1);
}

/** Distancia de Levenshtein acotada. Devuelve `limit + 1` si se pasa. */
export function editDistance(a, b, limit = 3) {
  const s = String(a ?? '');
  const t = String(b ?? '');
  if (s === t) return 0;
  if (Math.abs(s.length - t.length) > limit) return limit + 1;

  let prev = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      const value = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      row[j] = value;
      if (value < best) best = value;
    }
    if (best > limit) return limit + 1;
    prev = row;
  }
  return prev[t.length];
}

// ─────────────────────────────────────────────────────────────────────────────
// Analisis de dominio
// ─────────────────────────────────────────────────────────────────────────────

/** Grupo protegido al que pertenece un host de verdad, o null. */
export function protectedGroupFor(host) {
  const h = normalizeHostname(host);
  if (!h) return null;
  return PROTECTED_DOMAIN_GROUPS.find((g) => g.hosts.some((p) => hostMatches(h, p))) ?? null;
}

/** ¿El host esta en la lista local de excepciones (o en la del usuario)? */
export function isTrustedHost(host, extraTrusted = []) {
  const h = normalizeHostname(host);
  if (!h) return false;
  const list = [...PAGE_GUARD_TRUSTED_HOSTS, ...(Array.isArray(extraTrusted) ? extraTrusted : [])];
  return list.some((t) => hostMatches(h, normalizeHostname(t) || String(t).toLowerCase()));
}

/**
 * ¿Dos hosts pertenecen al mismo "sitio" a efectos de esta deteccion?
 *
 * NO se intenta reimplementar la Public Suffix List, y NO se usa la regla
 * simplista de "las dos ultimas etiquetas" —que trataria `github.io` como un
 * solo sitio y `example.co.uk` como dos dominios distintos—. Se compara contra
 * grupos protegidos explicitos y, fuera de ellos, por igualdad o subdominio.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function isSameSite(a, b) {
  const x = normalizeHostname(a);
  const y = normalizeHostname(b);
  if (!x || !y) return false;
  if (x === y || hostMatches(x, y) || hostMatches(y, x)) return true;

  const gx = protectedGroupFor(x);
  const gy = protectedGroupFor(y);
  return Boolean(gx && gy && gx.id === gy.id);
}

/**
 * ¿Un host REAL intenta pasar por un dominio protegido?
 *
 * Devuelve la señal activada (`punycode-lookalike` o `typosquat-lookalike`),
 * el grupo imitado y por que. Nunca marca un dominio protegido de verdad ni
 * uno de sus subdominios: esos SON el sitio, no una imitacion.
 *
 * @param {string} host
 * @param {string[]} [extraTrusted] excepciones locales del usuario
 * @returns {{signal: string, group: string, reason: string, seen: string}|null}
 */
export function analyzeLookalikeHost(host, extraTrusted = []) {
  const h = normalizeHostname(host);
  if (!h) return null;
  if (protectedGroupFor(h)) return null;
  if (isTrustedHost(h, extraTrusted)) return null;

  const unicode = toUnicodeHost(h);
  const folded = foldConfusables(unicode);
  const punycode = hasPunycodeLabel(h);
  const mixed = hasMixedScripts(unicode);

  // ── 1 · homografo: el esqueleto ES un dominio protegido ───────────────────
  for (const group of PROTECTED_DOMAIN_GROUPS) {
    for (const target of group.hosts) {
      if (folded === target || folded.endsWith(`.${target}`)) {
        return {
          signal: 'punycode-lookalike',
          group: group.id,
          reason: punycode ? 'punycode-homograph' : 'confusable-homograph',
          seen: unicode,
        };
      }
    }
  }

  const foldedWords = wordsOf(folded);

  // ── 2 · Punycode con mezcla de alfabetos cerca de un protegido ────────────
  if (punycode && mixed) {
    for (const group of PROTECTED_DOMAIN_GROUPS) {
      for (const brand of group.brands) {
        if (foldedWords.some((word) => editDistance(word, brand, 2) <= 2)) {
          return { signal: 'punycode-lookalike', group: group.id, reason: 'mixed-script-brand', seen: unicode };
        }
      }
    }
  }

  // ── 3 · marca protegida usada como etiqueta de otro dominio ───────────────
  for (const group of PROTECTED_DOMAIN_GROUPS) {
    for (const brand of group.brands) {
      if (brand.length >= 5 && foldedWords.includes(brand)) {
        return { signal: 'typosquat-lookalike', group: group.id, reason: 'brand-label-reuse', seen: unicode };
      }
    }
  }

  // ── 4 · distancia tipografica contra la marca y contra el host completo ───
  //
  // Solo contra la lista protegida, y solo con marcas y hosts lo bastante
  // largos: a distancia 1 de una palabra corta esta media internet.
  for (const group of PROTECTED_DOMAIN_GROUPS) {
    for (const brand of group.brands) {
      if (brand.length < 6) continue;
      if (foldedWords.some((word) => word.length >= 5 && editDistance(word, brand, 1) === 1)) {
        return { signal: 'typosquat-lookalike', group: group.id, reason: 'brand-edit-distance', seen: unicode };
      }
    }
    for (const target of group.hosts) {
      if (target.length < 10) continue;
      const d = editDistance(folded, target, 2);
      if (d >= 1 && d <= 2) {
        return { signal: 'typosquat-lookalike', group: group.id, reason: 'host-edit-distance', seen: unicode };
      }
    }
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Puntaje
// ─────────────────────────────────────────────────────────────────────────────

/** Funde umbrales del usuario con los de la casa, descartando basura. */
export function resolvePageGuardThresholds(overrides) {
  const out = { ...PAGE_GUARD_THRESHOLDS };
  if (!overrides || typeof overrides !== 'object') return out;
  for (const key of Object.keys(PAGE_GUARD_THRESHOLDS)) {
    const value = overrides[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) out[key] = Math.round(value);
  }
  return out;
}

/** Deja solo señales conocidas, sin repetir y en orden estable. */
export function normalizeSignals(signals) {
  if (!Array.isArray(signals)) return [];
  const seen = new Set();
  for (const raw of signals.slice(0, PAGE_GUARD_LIMITS.maxSignals * 4)) {
    const id = String(raw ?? '');
    if (PAGE_GUARD_SIGNALS.includes(id)) seen.add(id);
  }
  return PAGE_GUARD_SIGNALS.filter((s) => seen.has(s));
}

/**
 * Puntaje, nivel y confianza a partir de las SEÑALES, y de nada mas.
 *
 * Esta funcion es el motivo por el que el core nunca confia en el puntaje que
 * manda la extension: recalcularlo aqui es barato, determinista y deja sin
 * efecto cualquier numero inflado por un emisor manipulado.
 *
 * @param {string[]} signals
 * @param {object} [thresholdOverrides]
 * @returns {{score: number, level: string, confidence: string, families: string[], signals: string[]}}
 */
export function scorePageGuardSignals(signals, thresholdOverrides) {
  const th = resolvePageGuardThresholds(thresholdOverrides);
  const active = normalizeSignals(signals);

  let score = 0;
  const families = new Set();
  for (const signal of active) {
    score += PAGE_GUARD_WEIGHTS[signal] ?? 0;
    const family = PAGE_GUARD_FAMILIES[signal];
    if (family && !WEAK_FAMILIES.includes(family)) families.add(family);
  }
  score = Math.min(100, score);

  const independent = families.size;
  let level = PAGE_GUARD_LEVEL.NONE;
  if (score >= th.critical && independent >= th.minFamiliesCritical) level = PAGE_GUARD_LEVEL.CRITICAL;
  else if (score >= th.warning && independent >= th.minFamiliesWarning) level = PAGE_GUARD_LEVEL.WARNING;
  else if (score >= th.warning && active.includes('punycode-lookalike')) level = PAGE_GUARD_LEVEL.WARNING;

  // El caso de maxima confianza, escrito tal cual: la ventana dibuja una barra,
  // dice ser otro dominio y pide una credencial dentro de si misma.
  const maxConfidence =
    active.includes('fake-address-bar') &&
    active.includes('claimed-host-mismatch') &&
    active.includes('sensitive-field-in-overlay');

  const confidence = maxConfidence || independent >= 3 ? 'high' : independent >= 2 ? 'medium' : 'low';

  return { score, level, confidence, families: [...families].sort(), signals: active };
}

// ─────────────────────────────────────────────────────────────────────────────
// Evaluacion de un candidato
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Evalua un descriptor de candidato ya normalizado.
 *
 * @param {object} input
 * @param {string} input.actualHost      host REAL de la pestaña (lo pone el
 *                                       service worker desde `sender.tab.url`,
 *                                       nunca la propia pagina)
 * @param {string[]} [input.claimedHosts] hosts que el overlay dice mostrar
 * @param {object} [input.features]      rasgos booleanos observados
 * @param {object} [input.counts]        recuentos acotados
 * @param {object} [input.geometry]      geometria resumida
 * @param {string} [input.observedAt]    ISO 8601
 * @param {string} [input.candidateId]   identificador efimero
 * @param {boolean} [input.noNativePopupObserved] correlacion de ventana real
 * @param {object} [options]
 * @param {object} [options.thresholds]
 * @param {string[]} [options.trustedHosts]
 * @returns {object|null} evento, o null si no hay nada que decir
 */
export function evaluatePageGuard(input, options = {}) {
  const actualHost = normalizeHostname(input?.actualHost);
  if (!actualHost) return null;

  const trusted = Array.isArray(options.trustedHosts) ? options.trustedHosts : [];
  if (isTrustedHost(actualHost, trusted)) return null;

  const features = input?.features && typeof input.features === 'object' ? input.features : {};
  const claimedHosts = [
    ...new Set(
      (Array.isArray(input?.claimedHosts) ? input.claimedHosts : [])
        .map(normalizeHostname)
        .filter(Boolean),
    ),
  ].slice(0, PAGE_GUARD_LIMITS.maxClaimedHosts);

  const signals = [];

  // ── mimetismo de ventana ──────────────────────────────────────────────────
  const barLike = features.titleBarLike === true && features.hostTextInHeader === true;
  if (barLike) signals.push('fake-address-bar');
  if (features.windowControls === true) signals.push('window-chrome-controls');
  if (features.fixedOrAbsolute === true && features.highZIndex === true &&
      features.centered === true && features.popupLikeSize === true) {
    signals.push('centered-high-zindex-overlay');
  }

  const overlayLike = signals.length > 0;

  // ── identidad reclamada ───────────────────────────────────────────────────
  const foreignClaims = claimedHosts.filter((h) => !isSameSite(h, actualHost));
  if (overlayLike && foreignClaims.length > 0) signals.push('claimed-host-mismatch');

  // ── captura de credenciales ───────────────────────────────────────────────
  //
  // Un formulario de contraseña normal NO es un hallazgo. Esta señal solo
  // existe DENTRO de un overlay que ya imita una ventana; sin overlay no se
  // emite, por mucha contraseña que haya en la pagina.
  const sensitive =
    features.passwordField === true || features.otpField === true || features.paymentField === true;
  if (overlayLike && sensitive) signals.push('sensitive-field-in-overlay');

  // ── correlacion de ventana real (señal debil, nunca sola) ─────────────────
  if (overlayLike && input?.noNativePopupObserved === true) signals.push('no-native-popup-observed');

  // ── el host real imitando a un dominio protegido ──────────────────────────
  const lookalike = analyzeLookalikeHost(actualHost, trusted);
  if (lookalike) signals.push(lookalike.signal);

  const scored = scorePageGuardSignals(signals, options.thresholds);
  if (scored.level === PAGE_GUARD_LEVEL.NONE) return null;

  // ── tipo de evento ────────────────────────────────────────────────────────
  //
  // Browser-in-the-Browser exige que la ventana AFIRME ser otro dominio: esa
  // es su definicion. Sin esa afirmacion, un modal legitimo del mismo origen
  // —por muy dibujado que este— no es un BitB y no se le llama asi.
  let kind = null;
  if (scored.signals.includes('claimed-host-mismatch')) kind = PAGE_GUARD_KINDS.BROWSER_IN_BROWSER;
  else if (lookalike) kind = PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN;
  if (!kind) return null;

  const observedAt = normalizeTimestamp(input?.observedAt);
  if (!observedAt) return null;

  return {
    eventId: normalizeId(input?.candidateId) || fallbackId(observedAt, actualHost, kind),
    observedAt,
    kind,
    actualHost,
    claimedHosts: kind === PAGE_GUARD_KINDS.BROWSER_IN_BROWSER ? foreignClaims : claimedHosts,
    signals: scored.signals,
    families: scored.families,
    score: scored.score,
    confidence: scored.confidence,
    level: scored.level,
    recommendation: PAGE_GUARD_RECOMMENDATION,
    imitatedGroup: lookalike?.group ?? (kind === PAGE_GUARD_KINDS.BROWSER_IN_BROWSER
      ? protectedGroupFor(foreignClaims[0])?.id ?? null
      : null),
    lookalikeReason: lookalike?.reason ?? null,
    detector: PAGE_GUARD_DETECTOR_VERSION,
    geometry: normalizeGeometry(input?.geometry),
    counts: normalizeCounts(input?.counts),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Normalizacion estricta de un evento persistido
//
// Lo que llega aqui pudo pasar por disco, por un export editado a mano o por
// un emisor manipulado. Se acota TODO y se descarta lo desconocido.
// ─────────────────────────────────────────────────────────────────────────────

const KNOWN_KINDS = Object.freeze(Object.values(PAGE_GUARD_KINDS));

function normalizeTimestamp(raw) {
  if (typeof raw !== 'string' || raw.length > 40) return '';
  const t = Date.parse(raw);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toISOString();
}

function normalizeId(raw) {
  const id = String(raw ?? '').trim();
  if (!id || id.length > PAGE_GUARD_LIMITS.maxIdLength) return '';
  return /^[a-z0-9][a-z0-9._-]*$/i.test(id) ? id : '';
}

function fallbackId(observedAt, host, kind) {
  return `pg-${Date.parse(observedAt) || 0}-${host}-${kind}`.slice(0, PAGE_GUARD_LIMITS.maxIdLength);
}

function clampInt(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalizeGeometry(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of PAGE_GUARD_GEOMETRY_KEYS) {
    if (!(key in raw)) continue;
    const max = key === 'zIndex' ? PAGE_GUARD_LIMITS.maxZIndex : PAGE_GUARD_LIMITS.maxPixels;
    out[key] = clampInt(raw[key], key === 'zIndex' ? 0 : -PAGE_GUARD_LIMITS.maxPixels, max);
  }
  return out;
}

function normalizeCounts(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of PAGE_GUARD_COUNT_KEYS) {
    if (!(key in raw)) continue;
    out[key] = clampInt(raw[key], 0, PAGE_GUARD_LIMITS.maxCount);
  }
  return out;
}

/**
 * Normaliza UN evento de amenaza de pagina.
 *
 * El puntaje y la confianza se RECALCULAN siempre desde las señales. Un evento
 * que llegue con `score: 100` y una sola señal debil sale con el puntaje que le
 * corresponde de verdad. Devuelve null si el evento no es utilizable.
 *
 * @param {unknown} raw
 * @param {object} [options]
 * @returns {object|null}
 */
export function normalizePageThreatEvent(raw, options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const kind = KNOWN_KINDS.includes(raw.kind) ? raw.kind : '';
  if (!kind) return null;

  const observedAt = normalizeTimestamp(raw.observedAt);
  if (!observedAt) return null;

  const actualHost = normalizeHostname(raw.actualHost);
  if (!actualHost) return null;

  const signals = normalizeSignals(raw.signals);
  const scored = scorePageGuardSignals(signals, options.thresholds);

  const claimedHosts = [
    ...new Set(
      (Array.isArray(raw.claimedHosts) ? raw.claimedHosts : [])
        .slice(0, PAGE_GUARD_LIMITS.maxClaimedHosts * 4)
        .map(normalizeHostname)
        .filter(Boolean),
    ),
  ].slice(0, PAGE_GUARD_LIMITS.maxClaimedHosts);

  const imitated = typeof raw.imitatedGroup === 'string'
    ? PROTECTED_DOMAIN_GROUPS.find((g) => g.id === raw.imitatedGroup)?.id ?? null
    : null;

  return {
    eventId: normalizeId(raw.eventId) || fallbackId(observedAt, actualHost, kind),
    observedAt,
    kind,
    actualHost,
    claimedHosts,
    signals: scored.signals,
    families: scored.families,
    score: scored.score,
    confidence: scored.confidence,
    level: scored.level,
    recommendation: PAGE_GUARD_RECOMMENDATION,
    imitatedGroup: imitated,
    detector: clampInt(raw.detector, 0, 1000),
    geometry: normalizeGeometry(raw.geometry),
    counts: normalizeCounts(raw.counts),
  };
}

/**
 * Normaliza la lista completa de eventos de la superficie `pageThreats`.
 * Acota la cantidad, descarta lo invalido y deduplica.
 *
 * @param {unknown} items
 * @param {object} [options]
 * @returns {object[]}
 */
export function normalizePageThreatEvents(items, options = {}) {
  if (!Array.isArray(items)) return [];
  const out = [];
  const seen = new Set();

  for (const raw of items.slice(0, PAGE_GUARD_LIMITS.maxEvents * 4)) {
    const event = normalizePageThreatEvent(raw, options);
    if (!event) continue;
    const key = dedupeKey(event);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(event);
    if (out.length >= PAGE_GUARD_LIMITS.maxEvents) break;
  }

  return out;
}

/**
 * Clave de deduplicacion: dominio + tipo + señales.
 *
 * No incluye la hora a proposito. Una pagina que redibuja su overlay veinte
 * veces por minuto no puede convertir eso en veinte avisos.
 *
 * @param {object} event
 * @returns {string}
 */
export function dedupeKey(event) {
  return [
    event?.kind ?? '',
    event?.actualHost ?? '',
    (event?.claimedHosts ?? []).join(','),
    (event?.signals ?? []).join(','),
  ].join('|');
}

/**
 * Descarta los eventos mas viejos que la retencion configurada.
 *
 * @param {object[]} events
 * @param {number} retentionHours
 * @param {number} [now] epoch ms (inyectable para tests deterministas)
 * @returns {object[]}
 */
export function prunePageThreatEvents(events, retentionHours, now = Date.now()) {
  const hours = Number.isFinite(retentionHours) && retentionHours > 0 ? retentionHours : 24;
  const cutoff = now - hours * 60 * 60 * 1000;
  return (Array.isArray(events) ? events : []).filter((e) => {
    const t = Date.parse(e?.observedAt ?? '');
    return Number.isFinite(t) && t >= cutoff;
  });
}
