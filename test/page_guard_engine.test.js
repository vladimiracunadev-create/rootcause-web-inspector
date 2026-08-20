// Tests de RootCause Browser Guard — RootCause Web Inspector
//
// El motor es JS puro: se prueba entero sin navegador, sin extension y sin
// servidor. Cada test construye el descriptor MINIMO que dispara —o que NO
// dispara— una conclusion, para que cuando falle se sepa exactamente que se
// rompio.
//
// La mitad de esta suite prueba lo que el detector NO hace. Un detector de
// phishing sin tests de falso positivo es un generador de ruido con buena
// prensa.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  PAGE_GUARD_DETECTOR_VERSION,
  PAGE_GUARD_KINDS,
  PAGE_GUARD_LEVEL,
  PAGE_GUARD_LIMITS,
  PAGE_GUARD_SIGNALS,
  PAGE_GUARD_WEIGHTS,
  PROTECTED_DOMAIN_GROUPS,
  analyzeLookalikeHost,
  dedupeKey,
  evaluatePageGuard,
  foldConfusables,
  hasMixedScripts,
  hostMatches,
  isSameSite,
  normalizeHostname,
  normalizePageThreatEvent,
  normalizePageThreatEvents,
  prunePageThreatEvents,
  punycodeDecodeLabel,
  scorePageGuardSignals,
  toUnicodeHost,
} from '../core/page_guard_engine.js';

import { evaluate } from '../core/rule_engine.js';
import { emptySnapshot, normalizeSnapshot, SCHEMA_VERSION, SURFACES } from '../core/models.js';
import { demoSnapshot } from '../core/demo_snapshot.js';
import { buildForensicExport } from '../core/snapshot_json.js';

const AT = '2026-08-20T12:00:00.000Z';

/** Overlay que imita una ventana del navegador, con sus rasgos completos. */
function fakeWindowFeatures(extra = {}) {
  return {
    fixedOrAbsolute: true,
    highZIndex: true,
    centered: true,
    popupLikeSize: true,
    titleBarLike: true,
    hostTextInHeader: true,
    windowControls: true,
    ...extra,
  };
}

function candidate(overrides = {}) {
  return {
    observedAt: AT,
    candidateId: 'pg-test',
    detector: PAGE_GUARD_DETECTOR_VERSION,
    geometry: { width: 520, height: 600, top: 90, left: 380, zIndex: 2_147_483_000 },
    counts: { sensitiveFields: 1, candidateNodes: 1 },
    ...overrides,
  };
}

/** Snapshot con todas las superficies disponibles y vacias. */
function baseSnapshot(overrides = {}) {
  const snap = emptySnapshot();
  for (const key of SURFACES) snap[key] = { available: true, reason: '', items: [] };
  snap.browser.thirdPartyCookies = 'blocked';
  return { ...snap, ...overrides };
}

const idsOf = (result) => result.findings.map((f) => f.id);

// ─────────────────────────────────────────────────────────────────────────────
// Los 18 casos exigidos por la especificacion
// ─────────────────────────────────────────────────────────────────────────────

describe('1 · Browser-in-the-Browser critico', () => {
  test('pagina ajena + barra falsa de Google + contraseña = critico con confianza alta', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'login-verificacion.example.net',
      claimedHosts: ['accounts.google.com'],
      features: fakeWindowFeatures({ passwordField: true }),
      noNativePopupObserved: true,
    }));

    assert.equal(event.kind, PAGE_GUARD_KINDS.BROWSER_IN_BROWSER);
    assert.equal(event.level, PAGE_GUARD_LEVEL.CRITICAL);
    assert.equal(event.score, 100, 'el puntaje se satura en 100');
    assert.equal(event.confidence, 'high');

    // El caso de maxima confianza, tal cual esta escrito en la especificacion.
    for (const signal of ['fake-address-bar', 'claimed-host-mismatch', 'sensitive-field-in-overlay']) {
      assert.ok(event.signals.includes(signal), `falta la señal ${signal}`);
    }

    // Tres familias INDEPENDIENTES, no tres señales del mismo tipo.
    assert.deepEqual(event.families, ['chrome-mimicry', 'credential-capture', 'identity-mismatch']);
    assert.equal(event.imitatedGroup, 'google');
  });
});

