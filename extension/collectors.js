// ─────────────────────────────────────────────────────────────────────────────
// Colectores — extension RootCause Web Inspector
//
// Aqui vive TODO el acceso a las APIs del navegador. El resto de la extension
// no toca `chrome.*` directamente: asi la superficie de permisos que se usa de
// verdad se lee en un solo archivo, sin buscarla por todo el proyecto.
//
// Cada colector devuelve `{ available, reason, items }`. Cuando el navegador no
// deja mirar algo, se dice el motivo — nunca se devuelve un cero que parezca
// "todo limpio". Esa distincion es el nucleo de la honestidad del producto.
// ─────────────────────────────────────────────────────────────────────────────

import { collectPageThreats } from './page_guard_background.js';

const MAIL_PROVIDERS = [
  { id: 'gmail', label: 'Gmail', domains: ['mail.google.com', 'google.com', 'accounts.google.com'] },
  { id: 'outlook', label: 'Outlook / Microsoft', domains: ['outlook.live.com', 'outlook.office.com', 'login.microsoftonline.com'] },
  { id: 'yahoo', label: 'Yahoo Mail', domains: ['mail.yahoo.com', 'login.yahoo.com'] },
  { id: 'proton', label: 'Proton Mail', domains: ['mail.proton.me', 'account.proton.me'] },
  { id: 'zoho', label: 'Zoho Mail', domains: ['mail.zoho.com', 'accounts.zoho.com'] },
  { id: 'icloud', label: 'iCloud Mail', domains: ['www.icloud.com', 'icloud.com'] },
  { id: 'gmx', label: 'GMX', domains: ['gmx.com', 'gmx.net'] },
  { id: 'aol', label: 'AOL Mail', domains: ['mail.aol.com', 'login.aol.com'] },
];

/** Permisos de sitio que el navegador SI deja consultar por origen. */
const SITE_PERMISSIONS = ['camera', 'microphone', 'location', 'notifications'];

const DAY_MS = 24 * 60 * 60 * 1000;

const clean = (d) => String(d ?? '').replace(/^\./, '').toLowerCase();
const matches = (domain, suffix) => clean(domain) === clean(suffix) || clean(domain).endsWith(`.${clean(suffix)}`);

const unavailable = (reason) => ({ available: false, reason, items: [] });

// ── cookies ──────────────────────────────────────────────────────────────────

/**
 * Todas las cookies visibles para la extension.
 *
 * Se guardan los ATRIBUTOS de seguridad (Secure, HttpOnly, SameSite, caducidad)
 * y NUNCA el valor de la cookie. El valor es exactamente la credencial que un
 * atacante querria; recogerlo convertiria esta herramienta en el problema.
 */
export async function collectCookies() {
  if (!globalThis.chrome?.cookies) return unavailable('api-cookies-no-disponible');

  try {
    const cookies = await chrome.cookies.getAll({});
    const now = Date.now();

    return {
      available: true,
      reason: '',
      items: cookies.map((c) => ({
        domain: clean(c.domain),
        name: c.name,
        path: c.path,
        secure: Boolean(c.secure),
        httpOnly: Boolean(c.httpOnly),
        sameSite: c.sameSite ?? 'unspecified',
        session: Boolean(c.session),
        expiresDays: c.session || !c.expirationDate
          ? 0
          : Math.max(0, (c.expirationDate * 1000 - now) / DAY_MS),
      })),
    };
  } catch (err) {
    return unavailable(`error-cookies: ${err?.message ?? err}`);
  }
}

// ── sesiones de correo ───────────────────────────────────────────────────────

/**
 * Deriva las sesiones de correo a partir de las cookies ya recogidas.
 *
 * No abre pestañas, no consulta al proveedor y no ve un solo mensaje: si hay
 * cookies vivas para el dominio del proveedor, hay sesion. Eso es todo lo que
 * se afirma.
 */
export function collectMailSessions(cookiesSurface) {
  if (!cookiesSurface.available) return unavailable('depende-de-cookies');

  const items = MAIL_PROVIDERS.map((provider) => {
    const own = cookiesSurface.items.filter((c) => provider.domains.some((d) => matches(c.domain, d)));
    return {
      provider: provider.id,
      label: provider.label,
      active: own.length > 0,
      cookieCount: own.length,
      secureCookies: own.filter((c) => c.secure).length,
      insecureCookies: own.filter((c) => !c.secure).length,
      domains: [...new Set(own.map((c) => c.domain))],
    };
  }).filter((p) => p.active);

  return { available: true, reason: '', items };
}

