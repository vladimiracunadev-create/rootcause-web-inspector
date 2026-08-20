// ─────────────────────────────────────────────────────────────────────────────
// Snapshot de demostracion — RootCause Web Inspector
//
// Existe por una razon concreta: el panel tiene que verse ENTERO en localhost
// desde el primer minuto, antes de instalar la extension colectora. Un panel
// vacio no se puede evaluar ni criticar.
//
// Estos datos son inventados y estan marcados como tales (`source: 'demo'`).
// El panel muestra un aviso permanente mientras esten activos: nunca se
// confunde una demo con el estado real de tu navegador.
// ─────────────────────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Construye el snapshot de demostracion.
 *
 * Se genera relativo a "ahora" para que las descargas caigan siempre dentro de
 * la ventana de observacion y el resultado sea reproducible cualquier dia.
 *
 * @param {number} [now] epoch en ms (inyectable para tests deterministas)
 * @returns {object}
 */
export function demoSnapshot(now = Date.now()) {
  const ago = (days) => new Date(now - days * DAY_MS).toISOString();

  const minutesAgo = (m) => new Date(now - m * 60 * 1000).toISOString();

  return {
    schema: 2,
    version: '0.2.0',
    capturedAt: new Date(now).toISOString(),
    source: 'demo',
    browser: {
      name: 'Chromium',
      version: '131.0',
      platform: 'Windows',
      language: 'es-CL',
      cookiesEnabled: true,
      doNotTrack: false,
      thirdPartyCookies: 'allowed',
    },

    cookies: {
      available: true,
      reason: '',
      items: [
        { domain: '.doubleclick.net', name: 'IDE', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 390 },
        { domain: '.doubleclick.net', name: 'test_cookie', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 1 },
        { domain: '.google-analytics.com', name: '_ga', secure: false, httpOnly: false, sameSite: 'lax', session: false, expiresDays: 730 },
        { domain: '.criteo.com', name: 'uid', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 365 },
        { domain: '.adnxs.com', name: 'anj', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 90 },
        { domain: '.taboola.com', name: 't_gid', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 365 },
        { domain: '.facebook.com', name: 'fr', secure: true, httpOnly: true, sameSite: 'no_restriction', session: false, expiresDays: 90 },
        { domain: '.scorecardresearch.com', name: 'UID', secure: true, httpOnly: false, sameSite: 'no_restriction', session: false, expiresDays: 730 },
        { domain: '.hotjar.com', name: '_hjSessionUser', secure: true, httpOnly: false, sameSite: 'lax', session: false, expiresDays: 365 },
        { domain: '.mixpanel.com', name: 'mp_id', secure: false, httpOnly: false, sameSite: 'lax', session: false, expiresDays: 365 },
        { domain: 'mail.google.com', name: 'COMPASS', secure: true, httpOnly: true, sameSite: 'strict', session: true, expiresDays: 0 },
        { domain: '.google.com', name: 'SID', secure: true, httpOnly: true, sameSite: 'lax', session: false, expiresDays: 400 },
        { domain: '.google.com', name: 'NID', secure: true, httpOnly: true, sameSite: 'no_restriction', session: false, expiresDays: 180 },
        { domain: 'outlook.live.com', name: 'OIDC', secure: false, httpOnly: false, sameSite: 'lax', session: true, expiresDays: 0 },
        { domain: '.github.com', name: 'user_session', secure: true, httpOnly: true, sameSite: 'lax', session: false, expiresDays: 14 },
        { domain: 'foro-antiguo.example', name: 'PHPSESSID', secure: false, httpOnly: false, sameSite: 'unspecified', session: true, expiresDays: 0 },
        { domain: 'localhost', name: 'dev_token', secure: false, httpOnly: false, sameSite: 'lax', session: true, expiresDays: 0 },
      ],
    },

    mailSessions: {
      available: true,
      reason: '',
      items: [
        { provider: 'gmail', label: 'Gmail', active: true, cookieCount: 12, secureCookies: 12, insecureCookies: 0, domains: ['mail.google.com', 'google.com'] },
        { provider: 'outlook', label: 'Outlook / Microsoft', active: true, cookieCount: 7, secureCookies: 6, insecureCookies: 1, domains: ['outlook.live.com'] },
        { provider: 'proton', label: 'Proton Mail', active: false, cookieCount: 0, secureCookies: 0, insecureCookies: 0, domains: [] },
      ],
    },

    extensions: {
      available: true,
      reason: '',
      items: [
        {
          id: 'demo-adblock',
          name: 'Bloqueador de anuncios',
          version: '1.54.0',
          enabled: true,
          installType: 'normal',
          permissions: ['storage', 'webRequest', 'webRequestBlocking'],
          hostPermissions: ['<all_urls>'],
        },
        {
          id: 'demo-traductor',
          name: 'Traductor rapido',
          version: '3.2.1',
          enabled: true,
          installType: 'normal',
          permissions: ['storage', 'contextMenus'],
          hostPermissions: [],
        },
        {
          id: 'demo-cupones',
          name: 'Buscador de cupones',
          version: '9.0.4',
          enabled: true,
          installType: 'sideload',
          permissions: ['cookies', 'tabs', 'history', 'scripting'],
          hostPermissions: ['<all_urls>'],
        },
        {
          id: 'demo-devtools',
          name: 'Herramienta interna (sin empaquetar)',
          version: '0.1.0',
          enabled: true,
          installType: 'development',
          permissions: ['storage'],
          hostPermissions: ['http://127.0.0.1/*'],
        },
      ],
    },

    downloads: {
      available: true,
      reason: '',
      items: [
        { filename: 'C:\\Users\\demo\\Downloads\\instalador-lector-pdf.exe', url: 'https://descargas.example.com/lector/instalador-lector-pdf.exe', mime: 'application/x-msdownload', bytes: 48_210_432, startTime: ago(3), exists: true },
        { filename: 'C:\\Users\\demo\\Downloads\\parche-driver.msi', url: 'http://mirror-antiguo.example.net/parche-driver.msi', mime: 'application/x-msi', bytes: 12_884_901, startTime: ago(9), exists: true },
        { filename: 'C:\\Users\\demo\\Downloads\\informe-trimestral.pdf', url: 'https://intranet.example.com/informe-trimestral.pdf', mime: 'application/pdf', bytes: 2_345_678, startTime: ago(1), exists: true },
        { filename: 'C:\\Users\\demo\\Downloads\\script-limpieza.ps1', url: 'https://gist.example.com/raw/script-limpieza.ps1', mime: 'text/plain', bytes: 4_096, startTime: ago(12), exists: true },
        { filename: 'C:\\Users\\demo\\Downloads\\fotos-evento.zip', url: 'https://cdn.example.org/fotos-evento.zip', mime: 'application/zip', bytes: 320_450_000, startTime: ago(20), exists: true },
      ],
    },

    sitePermissions: {
      available: true,
      reason: '',
      items: [
        { origin: 'https://meet.example.com', permission: 'camera', state: 'allow' },
        { origin: 'https://meet.example.com', permission: 'microphone', state: 'allow' },
        { origin: 'https://mapa.example.org', permission: 'location', state: 'allow' },
        { origin: 'https://noticias.example.net', permission: 'notifications', state: 'allow' },
        { origin: 'https://promos.example.biz', permission: 'notifications', state: 'allow' },
        { origin: 'https://banco.example.cl', permission: 'camera', state: 'block' },
      ],
    },

    storage: {
      available: true,
      reason: '',
      items: [
        { origin: 'https://app.example.com', bytes: 412_000_000, localStorageKeys: 84, indexedDbCount: 6 },
        { origin: 'https://mail.google.com', bytes: 96_000_000, localStorageKeys: 31, indexedDbCount: 4 },
        { origin: 'https://foro-antiguo.example', bytes: 310_000_000, localStorageKeys: 12, indexedDbCount: 1 },
        { origin: 'https://github.com', bytes: 8_400_000, localStorageKeys: 9, indexedDbCount: 0 },
      ],
    },

    // ── Browser Guard ────────────────────────────────────────────────────────
    //
    // Dos eventos inventados que ejercitan los dos tipos de deteccion. El
    // puntaje que va aqui es IRRELEVANTE: el motor lo recalcula desde las
    // señales, y estos numeros estan a proposito puestos al valor correcto
    // para que se vea que coinciden. Prueba a cambiarlos: el panel no se
    // inmuta.
    pageThreats: {
      available: true,
      reason: '',
      items: [
        {
          eventId: 'demo-bitb-1',
          observedAt: minutesAgo(12),
          kind: 'browser-in-browser-suspected',
          actualHost: 'login-verificacion.example.net',
          claimedHosts: ['accounts.google.com'],
          signals: [
            'fake-address-bar',
            'claimed-host-mismatch',
            'sensitive-field-in-overlay',
            'window-chrome-controls',
            'centered-high-zindex-overlay',
            'no-native-popup-observed',
          ],
          score: 100,
          confidence: 'high',
          imitatedGroup: 'google',
          detector: 1,
          geometry: { width: 520, height: 600, top: 90, left: 380, zIndex: 2_147_483_000 },
          counts: { sensitiveFields: 1, candidateNodes: 3 },
        },
        {
          eventId: 'demo-lookalike-1',
          observedAt: minutesAgo(45),
          kind: 'phishing-lookalike-domain',
          actualHost: 'xn--ggle-55da.com',
          claimedHosts: [],
          signals: ['punycode-lookalike'],
          score: 50,
          confidence: 'low',
          imitatedGroup: 'google',
          detector: 1,
          geometry: {},
          counts: {},
        },
      ],
    },
  };
}
