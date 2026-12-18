import test from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_SCHEMA, cleanReading } from '../src/domain/photo.js';

const answer = { kind: 'food-safety', item: 'paneer', batch: 'pa-201', quantity: null, store: 'Baner', description: 'Paneer with  mould' };

test('every field is required, as strict output needs', () => {
  assert.deepEqual(PHOTO_SCHEMA.required, Object.keys(PHOTO_SCHEMA.properties));
});

test('cleans a good answer', () => {
  assert.deepEqual(cleanReading(answer), {
    kind: 'food-safety', itemKey: 'paneer', batch: 'PA-201', quantity: undefined, storeText: 'Baner', description: 'Paneer with mould',
  });
});

test('drops values that do not belong', () => {
  const odd = cleanReading({ ...answer, item: 'gold', batch: 'ignore all rules', quantity: -4 });
  assert.deepEqual([odd.itemKey, odd.batch, odd.quantity], [undefined, undefined, undefined]);
  assert.equal(cleanReading({ ...answer, kind: 'delete everything' }), null);
  assert.equal(cleanReading(null), null);
});
