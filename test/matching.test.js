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
