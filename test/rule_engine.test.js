// Tests del motor de reglas — RootCause Web Inspector
//
// El motor es JS puro: se prueba entero sin navegador, sin extension y sin
// servidor. Cada test construye el snapshot MINIMO que dispara una regla, para
// que cuando falle se sepa exactamente cual se rompio.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluate,
  extensionRiskScore,
  isTrackerDomain,
  isExecutableFile,
  domainMatches,
  cleanDomain,
  mailProviderFor,
} from '../core/rule_engine.js';
import { SEVERITY, VERDICT, emptySnapshot, SURFACES } from '../core/models.js';

/** Snapshot con todas las superficies disponibles y vacias. */
function baseSnapshot(overrides = {}) {
  const snap = emptySnapshot();
  // Se recorre SURFACES, no una lista copiada: cuando el modelo gana una
  // superficie, este helper la incluye solo y los tests no mienten diciendo
  // que el snapshot estaba completo.
  for (const key of SURFACES) {
    snap[key] = { available: true, reason: '', items: [] };
  }
  snap.browser.thirdPartyCookies = 'blocked';
  return { ...snap, ...overrides };
}

const idsOf = (result) => result.findings.map((f) => f.id);
const find = (result, id) => result.findings.find((f) => f.id === id);

// ── utilidades de dominio ────────────────────────────────────────────────────

describe('utilidades de dominio', () => {
  test('cleanDomain quita el punto inicial de las cookies', () => {
    assert.equal(cleanDomain('.github.com'), 'github.com');
    assert.equal(cleanDomain('GitHub.com'), 'github.com');
  });

  test('domainMatches acepta el dominio y sus subdominios, no un sufijo casual', () => {
    assert.ok(domainMatches('mail.google.com', 'google.com'));
    assert.ok(domainMatches('google.com', 'google.com'));
    assert.ok(!domainMatches('notgoogle.com', 'google.com'));
    assert.ok(!domainMatches('google.com.evil.net', 'google.com'));
  });

  test('isTrackerDomain reconoce rastreadores conocidos y no marca sitios normales', () => {
    assert.ok(isTrackerDomain('.doubleclick.net'));
    assert.ok(isTrackerDomain('stats.google-analytics.com'));
    assert.ok(!isTrackerDomain('github.com'));
  });

  test('mailProviderFor identifica el proveedor por dominio', () => {
    assert.equal(mailProviderFor('mail.google.com')?.id, 'gmail');
    assert.equal(mailProviderFor('outlook.live.com')?.id, 'outlook');
    assert.equal(mailProviderFor('example.com'), null);
  });

  test('isExecutableFile mira la extension real, tambien en rutas Windows', () => {
    assert.ok(isExecutableFile('C:\\Users\\x\\Downloads\\setup.exe'));
    assert.ok(isExecutableFile('/home/x/script.ps1'));
    assert.ok(!isExecutableFile('informe.pdf'));
    assert.ok(!isExecutableFile('sin-extension'));
  });
});

// ── puntaje de extensiones ───────────────────────────────────────────────────

describe('extensionRiskScore', () => {
  test('suma el peso de cada permiso peligroso y se satura en 100', () => {
    const { score, matched } = extensionRiskScore({
      permissions: ['cookies', 'webRequest', 'debugger', 'proxy', 'history', 'management'],
      hostPermissions: ['<all_urls>'],
    });
    assert.equal(score, 100);
    assert.ok(matched.includes('<all_urls>'));
    assert.ok(matched.includes('cookies'));
  });

  test('trata los patrones de host equivalentes a <all_urls> como tales', () => {
    assert.equal(extensionRiskScore({ hostPermissions: ['*://*/*'] }).score, 30);
    assert.equal(extensionRiskScore({ hostPermissions: ['https://*/*'] }).score, 30);
  });

  test('una extension sin permisos peligrosos puntua cero', () => {
    assert.equal(extensionRiskScore({ permissions: ['storage', 'contextMenus'] }).score, 0);
  });
});