describe('2 · modal de login legitimo del mismo origen', () => {
  test('no se considera BitB: sin dominio ajeno reclamado no hay suplantacion', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'app.example.com',
      claimedHosts: ['app.example.com'],
      features: fakeWindowFeatures({ passwordField: true }),
    }));
    assert.equal(event, null);
  });

  test('tampoco cuando el modal reclama un subdominio del mismo sitio', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'app.example.com',
      claimedHosts: ['cuentas.app.example.com'],
      features: fakeWindowFeatures({ passwordField: true, otpField: true }),
    }));
    assert.equal(event, null);
  });
});

describe('3 · banner de cookies con z-index alto', () => {
  test('flotar por encima de todo no es un hallazgo', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'noticias.example',
      claimedHosts: [],
      features: { fixedOrAbsolute: true, highZIndex: true },
      geometry: { width: 1200, height: 200, top: 500, left: 0, zIndex: 99999 },
    }));
    assert.equal(event, null);
  });

  test('un z-index alto por si solo puntua muy por debajo del umbral', () => {
    const scored = scorePageGuardSignals(['centered-high-zindex-overlay']);
    assert.equal(scored.score, 10);
    assert.equal(scored.level, PAGE_GUARD_LEVEL.NONE);
  });
});

describe('4 · overlay visual sin campos sensibles', () => {
  test('imita una ventana y reclama otro dominio, pero no llega a critico', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'promo.example',
      claimedHosts: ['accounts.google.com'],
      features: fakeWindowFeatures(),
      counts: { sensitiveFields: 0, candidateNodes: 1 },
    }));

    assert.equal(event.kind, PAGE_GUARD_KINDS.BROWSER_IN_BROWSER);
    assert.equal(event.level, PAGE_GUARD_LEVEL.WARNING);
    assert.ok(!event.signals.includes('sensitive-field-in-overlay'));
    assert.equal(event.families.length, 2, 'solo dos familias: no alcanza para un critico');
  });
});

describe('5 · formulario de contraseña normal', () => {
  test('sin overlay que imite una ventana, un campo de contraseña no genera nada', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'intranet.example',
      claimedHosts: [],
      features: { passwordField: true, otpField: true, paymentField: true },
    }));
    assert.equal(event, null);
  });

  test('la señal de campo sensible no existe fuera de un overlay', () => {
    // Se comprueba en el resultado, no en la implementacion: aunque el rasgo
    // llegue, la señal no se emite si no hay ventana simulada.
    const event = evaluatePageGuard(candidate({
      actualHost: 'xn--ggle-55da.com',
      claimedHosts: [],
      features: { passwordField: true },
    }));
    assert.equal(event.kind, PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN);
    assert.ok(!event.signals.includes('sensitive-field-in-overlay'));
  });
});

describe('6 · dominio Punycode parecido a uno protegido', () => {
  test('xn--ggle-55da.com se decodifica y se reconoce como homografo de Google', () => {
    assert.equal(punycodeDecodeLabel('xn--ggle-55da'), 'gооgle');
    const found = analyzeLookalikeHost('xn--ggle-55da.com');
    assert.equal(found.signal, 'punycode-lookalike');
    assert.equal(found.group, 'google');
    assert.equal(found.reason, 'punycode-homograph');
  });

  test('produce un evento con advertencia y peso 50', () => {
    const event = evaluatePageGuard(candidate({ actualHost: 'xn--ggle-55da.com', features: {} }));
    assert.equal(event.kind, PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN);
    assert.equal(event.level, PAGE_GUARD_LEVEL.WARNING);
    assert.equal(event.score, PAGE_GUARD_WEIGHTS['punycode-lookalike']);
  });

  test('detecta tambien homografos cirilicos de otras marcas protegidas', () => {
    // xn--80ak6aa92e.com decodifica a "аррӏе.com" (Apple en cirilico).
    const found = analyzeLookalikeHost('xn--80ak6aa92e.com');
    assert.equal(found.signal, 'punycode-lookalike');
    assert.equal(found.group, 'apple');
  });
});

