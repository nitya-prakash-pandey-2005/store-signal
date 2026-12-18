import test from 'node:test';
import assert from 'node:assert/strict';
import { summarise } from '../src/domain/summary.js';

test('counts what is stuck across the network', () => {
  const s = summarise({
    stores: [{ open: true }, { open: false }],
    requests: [{ status: 'ESCALATED' }, { status: 'WAITING_FOR_STORE' }, { status: 'CANCELLED' }],
    incidents: [
      { status: 'ALERTED', alert: { storeIds: ['a', 'b'], confirmations: { a: {} } } },
      { status: 'RESOLVED' },
    ],
  });
  assert.deepEqual(
    [s.openStores, s.activeRequests, s.escalated, s.waiting, s.openIncidents, s.unconfirmedAlerts],
    [1, 2, 1, 1, 1, 1],
  );
});
