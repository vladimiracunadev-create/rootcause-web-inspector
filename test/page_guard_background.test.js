// Tests de la correlacion en el service worker — RootCause Browser Guard
//
// `extension/page_guard_background.js` corre DENTRO del navegador y habla con
// `chrome.*`. Es la capa que decide el dominio real, valida lo que llega de la
// pagina, deduplica y persiste — y hasta aqui no la cubria ningun test, porque
// `node --test` no trae un navegador.
//
// La solucion no es dejarla sin probar: es simular `chrome.*` con lo minimo que
// el modulo usa. Un mock del navegador no demuestra que Chrome se comporte asi,
// pero si demuestra que NUESTRA logica hace lo que dice — que es justo lo que
// se rompe al refactorizar.
//
// Lo que se prueba aqui son decisiones de producto, no lineas de codigo:
//
//   · con la proteccion apagada no se mira, no se guarda y se dice por que;
//   · la pagina NUNCA decide su propio dominio;
//   · lo persistido no lleva rutas, query strings ni ids de pestaña;
//   · un emisor ajeno no puede inyectar eventos.

import { test, describe, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// ── simulacion de `chrome.*` ─────────────────────────────────────────────────
//
// Se instala ANTES de importar el modulo, porque el modulo la usa al cargarse.

const EXTENSION_ID = 'rootcause-test-id';

const fake = {
  store: {},
  badges: [],
  titles: [],
  notifications: [],
};

globalThis.chrome = {
  runtime: {
    id: EXTENSION_ID,
    getURL: (path) => `chrome-extension://${EXTENSION_ID}/${path}`,
  },
  storage: {
    local: {
      async get(defaults) {
        const out = {};
        for (const [key, value] of Object.entries(defaults ?? {})) {
          out[key] = key in fake.store ? fake.store[key] : value;
        }
        return out;
      },
      async set(patch) {
        Object.assign(fake.store, patch);
      },
    },
  },
  action: {
    async setBadgeText(options) { fake.badges.push(options); },
    async setBadgeBackgroundColor() {},
    async setTitle(options) { fake.titles.push(options); },
  },
  tabs: {
    onCreated: { addListener() {}, removeListener() {} },
    onUpdated: { addListener() {}, removeListener() {} },
    onRemoved: { addListener() {}, removeListener() {} },
    async query() { return []; },
    async get(id) { return { id, url: 'https://login-verificacion.example.net/entrar' }; },
    async sendMessage() {},
  },
  windows: { onCreated: { addListener() {}, removeListener() {} } },
  // El permiso de notificaciones es OPCIONAL: aqui se simula NEGADO a proposito,
  // para comprobar que la deteccion sigue funcionando entera sin el.
  permissions: { async contains() { return false; } },
  notifications: { async create(id, options) { fake.notifications.push({ id, ...options }); } },
};

let guard;

before(async () => {
  guard = await import('../extension/page_guard_background.js');
});

// ── datos de prueba ──────────────────────────────────────────────────────────

const SENDER = {
  id: EXTENSION_ID,
  // Con ruta, query string y fragmento: nada de eso puede acabar persistido.
  tab: { id: 7, url: 'https://login-verificacion.example.net/entrar?usuario=vlad#token' },
};

function bitbDescriptor(overrides = {}) {
  return {
    candidateId: 'pg-abc123',
    claimedHosts: ['accounts.google.com'],
    counts: { sensitiveFields: 1, candidateNodes: 1 },
    detector: 1,
    features: {
      fixedOrAbsolute: true,
      highZIndex: true,
      centered: true,
      popupLikeSize: true,
      titleBarLike: true,
      hostTextInHeader: true,
      windowControls: true,
      passwordField: true,
    },
    geometry: { width: 520, height: 600, top: 90, left: 380, zIndex: 2_147_483_000 },
    observedAt: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(async () => {
  fake.store = {};
  fake.badges = [];
  fake.titles = [];
  fake.notifications = [];
  // Apagar la proteccion limpia el estado en memoria del service worker
  // (deduplicacion por pestaña, freno de avisos, ultimo evento). Se usa aqui
  // como reinicio porque es EXACTAMENTE la garantia que el producto promete:
  // desactivar Browser Guard no deja rastro vivo de lo observado.
  if (guard) await guard.setPageGuardSettings({ pageGuardEnabled: false });
  fake.store = {};
});

/** Activa la proteccion partiendo siempre de un estado limpio. */
async function enableGuard(patch = {}) {
  await guard.setPageGuardSettings({ pageGuardEnabled: true, pageGuardTrustedHosts: [], ...patch });
}

// ── consentimiento ───────────────────────────────────────────────────────────

describe('consentimiento: apagado por defecto', () => {
  test('viene desactivado sin que nadie lo toque', async () => {
    assert.equal((await guard.getPageGuardSettings()).pageGuardEnabled, false);
  });

  test('un aviso se rechaza y el content script recibe la orden de parar', async () => {
    const result = await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);
    assert.equal(result.enabled, false);
    assert.equal((await guard.readEvents()).length, 0);
  });

  test('la superficie llega NO disponible con su motivo, no como cero limpio', async () => {
    const surface = await guard.collectPageThreats();
    assert.equal(surface.available, false);
    assert.match(surface.reason, /desactivado/);
    assert.deepEqual(surface.items, []);
  });

  test('al activarla, la superficie pasa a disponible y declara sus limites', async () => {
    await enableGuard();
    const surface = await guard.collectPageThreats();
    assert.equal(surface.available, true);
    assert.match(surface.reason, /solo-eventos-sospechosos/);
  });
});

// ── el dominio real ──────────────────────────────────────────────────────────

describe('el dominio real lo pone el service worker', () => {
  beforeEach(enableGuard);

  test('un aviso de BitB se evalua como critico y se persiste una vez', async () => {
    const result = await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);
    assert.equal(result.level, 'critical');

    const events = await guard.readEvents();
    assert.equal(events.length, 1);
    assert.equal(events[0].actualHost, 'login-verificacion.example.net');
    assert.equal(events[0].score, 100);
    assert.deepEqual(events[0].claimedHosts, ['accounts.google.com']);
  });

  test('la pagina NO puede declarar su propio origen', async () => {
    // El descriptor miente diciendo ser accounts.google.com. La pestaña dice
    // otra cosa, y la pestaña es la que manda: confiar en el origen que una
    // pagina afirma sobre si misma seria confiar en el sospechoso.
    const mentiroso = bitbDescriptor({
      candidateId: 'pg-mentira',
      actualHost: 'accounts.google.com',
      url: 'https://accounts.google.com/',
    });

    await guard.handlePageGuardReport(
      { descriptor: mentiroso },
      { ...SENDER, tab: { id: 11, url: 'https://malo.example/x' } },
    );

    const hosts = (await guard.readEvents()).map((e) => e.actualHost);
    assert.ok(hosts.includes('malo.example'));
    assert.ok(!hosts.includes('accounts.google.com'));
  });

  test('el badge se pinta en esa pestaña, no globalmente', async () => {
    await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);
    assert.ok(fake.badges.some((b) => b.tabId === 7 && b.text === '!!'));
  });

  test('sin permiso de notificaciones la deteccion sigue funcionando', async () => {
    await enableGuard({ pageGuardNotifications: true });
    const result = await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);

    assert.equal(result.level, 'critical', 'el evento se emite igual');
    assert.ok(fake.badges.length > 0, 'el badge avisa igual');
    assert.equal(fake.notifications.length, 0, 'y no se manda una notificacion sin permiso');
  });
});

