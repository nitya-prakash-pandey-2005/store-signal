import test from 'node:test';
import assert from 'node:assert/strict';
import * as alerts from '../src/domain/alerts.js';

const incident = { id: 'i1', status: 'OPEN', alert: null };
const send = (over = {}) =>
  alerts.sendAlert(incident, { message: 'Stop using P1', storeIds: ['a', 'b'], by: 'hq', at: 1, ...over });

test('an alert needs a message and is sent only once', () => {
  assert.throws(() => send({ message: '  ' }), { code: 'INVALID' });
  assert.throws(() => alerts.sendAlert(send(), { message: 'x', storeIds: [] }), { code: 'CONFLICT' });
});

test('tracks which stores still have to confirm', () => {
  const confirmed = alerts.confirmAlert(send(), { storeId: 'a', by: 'u1', at: 2 });
  assert.deepEqual(alerts.storesPending(confirmed), ['b']);
  assert.equal(alerts.confirmAlert(confirmed, { storeId: 'a', by: 'u9', at: 3 }), confirmed);
  assert.throws(() => alerts.confirmAlert(confirmed, { storeId: 'z' }), { code: 'INVALID' });
});
