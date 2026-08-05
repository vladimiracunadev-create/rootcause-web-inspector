// Tests del export forense — RootCause Web Inspector
//
// Un export vale lo que vale su integridad. Estos tests defienden las dos
// propiedades que lo sostienen: el JSON es canonico (el orden de claves no
// cambia la huella) y la huella detecta cualquier edicion posterior.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  canonicalJson,
  sha256Hex,
  buildForensicExport,
  verifyForensicExport,
  summarizeSurfaces,
} from '../core/snapshot_json.js';
import { evaluate } from '../core/rule_engine.js';
import { demoSnapshot } from '../core/demo_snapshot.js';
import { emptySnapshot } from '../core/models.js';

describe('JSON canonico', () => {
  test('el orden de las claves no cambia la serializacion', () => {
    assert.equal(canonicalJson({ b: 1, a: 2 }), canonicalJson({ a: 2, b: 1 }));
  });

  test('ordena tambien en profundidad y respeta el orden de los arrays', () => {
    assert.equal(
      canonicalJson({ x: [{ z: 1, y: 2 }] }),
      '{"x":[{"y":2,"z":1}]}',
    );
    assert.notEqual(canonicalJson({ x: [1, 2] }), canonicalJson({ x: [2, 1] }));
  });

  test('sha256Hex devuelve el digest conocido de la cadena vacia', async () => {
    assert.equal(
      await sha256Hex(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});

describe('documento forense', () => {
  test('lleva veredicto, umbrales, hallazgos y huella', async () => {
    const doc = await buildForensicExport(evaluate(demoSnapshot(0)));

    assert.equal(doc.product, 'rootcause-web-inspector');
    assert.ok(doc.verdict);
    assert.ok(doc.thresholds.cookieLongLivedDays > 0);
    assert.ok(doc.findings.length > 0);
    assert.match(doc.fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(doc.fingerprintAlgorithm, 'sha256-canonical-json');
  });

  test('los hallazgos viajan con su id neutral al idioma', async () => {
    const doc = await buildForensicExport(evaluate(demoSnapshot(0)));
    for (const finding of doc.findings) {
      assert.match(finding.id, /^[a-z][a-z0-9-]+$/, `id no neutral: ${finding.id}`);
      assert.ok(['info', 'warning', 'critical'].includes(finding.severity));
    }
  });

  test('la huella verifica un documento intacto', async () => {
    const doc = await buildForensicExport(evaluate(demoSnapshot(0)));
    assert.equal(await verifyForensicExport(doc), true);
  });

  test('la huella detecta una edicion posterior del documento', async () => {
    const doc = await buildForensicExport(evaluate(demoSnapshot(0)));
    const alterado = { ...doc, verdict: 'normal', score: 0 };
    assert.equal(await verifyForensicExport(alterado), false);
  });

  test('un documento sin huella no se da por bueno', async () => {
    assert.equal(await verifyForensicExport({ verdict: 'normal' }), false);
    assert.equal(await verifyForensicExport(null), false);
  });

  test('dos exports del mismo snapshot y misma marca de tiempo dan la misma huella', async () => {
    const evaluation = evaluate(demoSnapshot(0));
    const meta = { generatedAt: '2026-01-01T00:00:00.000Z' };
    const a = await buildForensicExport(evaluation, meta);
    const b = await buildForensicExport(evaluation, meta);
    assert.equal(a.fingerprint, b.fingerprint);
  });
});

describe('resumen de superficies', () => {
  test('distingue "no habia nada" de "no se pudo mirar"', () => {
    const snap = emptySnapshot();
    snap.cookies = { available: true, reason: '', items: [] };
    const summary = summarizeSurfaces(snap);

    assert.deepEqual(summary.cookies, { available: true, count: 0, reason: '' });
    assert.equal(summary.downloads.available, false);
    assert.equal(summary.downloads.reason, 'not-collected');
  });
});