// ── persistencia minima ──────────────────────────────────────────────────────

describe('persistencia minima', () => {
  beforeEach(async () => {
    await enableGuard();
    await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);
  });

  test('no se guarda la ruta, ni el query string, ni el fragmento', async () => {
    const raw = JSON.stringify(await guard.readEvents());
    for (const forbidden of ['/entrar', 'usuario=vlad', '#token', 'vlad']) {
      assert.ok(!raw.includes(forbidden), `lo persistido contiene \`${forbidden}\``);
    }
  });

  test('no se guarda ningun identificador de pestaña', async () => {
    const raw = JSON.stringify(await guard.readEvents());
    assert.ok(!raw.includes('tabId'));
    assert.ok(!raw.includes('"7"'));
  });

  test('solo salen las claves permitidas', async () => {
    const permitido = new Set([
      'eventId', 'observedAt', 'kind', 'actualHost', 'claimedHosts', 'signals',
      'families', 'score', 'confidence', 'level', 'recommendation',
      'imitatedGroup', 'detector', 'geometry', 'counts',
    ]);
    for (const event of await guard.readEvents()) {
      for (const key of Object.keys(event)) {
        assert.ok(permitido.has(key), `clave no permitida en lo persistido: ${key}`);
      }
    }
  });

  test('el mismo candidato no genera un segundo aviso', async () => {
    const result = await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, SENDER);
    assert.equal(result.level, 'duplicate');
    assert.equal((await guard.readEvents()).length, 1);
  });

  test('borrar deja el historial vacio', async () => {
    await guard.clearEvents();
    assert.equal((await guard.readEvents()).length, 0);
  });
});

// ── validacion del mensaje ───────────────────────────────────────────────────