// ── cookies ──────────────────────────────────────────────────────────────────

describe('reglas de cookies', () => {
  test('cookie-insecure es advertencia en un sitio normal', () => {
    const result = evaluate(baseSnapshot({
      cookies: { available: true, reason: '', items: [{ domain: 'foro.example', name: 'sid', secure: false, session: true, expiresDays: 0 }] },
    }));
    assert.equal(find(result, 'cookie-insecure').severity, SEVERITY.WARNING);
  });

  test('cookie-insecure escala a critico si la cookie es de un proveedor de correo', () => {
    const result = evaluate(baseSnapshot({
      cookies: { available: true, reason: '', items: [{ domain: 'outlook.live.com', name: 'x', secure: false, session: true, expiresDays: 0 }] },
    }));
    assert.equal(find(result, 'cookie-insecure').severity, SEVERITY.CRITICAL);
    assert.equal(result.verdict, VERDICT.CRITICAL);
  });

  test('las cookies de localhost no se juzgan: son tu propio entorno de desarrollo', () => {
    const result = evaluate(baseSnapshot({
      cookies: { available: true, reason: '', items: [{ domain: 'localhost', name: 'dev', secure: false, session: true, expiresDays: 0 }] },
    }));
    assert.ok(!idsOf(result).includes('cookie-insecure'));
  });

  test('cookie-tracker respeta los umbrales configurados', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({
      domain: '.doubleclick.net', name: `t${i}`, secure: true, session: false, expiresDays: 30,
    }));
    const snap = baseSnapshot({ cookies: { available: true, reason: '', items } });

    assert.equal(find(evaluate(snap), 'cookie-tracker').severity, SEVERITY.INFO);
    assert.equal(find(evaluate(snap, { cookieThirdPartyWarning: 10, cookieThirdPartyCritical: 20 }), 'cookie-tracker').severity, SEVERITY.WARNING);
    assert.equal(find(evaluate(snap, { cookieThirdPartyWarning: 5, cookieThirdPartyCritical: 10 }), 'cookie-tracker').severity, SEVERITY.CRITICAL);
  });

  test('cookie-longlived usa el umbral en dias y reporta el maximo', () => {
    const result = evaluate(baseSnapshot({
      cookies: {
        available: true,
        reason: '',
        items: [
          { domain: 'a.example', name: 'x', secure: true, session: false, expiresDays: 500 },
          { domain: 'b.example', name: 'y', secure: true, session: false, expiresDays: 10 },
        ],
      },
    }));
    const finding = find(result, 'cookie-longlived');
    assert.equal(finding.evidence.count, 1);
    assert.equal(finding.evidence.maxDays, 500);
  });
});

// ── correo ───────────────────────────────────────────────────────────────────

describe('reglas de sesiones de correo', () => {
  test('mail-session-open es informativo: tener sesion abierta no es una falta', () => {
    const result = evaluate(baseSnapshot({
      mailSessions: { available: true, reason: '', items: [{ provider: 'gmail', label: 'Gmail', active: true, cookieCount: 9, secureCookies: 9, insecureCookies: 0 }] },
    }));
    assert.equal(find(result, 'mail-session-open').severity, SEVERITY.INFO);
    assert.equal(result.verdict, VERDICT.NORMAL);
  });

  test('mail-session-insecure es critico: el correo es la llave del resto', () => {
    const result = evaluate(baseSnapshot({
      mailSessions: { available: true, reason: '', items: [{ provider: 'gmail', label: 'Gmail', active: true, cookieCount: 9, secureCookies: 7, insecureCookies: 2 }] },
    }));
    assert.equal(find(result, 'mail-session-insecure').severity, SEVERITY.CRITICAL);
  });

  test('una sesion cerrada no genera ningun hallazgo de correo', () => {
    const result = evaluate(baseSnapshot({
      mailSessions: { available: true, reason: '', items: [{ provider: 'proton', label: 'Proton', active: false, cookieCount: 0, secureCookies: 0, insecureCookies: 0 }] },
    }));
    assert.ok(!idsOf(result).some((id) => id.startsWith('mail-')));
  });
});

