import test from 'node:test';
import assert from 'node:assert/strict';
import * as matching from '../src/domain/matching.js';

const store = (id, lat, over = {}) => ({ id, name: id, lat, lon: 73.8, open: true, ...over });
const shelf = (quantity, over = {}) => ({
  items: { paneer: { quantity, minimum: 2, reserved: 0, batch: 'P1', ...over } },
});
const request = { storeId: 'me', itemKey: 'paneer', quantity: 5, declinedBy: [] };

test('explains why a store cannot help', () => {
  const reason = (donor, stock, over = {}, holds = []) =>
    matching.exclusionReason({ donor, stock, request: { ...request, ...over }, holds });
  assert.equal(reason(store('me', 18.5), shelf(20)), 'same-store');
  assert.equal(reason(store('b', 18.5, { open: false }), shelf(20)), 'closed');
  assert.equal(reason(store('b', 18.5), shelf(20), { declinedBy: ['b'] }), 'declined');
  assert.equal(reason(store('b', 18.5), shelf(2)), 'no-spare');
  assert.equal(
    reason(store('b', 18.5), shelf(20), {}, [{ itemKey: 'paneer', batch: 'P1', storeIds: ['x'] }]),
    'safety-hold',
  );
  assert.equal(reason(store('b', 18.5), shelf(20)), null);
});

const stores = [store('me', 18.5), store('near', 18.51), store('far', 18.6), store('small', 18.505)];

test('prefers the nearest store that covers the whole request', () => {
  const { candidates } = matching.rankDonors({
    request,
    stores,
    stockByStore: { near: shelf(10), far: shelf(50), small: shelf(4) },
  });
  assert.deepEqual(candidates.map((c) => c.storeId), ['near', 'far', 'small']);
  assert.equal(candidates[2].coversAll, false);
});

test('reports excluded stores with a reason', () => {
  const { candidates, excluded } = matching.rankDonors({
    request,
    stores,
    stockByStore: { near: shelf(10), far: shelf(1) },
    holds: [{ itemKey: 'paneer', batch: 'P1', storeIds: [] }],
  });
  assert.equal(candidates.length, 0);
  assert.equal(excluded.find((e) => e.storeId === 'near').reason, 'safety-hold');
});

test('an unknown requesting store has no matches', () => {
  assert.equal(matching.rankDonors({ request, stores: [], stockByStore: {} }).candidates.length, 0);
});

test('splits a large request between the nearest stores', () => {
  const options = [
    { storeId: 'far', name: 'Far', spare: 10, distanceKm: 9 },
    { storeId: 'near', name: 'Near', spare: 4, distanceKm: 1 },
  ];
  const parts = matching.planSplit(9, options);
  assert.deepEqual(parts.map((p) => [p.storeId, p.quantity]), [['near', 4], ['far', 5]]);
  assert.equal(matching.planSplit(15, options), null);
});
