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
