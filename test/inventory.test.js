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

const stock = (over) => ({ storeId: 'a', version: 1, items: { paneer: entry(over) } });

test('reserving twice cannot promise the same stock', () => {
  const held = inventory.reserve(stock(), 'paneer', 5);
  assert.equal(held.items.paneer.reserved, 5);
  assert.throws(() => inventory.reserve(held, 'paneer', 5), { code: 'CONFLICT' });
});

test('releasing a hold makes the stock spare again', () => {
  const held = inventory.reserve(stock(), 'paneer', 5);
  assert.equal(inventory.spareQuantity(inventory.release(held, 'paneer', 5).items.paneer), 7);
});

test('dispatch lowers the quantity and clears the hold', () => {
  const sent = inventory.dispatch(inventory.reserve(stock(), 'paneer', 5), 'paneer', 5);
  assert.deepEqual([sent.items.paneer.quantity, sent.items.paneer.reserved], [5, 0]);
});

test('receiving remembers every batch on the shelf', () => {
  const mixed = inventory.receive(stock({ batch: 'P1' }), 'paneer', 2, 'P2').items.paneer;
  assert.equal(mixed.quantity, 12);
  assert.equal(mixed.batch, null);
  assert.deepEqual(inventory.batchesOf(mixed), ['P1', 'P2']);
});

test('receiving into an empty shelf keeps only the new batch', () => {
  const fresh = inventory.receive(stock({ quantity: 0, batch: 'P1' }), 'paneer', 2, 'P2');
  assert.deepEqual(inventory.batchesOf(fresh.items.paneer), ['P2']);
});

test('a manual count rejects negative numbers', () => {
  assert.throws(() => inventory.recordCount(stock(), 'paneer', { quantity: -1 }), /zero or more/);
  assert.equal(inventory.recordCount(stock(), 'paneer', { quantity: 4 }).items.paneer.minimum, 3);
});

test('giving back a loan never makes the count negative', () => {
  assert.equal(inventory.giveBack(stock(), 'paneer', 4).items.paneer.quantity, 6);
  assert.equal(inventory.giveBack(stock(), 'paneer', 40).items.paneer.quantity, 0);
});

test('finds stores with low shelves and old counts', () => {
  assert.equal(inventory.isLow(stock()), false);
  assert.equal(inventory.isLow(stock({ quantity: 2 })), true);
  const day = 24 * 3600_000;
  assert.equal(inventory.needsCount({ countedAt: 0 }, 1), true);
  assert.equal(inventory.needsCount({ countedAt: day }, day * 2), false);
  assert.equal(inventory.needsCount({ countedAt: day }, day * 2 + 1), true);
});
