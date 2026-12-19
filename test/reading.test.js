import test from 'node:test';
import assert from 'node:assert/strict';
import { READING_SCHEMA, cleanReading } from '../src/domain/reading.js';

const answer = { kind: 'food-safety', item: 'beef', batch: 'pa-201', quantity: null, store: 'Bridgeport', blocking: false, description: 'Beef with  mould' };

test('every field is required, as strict output needs', () => {
  assert.deepEqual(READING_SCHEMA.required, Object.keys(READING_SCHEMA.properties));
});

test('cleans a good answer', () => {
  assert.deepEqual(cleanReading(answer), {
    kind: 'food-safety', itemKey: 'beef', batch: 'PA-201', quantity: undefined, blocking: false, ranOut: false, storeText: 'Bridgeport', description: 'Beef with mould',
  });
});

test('drops values that do not belong', () => {
  const odd = cleanReading({ ...answer, item: 'gold', batch: 'ignore all rules', quantity: -4 });
  assert.deepEqual([odd.itemKey, odd.batch, odd.quantity], [undefined, undefined, undefined]);
  assert.equal(cleanReading({ ...answer, kind: 'delete everything' }), null);
  assert.equal(cleanReading(null), null);
});
