import test from 'node:test';
import assert from 'node:assert/strict';
import { SEVERITY, LEVELS, raise, dueAt, shortageSeverity, currentSeverity } from '../src/domain/severity.js';

const HOUR = 60 * 60 * 1000;

test('LEVELS go from most to least serious', () => assert.deepEqual(LEVELS, ['critical', 'high', 'medium', 'low']));
test('LEVELS is frozen', () => assert.equal(Object.isFrozen(LEVELS), true));
test('SEVERITY is frozen', () => assert.equal(Object.isFrozen(SEVERITY), true));

const TABLE = [
  ['critical', 0, 'Critical', HOUR, '1 hour', 5],
  ['high', 1, 'High', 4 * HOUR, '4 hours', 10],
  ['medium', 2, 'Medium', 12 * HOUR, '12 hours', 15],
  ['low', 3, 'Low', 72 * HOUR, '3 days', 15],
];
for (const [level, rank, name, target, targetText, replyMinutes] of TABLE) {
  test(`${level} has rank ${rank}, name ${name}, target ${targetText}, ${replyMinutes} min to reply`, () => {
    const s = SEVERITY[level];
    assert.deepEqual([s.rank, s.name, s.target, s.targetText, s.replyMinutes], [rank, name, target, targetText, replyMinutes]);
    assert.equal(typeof s.meaning, 'string');
  });
  test(`rank of ${level} matches its position in LEVELS`, () => assert.equal(LEVELS[rank], level));
}

const RAISE = [['critical', 'critical'], ['high', 'critical'], ['medium', 'high'], ['low', 'medium']];
for (const [from, to] of RAISE) {
  test(`raise ${from} is ${to}`, () => assert.equal(raise(from), to));
}
test('raise twice from low is high', () => assert.equal(raise(raise('low')), 'high'));
test('raise three times from low is critical', () => assert.equal(raise(raise(raise('low'))), 'critical'));
test('raise four times from low stays critical', () => assert.equal(raise(raise(raise(raise('low')))), 'critical'));
test('raise of an unknown level throws', () => assert.throws(() => raise('urgent'), TypeError));

for (const [level, , , target] of TABLE) {
  for (const createdAt of [0, 1_700_000_000_000]) {
    test(`dueAt ${level} created at ${createdAt} is ${createdAt + target}`, () => {
      assert.equal(dueAt(level, createdAt), createdAt + target);
    });
  }
}

const SHORTAGE = [
  ['blocking with plenty left', { quantity: 50, minimum: 5 }, true, 'critical'],
  ['blocking with nothing left', { quantity: 0, minimum: 5 }, true, 'critical'],
  ['blocking with no entry', undefined, true, 'critical'],
  ['no entry', undefined, false, 'high'],
  ['null entry', null, false, 'high'],
  ['entry with no quantity', { minimum: 3 }, false, 'high'],
  ['zero left', { quantity: 0, minimum: 3 }, false, 'high'],
  ['negative left', { quantity: -2, minimum: 3 }, false, 'high'],
  ['one below minimum', { quantity: 2, minimum: 3 }, false, 'medium'],
  ['fraction below minimum', { quantity: 0.5, minimum: 1 }, false, 'medium'],
  ['exactly at minimum', { quantity: 3, minimum: 3 }, false, 'low'],
  ['above minimum', { quantity: 9, minimum: 3 }, false, 'low'],
  ['some left and no minimum', { quantity: 1 }, false, 'low'],
  ['some left and null minimum', { quantity: 1, minimum: null }, false, 'low'],
  ['some left and zero minimum', { quantity: 1, minimum: 0 }, false, 'low'],
];
for (const [what, entry, blocking, expected] of SHORTAGE) {
  test(`shortageSeverity ${what} is ${expected}`, () => assert.equal(shortageSeverity(entry, blocking), expected));
}
test('shortageSeverity defaults to not blocking', () => assert.equal(shortageSeverity({ quantity: 9, minimum: 3 }), 'low'));

const STATUSES = ['OPEN', 'WAITING_FOR_STORE', 'APPROVED', 'SENT', 'RECEIVED', 'RETURNED', 'ESCALATED', 'CANCELLED'];
for (const status of STATUSES) {
  for (const severity of [...LEVELS, undefined]) {
    const start = severity ?? 'medium';
    const expected = status === 'ESCALATED' ? raise(start) : start;
    test(`currentSeverity ${status} with ${severity ?? 'no'} severity is ${expected}`, () => {
      assert.equal(currentSeverity({ status, severity }), expected);
    });
  }
}
test('currentSeverity treats null severity as medium', () => assert.equal(currentSeverity({ status: 'OPEN', severity: null }), 'medium'));
