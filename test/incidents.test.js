import test from 'node:test';
import assert from 'node:assert/strict';
import * as incidents from '../src/domain/incidents.js';

const report = (id, storeId, at, over = {}) => ({
  id, storeId, createdAt: at, category: 'food-safety', itemKey: 'paneer', batch: 'P1', status: 'OPEN', ...over,
});

test('reports about different batches have different signatures', () => {
  assert.notEqual(
    incidents.signature(report('1', 'a', 0)),
    incidents.signature(report('2', 'b', 0, { batch: 'P2' })),
  );
});