describe('7 · dominio tipograficamente parecido, pero no identico', () => {
  test('goggle.com puntua menos que un homografo y NO llega a advertencia', () => {
    const found = analyzeLookalikeHost('goggle.com');
    assert.equal(found.signal, 'typosquat-lookalike');
    assert.equal(found.group, 'google');

    const event = evaluatePageGuard(candidate({ actualHost: 'goggle.com', features: {} }));
    assert.equal(event, null, 'un parecido tipografico solo no basta para advertir');

    const scored = scorePageGuardSignals(['typosquat-lookalike']);
    assert.equal(scored.score, 35);
    assert.equal(scored.level, PAGE_GUARD_LEVEL.NONE);
  });

  test('la marca ajena pegada con guion tambien se reconoce', () => {
    assert.equal(analyzeLookalikeHost('secure-paypal.net').reason, 'brand-label-reuse');
    assert.equal(analyzeLookalikeHost('microsoft-login.com').group, 'microsoft');
    assert.equal(analyzeLookalikeHost('accounts.google.com.evil.net').group, 'google');
  });

  test('no marca dominios normales que solo se parecen de lejos', () => {
    for (const host of [
      'example.com',
      'banco.cl',
      'stackoverflow.com',
      'wikipedia.org',
      'pineapple.com',
      'meta.stackexchange.com',
      'metal.com',
    ]) {
      assert.equal(analyzeLookalikeHost(host), null, `falso positivo en ${host}`);
    }
  });
});

describe('8 · subdominio legitimo de un dominio protegido', () => {
  test('accounts.google.com es el sitio de verdad, no una imitacion', () => {
    assert.equal(analyzeLookalikeHost('accounts.google.com'), null);
    assert.equal(analyzeLookalikeHost('mail.google.com'), null);
    assert.equal(analyzeLookalikeHost('gist.github.com'), null);
  });

  test('un overlay con contraseña en el propio proveedor no genera evento', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'accounts.google.com',
      claimedHosts: ['accounts.google.com'],
      features: fakeWindowFeatures({ passwordField: true }),
    }));
    assert.equal(event, null);
  });

  test('las excepciones locales protegen a github.io de su propia marca', () => {
    assert.equal(analyzeLookalikeHost('mi-proyecto.github.io'), null);
    assert.equal(analyzeLookalikeHost('raw.githubusercontent.com'), null);
  });

  test('la lista de confianza del usuario tambien silencia un dominio', () => {
    assert.ok(analyzeLookalikeHost('goggle.com') !== null);
    assert.equal(analyzeLookalikeHost('goggle.com', ['goggle.com']), null);
  });
});

describe('9 · la falta de popup real, por si sola', () => {
  test('no genera ningun hallazgo', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'algo.example',
      features: {},
      noNativePopupObserved: true,
    }));
    assert.equal(event, null);
  });

  test('su familia no cuenta como evidencia independiente', () => {
    const scored = scorePageGuardSignals(['no-native-popup-observed']);
    assert.equal(scored.score, 5);
    assert.deepEqual(scored.families, [], 'window-correlation nunca cuenta');
    assert.equal(scored.level, PAGE_GUARD_LEVEL.NONE);
  });

  test('sumada a un overlay ajeno, aporta puntos pero no una familia nueva', () => {
    const sin = evaluatePageGuard(candidate({
      actualHost: 'promo.example',
      claimedHosts: ['accounts.google.com'],
      features: fakeWindowFeatures(),
    }));
    const con = evaluatePageGuard(candidate({
      actualHost: 'promo.example',
      claimedHosts: ['accounts.google.com'],
      features: fakeWindowFeatures(),
      noNativePopupObserved: true,
    }));

    assert.equal(con.score, sin.score + PAGE_GUARD_WEIGHTS['no-native-popup-observed']);
    assert.deepEqual(con.families, sin.families);
    assert.equal(con.level, PAGE_GUARD_LEVEL.WARNING, 'sigue sin llegar a critico');
  });
});