describe('validacion estricta del descriptor', () => {
  test('descarta lo que no es un descriptor', () => {
    assert.equal(guard.validateDescriptor(null), null);
    assert.equal(guard.validateDescriptor([1, 2, 3]), null);
    assert.equal(guard.validateDescriptor({ observedAt: 'ayer' }), null);
    assert.equal(guard.validateDescriptor({}), null, 'sin fecha valida, fuera');
  });

  test('descarta rasgos desconocidos y todo lo que huela a contenido', () => {
    const clean = guard.validateDescriptor({
      observedAt: new Date().toISOString(),
      features: { passwordField: true, inventado: true, pageHtml: '<form>…</form>' },
      pageTitle: 'Inicia sesion',
      screenshot: 'data:image/png;base64,AAAA',
      typedValue: 'mi-contraseña',
      innerHTML: '<b>x</b>',
    });

    assert.equal(clean.features.passwordField, true);
    assert.equal(clean.features.inventado, undefined);
    assert.equal(clean.features.pageHtml, undefined);
    assert.equal(clean.pageTitle, undefined);
    assert.equal(clean.screenshot, undefined);
    assert.equal(clean.typedValue, undefined);
    assert.equal(clean.innerHTML, undefined);
  });

  test('acota los arreglos y normaliza los hostnames', () => {
    const clean = guard.validateDescriptor({
      observedAt: new Date().toISOString(),
      claimedHosts: [
        'Accounts.Google.Com.',
        ...Array.from({ length: 200 }, (_, i) => `host-${i}.example.com`),
      ],
    });
    assert.equal(clean.claimedHosts.length, 5);
    assert.equal(clean.claimedHosts[0], 'accounts.google.com');
  });

  test('un candidateId con forma rara se descarta en vez de viajar', () => {
    const clean = guard.validateDescriptor({
      observedAt: new Date().toISOString(),
      candidateId: '<script>alert(1)</script>',
    });
    assert.equal(clean.candidateId, '');
  });
});

// ── quien puede hablar ───────────────────────────────────────────────────────

describe('solo hablan nuestros propios content scripts', () => {
  beforeEach(enableGuard);

  test('un `sender.id` ajeno se rechaza', async () => {
    const result = await guard.handlePageGuardReport(
      { descriptor: bitbDescriptor() },
      { id: 'otra-extension', tab: { id: 9, url: 'https://x.example/' } },
    );
    assert.equal(result.enabled, false);
    assert.equal((await guard.readEvents()).length, 0);
  });

  test('un mensaje sin `sender.tab` se rechaza', async () => {
    const result = await guard.handlePageGuardReport(
      { descriptor: bitbDescriptor() },
      { id: EXTENSION_ID },
    );
    assert.equal(result.enabled, false);
  });

  test('una pestaña sin URL utilizable no produce evento', async () => {
    const result = await guard.handlePageGuardReport(
      { descriptor: bitbDescriptor() },
      { id: EXTENSION_ID, tab: { id: 3, url: 'chrome://extensions' } },
    );
    assert.equal(result.accepted, false);
  });
});

// ── lista de confianza del usuario ───────────────────────────────────────────

describe('marcar un dominio como confiable', () => {
  beforeEach(enableGuard);

  test('silencia los eventos nuevos y borra los previos de ese dominio', async () => {
    const sender = { ...SENDER, tab: { id: 12, url: 'https://malo.example/y' } };

    await guard.handlePageGuardReport({ descriptor: bitbDescriptor() }, sender);
    assert.ok((await guard.readEvents()).some((e) => e.actualHost === 'malo.example'));

    await guard.trustHost('malo.example');

    const settings = await guard.getPageGuardSettings();
    assert.ok(settings.pageGuardTrustedHosts.includes('malo.example'));
    assert.ok(!(await guard.readEvents()).some((e) => e.actualHost === 'malo.example'));

    const result = await guard.handlePageGuardReport(
      { descriptor: bitbDescriptor({ candidateId: 'pg-nuevo' }) },
      sender,
    );
    assert.equal(result.level, 'none');
  });

  test('un host basura no ensucia la lista', async () => {
    await guard.trustHost('no es un host');
    assert.deepEqual((await guard.getPageGuardSettings()).pageGuardTrustedHosts, []);
  });
});

// ── el aviso ─────────────────────────────────────────────────────────────────

describe('el texto del aviso no promete de mas', () => {
  test('dice "posible" y recomienda no escribir credenciales', () => {
    const title = guard.titleFor({
      kind: 'browser-in-browser-suspected',
      actualHost: 'malo.example',
      claimedHosts: ['accounts.google.com'],
    });

    assert.match(title, /Posible/);
    assert.match(title, /malo\.example/);
    assert.match(title, /accounts\.google\.com/);
    assert.match(title, /No escribas/);
    assert.match(title, /heuristica/i);
  });
});
