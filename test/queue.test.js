import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueue, countByLevel } from '../src/domain/queue.js';

const request = (id, severity, over = {}) => ({ id, severity, status: 'WAITING_FOR_STORE', kind: 'stock', createdAt: 0, ...over });
const HOUR = 3600_000;

test('puts the most serious work first and hides finished work', () => {
  const queue = buildQueue({
    requests: [request('low', 'low'), request('stuck', 'medium', { status: 'ESCALATED' }), request('done', 'high', { status: 'RECEIVED' })],
    incidents: [{ id: 'i1', severity: 'critical', status: 'OPEN', createdAt: 0 }],
    reports: [{ id: 'grouped', severity: 'critical', status: 'OPEN', incidentId: 'i1', createdAt: 0 }],
  }, HOUR);
  assert.deepEqual(queue.map((q) => [q.doc.id, q.severity]), [['i1', 'critical'], ['stuck', 'high'], ['low', 'low']]);
  assert.deepEqual(countByLevel(queue).critical, { open: 1, overdue: 1 });
});

test('loans have no deadline', () => {
  const loan = request('loan', 'high', { status: 'RECEIVED', kind: 'equipment' });
  const [item] = buildQueue({ requests: [loan], incidents: [], reports: [] }, HOUR * 1000);
  assert.deepEqual([item.due, item.overdue], [null, false]);
});