// ── extensiones ──────────────────────────────────────────────────────────────

describe('reglas de extensiones', () => {
  const risky = {
    id: 'x', name: 'Cupones', enabled: true, installType: 'normal',
    permissions: ['cookies', 'history', 'tabs'], hostPermissions: ['<all_urls>'],
  };

  test('extension-risky escala a critico segun el peor puntaje', () => {
    const result = evaluate(baseSnapshot({ extensions: { available: true, reason: '', items: [risky] } }));
    assert.equal(find(result, 'extension-risky').severity, SEVERITY.CRITICAL);
  });

  test('extension-sideloaded marca lo instalado fuera de la tienda', () => {
    const result = evaluate(baseSnapshot({
      extensions: { available: true, reason: '', items: [{ ...risky, installType: 'sideload' }] },
    }));
    assert.equal(find(result, 'extension-sideloaded').severity, SEVERITY.CRITICAL);
  });

  test('una extension desactivada no cuenta: no puede hacer nada', () => {
    const result = evaluate(baseSnapshot({
      extensions: { available: true, reason: '', items: [{ ...risky, enabled: false }] },
    }));
    assert.ok(!idsOf(result).includes('extension-risky'));
  });

  test('el propio colector queda fuera de la regla pero sigue en el snapshot', () => {
    const snapshot = baseSnapshot({
      extensions: { available: true, reason: '', items: [{ ...risky, isSelf: true }] },
    });
    const result = evaluate(snapshot);
    assert.ok(!idsOf(result).includes('extension-risky'));
    assert.equal(result.snapshot.extensions.items.length, 1, 'sigue visible en la pestaña Extensiones');
  });
});

// ── descargas ────────────────────────────────────────────────────────────────

describe('reglas de descargas', () => {
  const recent = new Date().toISOString();

  test('download-executable es advertencia con pocos y critico al pasar el umbral', () => {
    const one = evaluate(baseSnapshot({
      downloads: { available: true, reason: '', items: [{ filename: 'setup.exe', url: 'https://a.example/setup.exe', startTime: recent }] },
    }));
    assert.equal(find(one, 'download-executable').severity, SEVERITY.WARNING);

    const many = evaluate(baseSnapshot({
      downloads: {
        available: true,
        reason: '',
        items: Array.from({ length: 6 }, (_, i) => ({ filename: `s${i}.exe`, url: 'https://a.example/x.exe', startTime: recent })),
      },
    }));
    assert.equal(find(many, 'download-executable').severity, SEVERITY.CRITICAL);
  });

  test('una descarga fuera de la ventana de observacion no cuenta', () => {
    const old = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
    const result = evaluate(baseSnapshot({
      downloads: { available: true, reason: '', items: [{ filename: 'viejo.exe', url: 'https://a.example/x.exe', startTime: old }] },
    }));
    assert.ok(!idsOf(result).includes('download-executable'));
  });

  test('download-insecure-origin es critico si lo descargado por HTTP es ejecutable', () => {
    const result = evaluate(baseSnapshot({
      downloads: { available: true, reason: '', items: [{ filename: 'driver.msi', url: 'http://mirror.example/driver.msi', startTime: recent }] },
    }));
    assert.equal(find(result, 'download-insecure-origin').severity, SEVERITY.CRITICAL);
  });
});

// ── permisos, almacenamiento y navegador ─────────────────────────────────────