describe('10 · evento con campos adicionales', () => {
  test('las claves desconocidas se descartan y las conocidas se normalizan', () => {
    const normalized = normalizePageThreatEvent({
      eventId: 'pg-abc',
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN,
      actualHost: 'XN--GGLE-55DA.COM.',
      claimedHosts: ['Accounts.Google.Com'],
      signals: ['punycode-lookalike', 'señal-inventada', 42, null],
      // Todo lo de abajo es exactamente lo que nunca debe entrar.
      pageHtml: '<form>…</form>',
      screenshot: 'data:image/png;base64,AAAA',
      typedValue: 'mi-contraseña',
      pageTitle: 'Inicia sesion',
      tabId: 91,
      url: 'https://xn--ggle-55da.com/login?user=vlad#token',
    });

    assert.deepEqual(Object.keys(normalized).sort(), [
      'actualHost', 'claimedHosts', 'confidence', 'counts', 'detector', 'eventId',
      'families', 'geometry', 'imitatedGroup', 'kind', 'level', 'observedAt',
      'recommendation', 'score', 'signals',
    ]);

    assert.equal(normalized.actualHost, 'xn--ggle-55da.com', 'minusculas y sin punto final');
    assert.deepEqual(normalized.signals, ['punycode-lookalike'], 'solo señales conocidas');
    assert.equal(normalized.pageHtml, undefined);
    assert.equal(normalized.screenshot, undefined);
    assert.equal(normalized.typedValue, undefined);
    assert.equal(normalized.pageTitle, undefined);
    assert.equal(normalized.tabId, undefined);
    assert.equal(normalized.url, undefined);
  });

  test('un evento sin tipo conocido o sin fecha valida se descarta entero', () => {
    assert.equal(normalizePageThreatEvent({ kind: 'inventado', observedAt: AT, actualHost: 'a.example' }), null);
    assert.equal(normalizePageThreatEvent({ kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN, observedAt: 'ayer', actualHost: 'a.example' }), null);
    assert.equal(normalizePageThreatEvent(null), null);
    assert.equal(normalizePageThreatEvent([1, 2, 3]), null);
  });
});

describe('11 · arreglos y cadenas excesivos', () => {
  test('los hosts reclamados se acotan a cinco', () => {
    const normalized = normalizePageThreatEvent({
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
      actualHost: 'malo.example',
      claimedHosts: Array.from({ length: 500 }, (_, i) => `host-${i}.example.com`),
      signals: ['claimed-host-mismatch', 'fake-address-bar'],
    });
    assert.equal(normalized.claimedHosts.length, PAGE_GUARD_LIMITS.maxClaimedHosts);
  });

  test('un hostname absurdamente largo se descarta en vez de truncarse a medias', () => {
    const huge = `${'a'.repeat(300)}.example.com`;
    assert.equal(normalizeHostname(huge), '');
    assert.equal(
      normalizePageThreatEvent({ observedAt: AT, kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN, actualHost: huge, signals: [] }),
      null,
    );
  });

  test('la lista de eventos se acota, se deduplica y descarta lo invalido', () => {
    const one = {
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN,
      actualHost: 'xn--ggle-55da.com',
      signals: ['punycode-lookalike'],
    };
    const many = [
      ...Array.from({ length: 400 }, () => ({ ...one })),
      { kind: 'basura' },
      null,
      'texto suelto',
    ];
    const normalized = normalizePageThreatEvents(many);
    assert.equal(normalized.length, 1, 'todos eran el mismo evento');
    assert.ok(normalized.length <= PAGE_GUARD_LIMITS.maxEvents);
  });

  test('cien eventos distintos son el techo duro', () => {
    const items = Array.from({ length: 400 }, (_, i) => ({
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
      actualHost: `sitio-${i}.example`,
      claimedHosts: ['accounts.google.com'],
      signals: ['claimed-host-mismatch', 'fake-address-bar'],
    }));
    assert.equal(normalizePageThreatEvents(items).length, PAGE_GUARD_LIMITS.maxEvents);
  });

  test('geometria y recuentos quedan acotados a enteros razonables', () => {
    const normalized = normalizePageThreatEvent({
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
      actualHost: 'malo.example',
      claimedHosts: ['accounts.google.com'],
      signals: ['claimed-host-mismatch', 'fake-address-bar'],
      geometry: { width: 9e12, height: -9e12, zIndex: 9e18, inventado: 5 },
      counts: { sensitiveFields: 1e9, candidateNodes: 'muchos' },
      detector: 999_999,
    });

    assert.equal(normalized.geometry.width, PAGE_GUARD_LIMITS.maxPixels);
    assert.equal(normalized.geometry.height, -PAGE_GUARD_LIMITS.maxPixels);
    assert.equal(normalized.geometry.zIndex, PAGE_GUARD_LIMITS.maxZIndex);
    assert.equal(normalized.geometry.inventado, undefined);
    assert.equal(normalized.counts.sensitiveFields, PAGE_GUARD_LIMITS.maxCount);
    assert.equal(normalized.counts.candidateNodes, 0);
    assert.equal(normalized.detector, 1000);
  });
});

