import test from 'node:test';
import assert from 'node:assert/strict';
import * as inventory from '../src/domain/inventory.js';

const entry = (over = {}) => ({ quantity: 10, minimum: 3, reserved: 0, batch: null, ...over });

test('spare quantity keeps the minimum and reservations', () => {
  assert.equal(inventory.spareQuantity(entry()), 7);
  assert.equal(inventory.spareQuantity(entry({ reserved: 5 })), 2);
  assert.equal(inventory.spareQuantity(entry({ quantity: 2 })), 0);
  assert.equal(inventory.spareQuantity(undefined), 0);
});