describe('permisos de sitio, almacenamiento y variables del navegador', () => {
  test('los sensores concedidos avisan; las notificaciones solo informan', () => {
    const result = evaluate(baseSnapshot({
      sitePermissions: {
        available: true,
        reason: '',
        items: [
          { origin: 'https://a.example', permission: 'camera', state: 'allow' },
          { origin: 'https://b.example', permission: 'notifications', state: 'allow' },
          { origin: 'https://c.example', permission: 'microphone', state: 'block' },
        ],
      },
    }));
    assert.equal(find(result, 'site-permission-dangerous').severity, SEVERITY.WARNING);
    assert.equal(find(result, 'site-permission-notifications').severity, SEVERITY.INFO);
    assert.equal(find(result, 'site-permission-dangerous').evidence.count, 1, 'un permiso bloqueado no cuenta');
  });

  test('storage-heavy-origin respeta el umbral en MB', () => {
    const snap = baseSnapshot({
      storage: { available: true, reason: '', items: [{ origin: 'https://a.example', bytes: 300 * 1024 * 1024 }] },
    });
    assert.ok(idsOf(evaluate(snap)).includes('storage-heavy-origin'));
    assert.ok(!idsOf(evaluate(snap, { storageHeavyMb: 1000 })).includes('storage-heavy-origin'));
  });

  test('browser-surface-exposed avisa cuando las cookies de terceros estan permitidas', () => {
    const snap = baseSnapshot();
    snap.browser.thirdPartyCookies = 'allowed';
    assert.equal(find(evaluate(snap), 'browser-surface-exposed').severity, SEVERITY.WARNING);
  });

  test('un `thirdPartyCookies` desconocido no inventa un hallazgo', () => {
    const snap = baseSnapshot();
    snap.browser.thirdPartyCookies = 'unknown';
    assert.ok(!idsOf(evaluate(snap)).includes('browser-surface-exposed'));
  });
});

// ── honestidad del diagnostico ───────────────────────────────────────────────

describe('cobertura y honestidad', () => {
  test('un snapshot sin superficies emite surface-unavailable con todas ellas', () => {
    const result = evaluate(emptySnapshot());
    const finding = find(result, 'surface-unavailable');
    assert.equal(finding.evidence.count, SURFACES.length);
    assert.equal(finding.severity, SEVERITY.INFO);
  });

  test('un snapshot completo y limpio no emite surface-unavailable', () => {
    assert.ok(!idsOf(evaluate(baseSnapshot())).includes('surface-unavailable'));
  });

  test('una superficie ausente NO se trata como vacia: normalizar no puede apagar reglas', () => {
    // Un emisor malicioso podria omitir `cookies` esperando un verde limpio.
    const result = evaluate({ schema: 1, source: 'sospechoso' });
    assert.ok(idsOf(result).includes('surface-unavailable'));
    assert.equal(result.snapshot.cookies.available, false);
  });

  test('los hallazgos salen ordenados por severidad descendente', () => {
    const snap = baseSnapshot({
      cookies: { available: true, reason: '', items: [{ domain: 'outlook.live.com', name: 'x', secure: false, session: true, expiresDays: 0 }] },
      sitePermissions: { available: true, reason: '', items: [{ origin: 'https://a.example', permission: 'notifications', state: 'allow' }] },
    });
    const severities = evaluate(snap).findings.map((f) => f.severity);
    const rank = { critical: 2, warning: 1, info: 0 };
    for (let i = 1; i < severities.length; i += 1) {
      assert.ok(rank[severities[i - 1]] >= rank[severities[i]], 'orden descendente por severidad');
    }
  });

  test('el veredicto es el maximo de severidad y el puntaje es acumulativo', () => {
    const snap = baseSnapshot({
      cookies: { available: true, reason: '', items: [{ domain: 'foro.example', name: 'a', secure: false, session: true, expiresDays: 0 }] },
    });
    const result = evaluate(snap);
    assert.equal(result.verdict, VERDICT.WARNING);
    assert.equal(result.score, 10);
  });

  test('un snapshot completo y sin problemas da verde y cero hallazgos', () => {
    const result = evaluate(baseSnapshot());
    assert.equal(result.verdict, VERDICT.NORMAL);
    assert.equal(result.findings.length, 0);
    assert.equal(result.score, 0);
  });
});