describe('12 · snapshot del esquema 1', () => {
  test('sigue funcionando y no rompe el motor', () => {
    const legacy = {
      schema: 1,
      version: '0.1.0',
      capturedAt: AT,
      source: 'extension',
      cookies: { available: true, reason: '', items: [{ domain: 'foro.example', name: 'a', secure: false, session: true, expiresDays: 0 }] },
      mailSessions: { available: true, reason: '', items: [] },
      extensions: { available: true, reason: '', items: [] },
      downloads: { available: true, reason: '', items: [] },
      sitePermissions: { available: true, reason: '', items: [] },
      storage: { available: true, reason: '', items: [] },
    };

    const result = evaluate(legacy);
    assert.equal(result.snapshot.schema, 1);
    assert.ok(idsOf(result).includes('cookie-insecure'), 'las reglas de siempre siguen corriendo');
    assert.ok(!idsOf(result).includes('browser-in-browser-suspected'));
  });

  test('declara que pageThreats no existia en ese esquema, no que fallara', () => {
    const normalized = normalizeSnapshot({ schema: 1 });
    assert.equal(normalized.pageThreats.available, false);
    assert.equal(normalized.pageThreats.reason, 'no-disponible-en-esquema-1');
    assert.deepEqual(normalized.pageThreats.items, []);
  });
});

describe('13 · snapshot del esquema 2 sin pageThreats', () => {
  test('el diagnostico se marca como PARCIAL y se dice cual falta', () => {
    const snap = baseSnapshot();
    delete snap.pageThreats;

    const result = evaluate(snap);
    const partial = result.findings.find((f) => f.id === 'surface-unavailable');

    assert.ok(partial, 'un diagnostico incompleto tiene que decirse');
    assert.ok(partial.subjects.includes('pageThreats'));
    assert.ok(partial.evidence.detail.some((d) => d.startsWith('pageThreats:')));
  });

  test('la superficie apagada por el usuario llega con su motivo, no como cero limpio', () => {
    const snap = baseSnapshot({
      pageThreats: { available: false, reason: 'browser-guard-desactivado-por-el-usuario', items: [] },
    });
    const result = evaluate(snap);
    assert.equal(result.snapshot.pageThreats.reason, 'browser-guard-desactivado-por-el-usuario');
    assert.ok(!idsOf(result).includes('browser-in-browser-suspected'));
  });
});

describe('14 · evento limpio', () => {
  test('un candidato que no supera el umbral no produce evento que persistir', () => {
    const event = evaluatePageGuard(candidate({
      actualHost: 'tienda.example',
      claimedHosts: [],
      features: { fixedOrAbsolute: true, highZIndex: true, centered: true, popupLikeSize: true },
    }));
    assert.equal(event, null, 'una navegacion normal no deja rastro');
  });

  test('un evento por debajo del umbral tampoco genera hallazgo en el core', () => {
    const snap = baseSnapshot({
      pageThreats: {
        available: true,
        reason: '',
        items: [{
          observedAt: AT,
          kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN,
          actualHost: 'goggle.com',
          signals: ['typosquat-lookalike'],
        }],
      },
    });
    assert.ok(!idsOf(evaluate(snap)).includes('phishing-lookalike-domain'));
  });
});

