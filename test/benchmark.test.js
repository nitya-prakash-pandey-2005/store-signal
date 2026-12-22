// The benchmark in the README: Store Signal against two simple "nearest store" rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { benchmark, harmsOf } from '../scripts/benchmark.mjs';

const { runs, withHold, result } = benchmark();
const A = result['Simple rule A: nearest store with any'];
const B = result['Simple rule B: nearest store with enough'];
const S = result['Store Signal'];

test('Store Signal makes no harmful pick in 1,000 requests', () => {
  assert.equal(runs, 1000);
  assert.equal(S.harmful, 0);
  assert.equal(S.noStore, 0);
});

test('the simple rules do, with the numbers the README shows', () => {
  assert.equal(withHold, 500);
  assert.deepEqual([A.harmful, B.harmful], [672, 642]);
  assert.deepEqual([A.byHarm['unsafe-batch'], B.byHarm['unsafe-batch']], [125, 132]);
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  for (const n of ['672', '642', '125', '132']) assert.match(readme, new RegExp(`\\b${n}\\b`));
});

test('the harm tests are not the app rules: they catch a bad pick on their own', () => {
  const run = {
    request: { itemKey: 'beef', quantity: 5, declinedBy: ['S2'] },
    stores: [{ id: 'S1', open: true }, { id: 'S2', open: false }],
    stockByStore: { S1: { items: { beef: { quantity: 8, minimum: 6, reserved: 0, batch: 'BE-203' } } }, S2: { items: { beef: { quantity: 3, minimum: 0, batch: 'BE-201' } } } },
    holds: [{ itemKey: 'beef', storeIds: [], batch: 'BE-203' }],
  };
  assert.deepEqual(harmsOf(run, 'S1', 5), ['unsafe-batch', 'below-minimum']);
  assert.deepEqual(harmsOf(run, 'S2', 5), ['closed', 'said-no', 'below-minimum', 'not-enough']);
});
