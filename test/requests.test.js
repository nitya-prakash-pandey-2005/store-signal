import test from 'node:test';
import assert from 'node:assert/strict';
import * as requests from '../src/domain/requests.js';

const { STATUS } = requests;
const base = (status = STATUS.OPEN) => ({ id: 'r1', status, history: [], declinedBy: [], quantity: 5 });

test('records who moved a request and when', () => {
  const next = requests.moveTo(base(), STATUS.ESCALATED, { at: 5, by: 'u1', note: 'No store' });
  assert.deepEqual(next.history, [{ status: 'ESCALATED', at: 5, by: 'u1', note: 'No store' }]);
});

test('blocks steps that skip approval', () => {
  assert.throws(() => requests.moveTo(base(), STATUS.SENT, { at: 1 }), { code: 'CONFLICT' });
  assert.throws(() => requests.moveTo(base(STATUS.SENT), STATUS.CANCELLED, { at: 1 }));
});

test('stock requests finish when received, returned or cancelled', () => {
  const finished = Object.values(STATUS).filter((s) => requests.isFinished(base(s)));
  assert.deepEqual(finished, ['RECEIVED', 'RETURNED', 'CANCELLED']);
});

const donor = { storeId: 'b', name: 'Bridgeport', coversAll: true, distanceKm: 4 };

test('asks the best store first', () => {
  const next = requests.askNextStore(base(), [donor], 10);
  assert.deepEqual([next.status, next.donorId, next.askedAt], [STATUS.WAITING, 'b', 10]);
});

test('escalates when no store covers the request', () => {
  const next = requests.askNextStore(base(), [{ ...donor, coversAll: false }], 10);
  assert.deepEqual([next.status, next.donorId], [STATUS.ESCALATED, null]);
});

test('a store that declined is remembered', () => {
  const waiting = requests.askNextStore(base(), [donor], 10);
  const next = requests.decline(waiting, { at: 11, by: 'u2' });
  assert.deepEqual(next.declinedBy, ['b']);
  assert.throws(() => requests.decline(base(), { at: 1 }), { code: 'CONFLICT' });
});

test('a request is overdue after the reply limit', () => {
  const waiting = requests.askNextStore(base(), [donor], 0);
  const minutes = (n) => n * 60 * 1000;
  assert.equal(requests.isOverdue(waiting, minutes(15) - 1), false);
  assert.equal(requests.isOverdue(waiting, minutes(15)), true);
  assert.equal(requests.isOverdue({ ...waiting, severity: 'critical' }, minutes(5)), true);
  assert.equal(requests.isOverdue(base(), 1e12), false);
});

test('borrowed equipment stays active until it is returned', () => {
  const lent = { ...base(STATUS.RECEIVED), kind: 'equipment' };
  assert.equal(requests.isFinished(lent), false);
  assert.equal(requests.describeStatus(lent), 'on loan');
  assert.equal(requests.isFinished(requests.moveTo(lent, STATUS.RETURNED, { at: 1 })), true);
  assert.throws(() => requests.moveTo({ ...base(STATUS.RECEIVED), kind: 'stock' }, STATUS.RETURNED, { at: 1 }));
});