describe('15 · eventos duplicados', () => {
  test('la clave de deduplicacion ignora la hora: redibujar no multiplica avisos', () => {
    const a = { kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER, actualHost: 'malo.example', claimedHosts: ['accounts.google.com'], signals: ['fake-address-bar', 'claimed-host-mismatch'], observedAt: AT };
    const b = { ...a, observedAt: '2026-08-20T12:34:56.000Z', eventId: 'pg-otro' };
    assert.equal(dedupeKey(a), dedupeKey(b));
  });

  test('cincuenta repeticiones del mismo overlay dan UN evento y UN hallazgo', () => {
    const item = {
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
      actualHost: 'malo.example',
      claimedHosts: ['accounts.google.com'],
      signals: ['fake-address-bar', 'claimed-host-mismatch', 'sensitive-field-in-overlay'],
    };
    const items = Array.from({ length: 50 }, (_, i) => ({ ...item, eventId: `pg-${i}` }));

    assert.equal(normalizePageThreatEvents(items).length, 1);

    const result = evaluate(baseSnapshot({ pageThreats: { available: true, reason: '', items } }));
    assert.equal(result.findings.filter((f) => f.id === 'browser-in-browser-suspected').length, 1);
  });
});

describe('16 · puntaje recibido manipulado', () => {
  test('el core lo recalcula desde las señales y lo corrige a la baja', () => {
    const inflado = normalizePageThreatEvent({
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN,
      actualHost: 'goggle.com',
      signals: ['typosquat-lookalike'],
      score: 100,
      confidence: 'high',
      level: 'critical',
    });

    assert.equal(inflado.score, 35, 'el 100 enviado se ignora');
    assert.equal(inflado.confidence, 'low');
    assert.equal(inflado.level, PAGE_GUARD_LEVEL.NONE);
  });

  test('tambien lo corrige al alza: nadie apaga un hallazgo mandando un cero', () => {
    const apagado = normalizePageThreatEvent({
      observedAt: AT,
      kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
      actualHost: 'malo.example',
      claimedHosts: ['accounts.google.com'],
      signals: ['fake-address-bar', 'claimed-host-mismatch', 'sensitive-field-in-overlay'],
      score: 0,
      confidence: 'low',
      level: 'none',
    });

    assert.equal(apagado.score, 90);
    assert.equal(apagado.level, PAGE_GUARD_LEVEL.CRITICAL);
    assert.equal(apagado.confidence, 'high');
  });

  test('un snapshot con puntaje inflado no cambia el veredicto del panel', () => {
    const snap = baseSnapshot({
      pageThreats: {
        available: true,
        reason: '',
        items: [{
          observedAt: AT,
          kind: PAGE_GUARD_KINDS.LOOKALIKE_DOMAIN,
          actualHost: 'goggle.com',
          signals: ['typosquat-lookalike'],
          score: 100,
          level: 'critical',
        }],
      },
    });
    assert.equal(evaluate(snap).verdict, 'normal');
  });
});

