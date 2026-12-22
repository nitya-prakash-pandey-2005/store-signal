import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueue, countByLevel, levelsByStore } from '../src/domain/queue.js';

const HOUR = 3_600_000;
const NOW = 100 * HOUR;
const empty = { requests: [], incidents: [], reports: [] };
const req = (over) => ({ id: 'r1', status: 'OPEN', kind: 'stock', severity: 'medium', createdAt: NOW, storeId: 's1', ...over });
const ids = (q) => q.map((e) => e.doc.id);

const INCLUSION = [
  ['an open incident', { incidents: [{ id: 'i1', status: 'OPEN', createdAt: NOW, storeIds: ['s1'] }] }, ['i1']],
  ['a resolved incident', { incidents: [{ id: 'i1', status: 'RESOLVED', createdAt: NOW }] }, []],
  ['an open report not yet in an incident', { reports: [{ id: 'p1', status: 'OPEN', createdAt: NOW }] }, ['p1']],
  ['an open report already in an incident', { reports: [{ id: 'p1', status: 'OPEN', incidentId: 'i9', createdAt: NOW }] }, []],
  ['a resolved report', { reports: [{ id: 'p1', status: 'RESOLVED', createdAt: NOW }] }, []],
  ['an open request', { requests: [req()] }, ['r1']],
  ['a waiting request', { requests: [req({ status: 'WAITING_FOR_STORE' })] }, ['r1']],
  ['a returned request', { requests: [req({ status: 'RETURNED', kind: 'equipment' })] }, []],
  ['a cancelled request', { requests: [req({ status: 'CANCELLED' })] }, []],
  ['received stock', { requests: [req({ status: 'RECEIVED', kind: 'stock' })] }, []],
  ['received staff still on loan', { requests: [req({ status: 'RECEIVED', kind: 'staff' })] }, ['r1']],
];
for (const [label, input, expected] of INCLUSION) {
  test(`queue ${expected.length ? 'includes' : 'leaves out'} ${label}`, () => {
    assert.deepEqual(ids(buildQueue({ ...empty, ...input }, NOW)), expected);
  });
}

test('a loan in progress has no deadline and is never overdue', () => {
  const [e] = buildQueue({ ...empty, requests: [req({ status: 'RECEIVED', kind: 'equipment', createdAt: 0 })] }, NOW);
  assert.deepEqual([e.due, e.overdue], [null, false]);
});

const DUE = [
  ['critical', HOUR], ['high', 4 * HOUR], ['medium', 12 * HOUR], ['low', 72 * HOUR],
];
for (const [severity, target] of DUE) {
  test(`${severity} work is due ${target / HOUR} h after it is created, and overdue from that moment`, () => {
    const at = (now) => buildQueue({ ...empty, requests: [req({ severity, createdAt: 0 })] }, now)[0];
    assert.equal(at(target - 1).due, target);
    assert.equal(at(target - 1).overdue, false);
    assert.equal(at(target).overdue, true);
  });
}

test('an escalated medium request counts as high', () => {
  const [e] = buildQueue({ ...empty, requests: [req({ status: 'ESCALATED' })] }, NOW);
  assert.equal(e.severity, 'high');
});

test('a document with no severity counts as medium', () => {
  const [e] = buildQueue({ ...empty, reports: [{ id: 'p', status: 'OPEN', createdAt: NOW }] }, NOW);
  assert.equal(e.severity, 'medium');
});

test('most serious work comes first whatever its kind', () => {
  const q = buildQueue({
    requests: [req({ id: 'low', severity: 'low' })],
    incidents: [{ id: 'crit', status: 'OPEN', severity: 'critical', createdAt: NOW }],
    reports: [{ id: 'high', status: 'OPEN', severity: 'high', createdAt: NOW }],
  }, NOW);
  assert.deepEqual(ids(q), ['crit', 'high', 'low']);
});

test('at the same level, the one due soonest comes first', () => {
  const q = buildQueue({ ...empty, requests: [req({ id: 'later', createdAt: NOW }), req({ id: 'sooner', createdAt: NOW - HOUR })] }, NOW);
  assert.deepEqual(ids(q), ['sooner', 'later']);
});

test('a loan with no deadline goes after dated work of the same level', () => {
  const q = buildQueue({ ...empty, requests: [req({ id: 'a-loan', status: 'RECEIVED', kind: 'staff' }), req({ id: 'z-open' })] }, NOW);
  assert.deepEqual(ids(q), ['z-open', 'a-loan']);
});

test('ties are broken by id', () => {
  const q = buildQueue({ ...empty, requests: [req({ id: 'b' }), req({ id: 'a' }), req({ id: 'c' })] }, NOW);
  assert.deepEqual(ids(q), ['a', 'b', 'c']);
});

test('each entry says what kind of work it is', () => {
  const q = buildQueue({
    requests: [req({ id: 'r' })],
    incidents: [{ id: 'i', status: 'OPEN', createdAt: NOW }],
    reports: [{ id: 'p', status: 'OPEN', createdAt: NOW }],
  }, NOW);
  assert.deepEqual(Object.fromEntries(q.map((e) => [e.doc.id, e.kind])), { r: 'request', i: 'incident', p: 'report' });
});

test('countByLevel lists every level even when empty', () => {
  assert.deepEqual(countByLevel([]), {
    critical: { open: 0, overdue: 0 }, high: { open: 0, overdue: 0 }, medium: { open: 0, overdue: 0 }, low: { open: 0, overdue: 0 },
  });
});

test('countByLevel counts open and overdue work at each level', () => {
  const q = buildQueue({ ...empty, requests: [
    req({ id: '1', severity: 'critical', createdAt: 0 }),
    req({ id: '2', severity: 'critical', createdAt: NOW }),
    req({ id: '3', severity: 'low', createdAt: 0 }),
  ] }, NOW);
  const counts = countByLevel(q);
  assert.deepEqual([counts.critical, counts.low, counts.high], [{ open: 2, overdue: 1 }, { open: 1, overdue: 1 }, { open: 0, overdue: 0 }]);
});

test('levelsByStore keeps the worst level for each store, including incidents across stores', () => {
  const q = buildQueue({
    requests: [req({ id: 'r', severity: 'low', storeId: 's2' }), req({ id: 'r2', severity: 'high', storeId: 's3' })],
    incidents: [{ id: 'i', status: 'OPEN', severity: 'critical', createdAt: NOW, storeIds: ['s1', 's2'] }],
    reports: [],
  }, NOW);
  const levels = levelsByStore(q);
  assert.deepEqual(Object.fromEntries(levels), { s1: 'critical', s2: 'critical', s3: 'high' });
});

test('levelsByStore of an empty queue is empty', () => assert.equal(levelsByStore([]).size, 0));
