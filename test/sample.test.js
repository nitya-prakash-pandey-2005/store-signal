import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from '../src/data/sample.js';

test('has 120 outlets with unique ids around Chicago', () => {
  const stores = sample.sampleStores();
  assert.equal(new Set(stores.map((s) => s.id)).size, 120);
  assert.ok(stores.every((s) => s.lat > 41.5 && s.lat < 42.2 && s.lon > -88.4 && s.lon < -87.5));
});

test('sample stock is repeatable and never below the minimum', () => {
  assert.deepEqual(sample.sampleStock(), sample.sampleStock());
  for (const { items } of sample.sampleStock()) {
    assert.ok(Object.values(items).every((i) => i.quantity >= i.minimum));
  }
});
