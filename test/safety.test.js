import test from 'node:test';
import assert from 'node:assert/strict';
import { holdsFromReports, isHeld } from '../src/domain/safety.js';

const report = { category: 'food-safety', itemKey: 'paneer', batch: 'P1', storeId: 'a', status: 'OPEN' };

test('a suspected batch is held at every store', () => {
  const holds = holdsFromReports([report]);
  assert.equal(isHeld(holds, 'b', 'paneer', { batch: 'P1' }), true);
  assert.equal(isHeld(holds, 'b', 'paneer', { batch: 'P2' }), false);
});

test('without a batch only the reporting store is held', () => {
  const holds = holdsFromReports([{ ...report, batch: undefined }]);
  assert.equal(isHeld(holds, 'a', 'paneer', { batch: 'P1' }), true);
  assert.equal(isHeld(holds, 'b', 'paneer', { batch: 'P1' }), false);
});

test('resolved and unrelated reports create no hold', () => {
  assert.equal(holdsFromReports([{ ...report, status: 'RESOLVED' }]).length, 0);
  assert.equal(holdsFromReports([{ ...report, category: 'pos-it' }]).length, 0);
});
