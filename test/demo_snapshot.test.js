// Tests del snapshot de demostracion — RootCause Web Inspector
//
// La demo es lo primero que ve cualquiera al abrir el panel: si no ejercita
// las reglas, el producto se presenta a si mismo peor de lo que es. Y si
// alguna vez deja de estar marcada como demo, seria un dato falso presentado
// como real — el unico fallo verdaderamente grave que puede tener.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { demoSnapshot } from '../core/demo_snapshot.js';
import { evaluate } from '../core/rule_engine.js';
import { SURFACES } from '../core/models.js';

describe('snapshot de demostracion', () => {
  test('esta marcado como demo: nunca puede confundirse con datos reales', () => {
    assert.equal(demoSnapshot().source, 'demo');
  });

  test('trae todas las superficies del modelo disponibles', () => {
    const snap = demoSnapshot();
    for (const surface of SURFACES) {
      assert.equal(snap[surface].available, true, `${surface} deberia estar disponible`);
      assert.ok(Array.isArray(snap[surface].items));
    }
  });

  test('no emite surface-unavailable: la demo muestra un diagnostico completo', () => {
    const ids = evaluate(demoSnapshot()).findings.map((f) => f.id);
    assert.ok(!ids.includes('surface-unavailable'));
  });

  test('ejercita al menos diez familias de regla distintas', () => {
    const ids = new Set(evaluate(demoSnapshot()).findings.map((f) => f.id));
    assert.ok(ids.size >= 10, `solo dispara ${ids.size} reglas: ${[...ids].join(', ')}`);
  });

  test('da un veredicto critico: un panel de demostracion en verde no enseña nada', () => {
    assert.equal(evaluate(demoSnapshot()).verdict, 'critical');
  });

  test('las descargas caen siempre dentro de la ventana de observacion', () => {
    // Se genera relativo a "ahora", asi que esto vale hoy y dentro de un año.
    const ids = evaluate(demoSnapshot()).findings.map((f) => f.id);
    assert.ok(ids.includes('download-executable'));
    assert.ok(ids.includes('download-insecure-origin'));
  });

  test('ejercita los dos tipos de deteccion de Browser Guard', () => {
    // Si la demo no enseña Browser Guard, la funcion mas nueva del producto es
    // invisible para quien evalua el panel antes de instalar nada.
    const ids = evaluate(demoSnapshot()).findings.map((f) => f.id);
    assert.ok(ids.includes('browser-in-browser-suspected'));
    assert.ok(ids.includes('phishing-lookalike-domain'));
  });

  test('los eventos de Browser Guard no llevan contenido de pagina', () => {
    const permitido = new Set([
      'eventId', 'observedAt', 'kind', 'actualHost', 'claimedHosts', 'signals',
      'score', 'confidence', 'imitatedGroup', 'detector', 'geometry', 'counts',
    ]);
    for (const event of demoSnapshot().pageThreats.items) {
      for (const key of Object.keys(event)) {
        assert.ok(permitido.has(key), `la demo enseña una clave no permitida: ${key}`);
      }
    }
  });

  test('es determinista para un mismo instante', () => {
    assert.deepEqual(demoSnapshot(1_700_000_000_000), demoSnapshot(1_700_000_000_000));
  });
});