describe('17 · un evento critico produce el veredicto esperado', () => {
  test('el hallazgo sale como critico y arrastra el veredicto global', () => {
    const snap = baseSnapshot({
      pageThreats: {
        available: true,
        reason: '',
        items: [{
          observedAt: AT,
          kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
          actualHost: 'login-verificacion.example.net',
          claimedHosts: ['accounts.google.com'],
          signals: [
            'fake-address-bar', 'claimed-host-mismatch', 'sensitive-field-in-overlay',
            'window-chrome-controls', 'centered-high-zindex-overlay',
          ],
          detector: 1,
        }],
      },
    });

    const result = evaluate(snap);
    const finding = result.findings.find((f) => f.id === 'browser-in-browser-suspected');

    assert.equal(result.verdict, 'critical');
    assert.equal(finding.severity, 'critical');
    assert.equal(finding.surface, 'pageThreats');
    assert.equal(finding.evidence.maxScore, 100);
    assert.equal(finding.evidence.confidence, 'high');
    assert.equal(finding.evidence.detection, 'heuristica');
    assert.deepEqual(finding.subjects, ['login-verificacion.example.net']);
  });

  test('los umbrales configurables mandan sobre el nivel', () => {
    const snap = baseSnapshot({
      pageThreats: {
        available: true,
        reason: '',
        items: [{
          observedAt: AT,
          kind: PAGE_GUARD_KINDS.BROWSER_IN_BROWSER,
          actualHost: 'promo.example',
          claimedHosts: ['accounts.google.com'],
          signals: ['fake-address-bar', 'claimed-host-mismatch', 'window-chrome-controls'],
        }],
      },
    });

    assert.equal(evaluate(snap).findings.find((f) => f.id === 'browser-in-browser-suspected').severity, 'warning');

    // Bajando a dos las familias necesarias, el mismo evento pasa a critico.
    const relajado = evaluate(snap, { pageGuardMinFamiliesCritical: 2, pageGuardCriticalScore: 70 });
    assert.equal(relajado.findings.find((f) => f.id === 'browser-in-browser-suspected').severity, 'critical');
  });
});