// ── extensiones ──────────────────────────────────────────────────────────────

/**
 * Extensiones instaladas, con sus permisos declarados.
 *
 * RootCause SE INCLUYE A SI MISMA en la lista, marcada con `isSelf`. Una
 * herramienta que se borra de su propio informe pierde el derecho a auditar a
 * las demas. Su puntaje se muestra igual en el panel.
 */
export async function collectExtensions() {
  if (!globalThis.chrome?.management) return unavailable('api-management-no-disponible');

  try {
    const all = await chrome.management.getAll();
    const selfId = chrome.runtime?.id;

    return {
      available: true,
      reason: '',
      items: all
        .filter((e) => e.type === 'extension')
        .map((e) => ({
          id: e.id,
          name: e.name,
          version: e.version,
          enabled: e.enabled,
          installType: e.installType,
          permissions: e.permissions ?? [],
          hostPermissions: e.hostPermissions ?? [],
          isSelf: e.id === selfId,
        })),
    };
  } catch (err) {
    return unavailable(`error-management: ${err?.message ?? err}`);
  }
}

// ── descargas ────────────────────────────────────────────────────────────────

/**
 * Lo que entro al equipo por el navegador.
 * @param {number} windowDays ventana de observacion
 */
export async function collectDownloads(windowDays = 30) {
  if (!globalThis.chrome?.downloads) return unavailable('api-downloads-no-disponible');

  try {
    const since = new Date(Date.now() - windowDays * DAY_MS).toISOString();
    const results = await chrome.downloads.search({
      startedAfter: since,
      orderBy: ['-startTime'],
      limit: 300,
    });

    return {
      available: true,
      reason: '',
      items: results.map((d) => ({
        filename: d.filename,
        url: d.finalUrl || d.url,
        referrer: d.referrer || '',
        mime: d.mime,
        bytes: d.fileSize || d.totalBytes || 0,
        startTime: d.startTime,
        exists: d.exists !== false,
        danger: d.danger,
      })),
    };
  } catch (err) {
    return unavailable(`error-downloads: ${err?.message ?? err}`);
  }
}

// ── permisos de sitio ────────────────────────────────────────────────────────

/**
 * Permisos de sensor concedidos por origen.
 *
 * Limite real del navegador, dicho sin adornos: `chrome.contentSettings` NO
 * permite enumerar los sitios que tienen un permiso — solo permite PREGUNTAR
 * por un origen concreto. Asi que se pregunta por los origenes que ya conocemos
 * (cookies + pestañas abiertas). Un sitio del que no queda ningun rastro no
 * aparecera aqui aunque tenga la camara concedida.
 */
export async function collectSitePermissions(origins) {
  if (!globalThis.chrome?.contentSettings) {
    return unavailable('api-contentsettings-no-disponible-en-este-navegador');
  }

  const items = [];
  try {
    for (const origin of origins.slice(0, 120)) {
      for (const permission of SITE_PERMISSIONS) {
        const api = chrome.contentSettings[permission];
        if (!api) continue;
        try {
          const result = await api.get({ primaryUrl: origin });
          if (result?.setting && result.setting !== 'ask') {
            items.push({ origin, permission, state: result.setting });
          }
        } catch {
          // Origen no consultable (esquema no soportado): se omite.
        }
      }
    }

    return {
      available: true,
      reason: 'solo-origenes-conocidos: el navegador no permite enumerar permisos concedidos',
      items,
    };
  } catch (err) {
    return unavailable(`error-contentsettings: ${err?.message ?? err}`);
  }
}

// ── almacenamiento ───────────────────────────────────────────────────────────

/**
 * Almacenamiento local por origen, medido DENTRO de cada pestaña abierta.
 *
 * Otro limite honesto: no existe API que liste el almacenamiento de todos los
 * origenes. Solo se puede medir donde hay una pestaña viva, ejecutando
 * `navigator.storage.estimate()` en su contexto.
 */
