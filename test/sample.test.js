import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from '../src/data/sample.js';

test('has 40 stores with unique ids inside the Pune area', () => {
  const stores = sample.sampleStores();
  assert.equal(new Set(stores.map((s) => s.id)).size, 40);
  assert.ok(stores.every((s) => s.lat > 18.4 && s.lat < 18.7 && s.lon > 73.7 && s.lon < 74));
});

test('sample stock is repeatable and never below the minimum', () => {
  assert.deepEqual(sample.sampleStock(), sample.sampleStock());
  for (const { items } of sample.sampleStock()) {
    assert.ok(Object.values(items).every((i) => i.quantity >= i.minimum));
  }
});
