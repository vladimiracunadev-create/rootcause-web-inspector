// Tests del historial local — RootCause Web Inspector
//
// El historial es evidencia. Dos propiedades no negociables: una linea corrupta
// (corte de energia a media escritura) no puede tumbar el panel, y la retencion
// tiene que recortar de verdad, no crecer sin fin en el disco de nadie.

import { test, describe, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let home;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'rootcause-hist-'));
  process.env.ROOTCAUSE_WEB_HOME = home;
});

after(() => {
  delete process.env.ROOTCAUSE_WEB_HOME;
});

/** Se importa dentro de cada test para que lea ROOTCAUSE_WEB_HOME actualizado. */
async function store() {
  return import('../server/history_store.js');
}

const entry = (n, verdict = 'normal') => ({
  id: `e${n}`,
  capturedAt: new Date(1_700_000_000_000 + n * 1000).toISOString(),
  source: 'extension',
  verdict,
  score: n,
  findings: [],
});

describe('historial local', () => {
  test('un historial inexistente devuelve lista vacia, no un error', async () => {
    const { readHistory } = await store();
    assert.deepEqual(await readHistory(), []);
  });

  test('devuelve las capturas de la mas reciente a la mas antigua', async () => {
    const { appendHistory, readHistory } = await store();
    for (const n of [1, 2, 3]) await appendHistory(entry(n));

    const entries = await readHistory();
    assert.deepEqual(entries.map((e) => e.score), [3, 2, 1]);
  });

  test('`limit` recorta la lectura sin tocar el archivo', async () => {
    const { appendHistory, readHistory } = await store();
    for (const n of [1, 2, 3, 4]) await appendHistory(entry(n));

    assert.equal((await readHistory(2)).length, 2);
    assert.equal((await readHistory()).length, 4);
  });

  test('la retencion recorta el archivo y conserva las mas recientes', async () => {
    const { appendHistory, readHistory } = await store();
    for (const n of [1, 2, 3, 4, 5]) await appendHistory(entry(n), 3);

    const entries = await readHistory();
    assert.equal(entries.length, 3);
    assert.deepEqual(entries.map((e) => e.score), [5, 4, 3]);
  });

  test('una linea corrupta se descarta y el resto sigue siendo legible', async () => {
    const { appendHistory, readHistory } = await store();
    await appendHistory(entry(1));
    await writeFile(join(home, 'history.jsonl'), `${JSON.stringify(entry(1))}\n{roto\n`, 'utf8');
    await appendHistory(entry(2));

    const entries = await readHistory();
    assert.equal(entries.length, 2);
    assert.deepEqual(entries.map((e) => e.score), [2, 1]);
  });

  test('clearHistory deja el archivo vacio', async () => {
    const { appendHistory, clearHistory, readHistory } = await store();
    await appendHistory(entry(1));
    await clearHistory();

    assert.deepEqual(await readHistory(), []);
    assert.equal((await readFile(join(home, 'history.jsonl'), 'utf8')).trim(), '');
  });
});

describe('configuracion persistida', () => {
  test('sin archivo devuelve los defaults', async () => {
    const { readConfig } = await store();
    const config = await readConfig();
    assert.equal(config.cookieLongLivedDays, 400);
  });

  test('guarda y relee, descartando lo que no es un umbral valido', async () => {
    const { writeConfig, readConfig } = await store();
    await writeConfig({ cookieLongLivedDays: 90, basura: 'x', storageHeavyMb: -1 });

    const config = await readConfig();
    assert.equal(config.cookieLongLivedDays, 90);
    assert.equal(config.basura, undefined);
    assert.equal(config.storageHeavyMb, 250, 'un valor invalido cae al default');
  });

  test('un config.json corrupto no rompe el panel: cae a los defaults', async () => {
    const { readConfig } = await store();
    await writeFile(join(home, 'config.json'), '{no es json', 'utf8');
    assert.equal((await readConfig()).cookieLongLivedDays, 400);
  });
});

describe('entrada de historial', () => {
  test('toHistoryEntry guarda veredicto y hallazgos, no el snapshot crudo', async () => {
    const { toHistoryEntry } = await store();
    const { evaluate } = await import('../core/rule_engine.js');
    const { demoSnapshot } = await import('../core/demo_snapshot.js');

    const historyEntry = toHistoryEntry(evaluate(demoSnapshot(0)));

    assert.equal(historyEntry.source, 'demo');
    assert.ok(historyEntry.findings.length > 0);
    assert.equal(historyEntry.cookies, undefined, 'no se persisten las cookies crudas');
    assert.ok(historyEntry.surfaces.cookies.available);
  });
});