export async function collectStorage() {
  if (!globalThis.chrome?.scripting || !globalThis.chrome?.tabs) {
    return unavailable('api-scripting-no-disponible');
  }

  try {
    const tabs = await chrome.tabs.query({});
    const seen = new Set();
    const items = [];

    for (const tab of tabs) {
      if (!tab.url?.startsWith('http')) continue;
      const origin = new URL(tab.url).origin;
      if (seen.has(origin)) continue;
      seen.add(origin);

      try {
        const [result] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: measureStorage,
        });
        if (result?.result) items.push({ origin, ...result.result });
      } catch {
        // Pestaña protegida (chrome://, Web Store): no se puede medir.
      }
    }

    return {
      available: true,
      reason: 'solo-pestanas-abiertas: el navegador no expone el almacenamiento de otros origenes',
      items,
    };
  } catch (err) {
    return unavailable(`error-storage: ${err?.message ?? err}`);
  }
}

/** Se inyecta en la pagina. Solo cuenta: no lee ni una clave de datos. */
function measureStorage() {
  const out = { bytes: 0, localStorageKeys: 0, indexedDbCount: 0 };
  try {
    out.localStorageKeys = localStorage.length;
  } catch {
    /* almacenamiento bloqueado por el sitio */
  }
  return navigator.storage?.estimate
    ? navigator.storage.estimate().then((e) => ({ ...out, bytes: e.usage ?? 0 }))
    : out;
}

// ── variables del navegador ──────────────────────────────────────────────────

/** Variables globales del navegador que definen tu exposicion por defecto. */
export async function collectBrowser() {
  const ua = navigator.userAgentData;
  const brand = ua?.brands?.find((b) => !/Not.?A.?Brand/i.test(b.brand));

  let thirdPartyCookies = 'unknown';
  try {
    const privacy = globalThis.chrome?.privacy?.websites?.thirdPartyCookiesAllowed;
    if (privacy) {
      const value = await privacy.get({});
      thirdPartyCookies = value.value ? 'allowed' : 'blocked';
    }
  } catch {
    // Sin permiso `privacy` declarado: se queda en 'unknown' y se dice.
  }

  return {
    name: brand?.brand ?? navigator.userAgent.split(' ').pop() ?? 'unknown',
    version: brand?.version ?? '',
    platform: ua?.platform ?? navigator.platform ?? '',
    language: navigator.language ?? '',
    cookiesEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack === '1',
    thirdPartyCookies,
  };
}

/** Origenes conocidos: los de las cookies mas los de las pestañas abiertas. */
export async function knownOrigins(cookiesSurface) {
  const origins = new Set();

  if (cookiesSurface.available) {
    for (const c of cookiesSurface.items) {
      if (c.domain) origins.add(`https://${c.domain}`);
    }
  }

  try {
    for (const tab of await chrome.tabs.query({})) {
      if (tab.url?.startsWith('http')) origins.add(new URL(tab.url).origin);
    }
  } catch {
    // Sin permiso de pestañas: se sigue con los origenes de cookies.
  }

  return [...origins];
}

/** Construye el snapshot completo listo para enviar al panel local. */
export async function captureSnapshot({ downloadWindowDays = 30 } = {}) {
  const cookies = await collectCookies();
  const origins = await knownOrigins(cookies);

  const [extensions, downloads, sitePermissions, storage, browser, pageThreats] = await Promise.all([
    collectExtensions(),
    collectDownloads(downloadWindowDays),
    collectSitePermissions(origins),
    collectStorage(),
    collectBrowser(),
    // Browser Guard: eventos ya evaluados, no paginas visitadas. Si el usuario
    // no activo la proteccion, la superficie llega marcada como NO disponible
    // con ese motivo — nunca como una lista vacia que parezca "todo limpio".
    collectPageThreats(),
  ]);

  return {
    schema: 2,
    version: chrome.runtime?.getManifest?.().version ?? '0.2.0',
    capturedAt: new Date().toISOString(),
    source: 'extension',
    browser,
    cookies,
    mailSessions: collectMailSessions(cookies),
    extensions,
    downloads,
    sitePermissions,
    storage,
    pageThreats,
  };
}
