import test from 'node:test';
import assert from 'node:assert/strict';
import { OPERATIONS } from '../src/domain/operations.js';

const keysFor = (item) => OPERATIONS.filter((o) => o.matches(item)).map((o) => o.key);

test('work appears under every operation it belongs to', () => {
  const request = (kind, status) => ({ kind: 'request', doc: { kind, status } });
  assert.deepEqual(keysFor(request('stock', 'WAITING_FOR_STORE')), ['stock', 'approvals']);
  assert.deepEqual(keysFor(request('equipment', 'RECEIVED')), ['equipment', 'transfers']);
  assert.deepEqual(keysFor({ kind: 'report', doc: {} }), ['problems']);
  const alert = { storeIds: ['a', 'b'], confirmations: { a: {} } };
  assert.deepEqual(keysFor({ kind: 'incident', doc: { alert } }), ['problems', 'alerts']);
});