describe('18 · export forense', () => {
  test('lleva la evidencia minima y ni una linea de contenido de pagina', async () => {
    const doc = await buildForensicExport(evaluate(demoSnapshot(0)));
    const finding = doc.findings.find((f) => f.id === 'browser-in-browser-suspected');

    assert.ok(finding, 'el evento critico tiene que aparecer en el export');
    assert.ok(finding.evidence.signals.length > 0);
    assert.ok(finding.evidence.families.length >= 2);
    assert.equal(doc.surfaces.pageThreats.available, true);
    assert.equal(doc.surfaces.pageThreats.count, 2);
    assert.equal(doc.schema, SCHEMA_VERSION);

    // Nada de lo que el detector nunca debe recoger puede aparecer en el JSON.
    const raw = JSON.stringify(doc);
    for (const forbidden of ['pageHtml', 'innerHTML', 'screenshot', 'typedValue', 'pageTitle', 'textContent', 'data:image']) {
      assert.ok(!raw.includes(forbidden), `el export contiene \`${forbidden}\``);
    }
    // Ni rutas, ni query strings, ni fragmentos: solo hostnames.
    for (const subject of finding.subjects) {
      assert.match(subject, /^[a-z0-9.-]+$/, `el sujeto \`${subject}\` no es un hostname pelado`);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Invariantes del motor y de su copia
// ─────────────────────────────────────────────────────────────────────────────

describe('normalizacion de hostnames', () => {
  test('minusculas, sin puerto, sin punto final, sin credenciales y sin ruta', () => {
    assert.equal(normalizeHostname('  Accounts.Google.COM.  '), 'accounts.google.com');
    assert.equal(normalizeHostname('https://user:pass@ejemplo.com:8443/login?x=1#y'), 'ejemplo.com');
    assert.equal(normalizeHostname('ejemplo.com:443'), 'ejemplo.com');
  });

  test('IDN se convierte a su forma ASCII con el URL del entorno', () => {
    assert.equal(normalizeHostname('gοοgle.com'), 'xn--ggle-0nda.com');
    assert.equal(toUnicodeHost('xn--ggle-0nda.com'), 'gοοgle.com');
  });

  test('lo que no es un hostname plausible devuelve cadena vacia', () => {
    for (const bad of ['', 'sin-punto', '   ', '.', '..', 'a b.com', null, undefined, 42]) {
      assert.equal(normalizeHostname(bad), '', `deberia rechazar ${String(bad)}`);
    }
  });

  test('hostMatches acepta el dominio y sus subdominios, no un sufijo casual', () => {
    assert.ok(hostMatches('accounts.google.com', 'google.com'));
    assert.ok(hostMatches('google.com', 'google.com'));
    assert.ok(!hostMatches('notgoogle.com', 'google.com'));
    assert.ok(!hostMatches('google.com.evil.net', 'google.com'));
  });

  test('isSameSite no usa la regla simplista de las dos ultimas etiquetas', () => {
    assert.ok(isSameSite('app.example.com', 'example.com'));
    assert.ok(isSameSite('accounts.google.com', 'mail.google.com'), 'mismo grupo protegido');
    assert.ok(!isSameSite('uno.github.io', 'dos.github.io'), 'dos usuarios distintos NO son el mismo sitio');
  });
});

describe('homografos y plegado de confusables', () => {
  test('el plegado reduce cirilico, griego y digitos a su forma latina', () => {
    assert.equal(foldConfusables('gооgle'), 'google');
    assert.equal(foldConfusables('paypa1'), 'paypal');
    assert.equal(foldConfusables('MICROS0FT'), 'microsoft');
  });

  test('detecta la mezcla de alfabetos dentro de una misma etiqueta', () => {
    assert.ok(hasMixedScripts('gооgle.com'), 'latino + cirilico en la misma etiqueta');
    assert.ok(!hasMixedScripts('google.com'));
    assert.ok(!hasMixedScripts('сайт.рф'), 'un dominio cirilico entero no mezcla nada');
  });

  test('punycodeDecodeLabel rechaza lo que no es Punycode valido', () => {
    assert.equal(punycodeDecodeLabel('google'), null);
    assert.equal(punycodeDecodeLabel('xn--'), null);
    assert.equal(punycodeDecodeLabel(''), null);
    assert.equal(punycodeDecodeLabel('xn--!!!'), null);
  });
});

describe('retencion', () => {
  test('los eventos caducados desaparecen solos', () => {
    const now = Date.parse('2026-08-20T12:00:00.000Z');
    const events = [
      { observedAt: '2026-08-20T11:00:00.000Z' },
      { observedAt: '2026-08-18T11:00:00.000Z' },
      { observedAt: 'no es una fecha' },
    ];
    assert.equal(prunePageThreatEvents(events, 24, now).length, 1);
    assert.equal(prunePageThreatEvents(events, 24 * 7, now).length, 2);
  });
});

describe('coherencia del motor y de su copia en la extension', () => {
  const source = readFileSync(fileURLToPath(new URL('../core/page_guard_engine.js', import.meta.url)), 'utf8');
  const copy = readFileSync(fileURLToPath(new URL('../extension/page_guard_engine.js', import.meta.url)), 'utf8');

  test('la copia de la extension contiene la fuente sin una sola diferencia', () => {
    // La copia solo añade la cabecera de "archivo generado". Si alguien edita
    // la copia a mano, el panel y la advertencia del navegador dejarian de
    // decir lo mismo — y eso no puede pasar en silencio.
    assert.ok(copy.endsWith(source.replace(/\r\n/g, '\n')), 'extension/page_guard_engine.js esta desincronizado: corre `node scripts/sync-page-guard.mjs`');
    assert.match(copy, /ARCHIVO GENERADO — NO EDITAR A MANO/);
  });

  test('la lista de dominios protegidos es la MISMA en las dos', () => {
    const hostsOf = (text) => [...text.matchAll(/hosts: Object\.freeze\(\[([^\]]*)\]/g)].map((m) => m[1].trim()).join('|');
    assert.equal(hostsOf(copy), hostsOf(source));
    assert.ok(PROTECTED_DOMAIN_GROUPS.length >= 7);
  });

  test('cada señal conocida tiene peso y familia declarados', () => {
    for (const signal of PAGE_GUARD_SIGNALS) {
      assert.ok(Number.isInteger(PAGE_GUARD_WEIGHTS[signal]), `${signal} sin peso`);
    }
    assert.equal(Object.keys(PAGE_GUARD_WEIGHTS).length, PAGE_GUARD_SIGNALS.length);
  });

  test('los grupos protegidos guardan hostnames, nunca URLs', () => {
    for (const group of PROTECTED_DOMAIN_GROUPS) {
      for (const host of group.hosts) {
        assert.equal(normalizeHostname(host), host, `${host} no es un hostname normalizado`);
        assert.ok(!host.includes('/'), `${host} parece una URL`);
      }
      for (const brand of group.brands) {
        assert.ok(brand.length >= 5, `la marca \`${brand}\` es demasiado corta para comparacion difusa`);
      }
    }
  });
});
