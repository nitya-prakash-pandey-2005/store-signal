// Boundary tests for src/domain/maintenance.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINES, bookService, finishService, isMachine, nextServiceAt, serviceId, serviceState } from '../src/domain/maintenance.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 1, 9);

test('service intervals: fryer and grill every 90 days, receipt printer every 180', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(MACHINES).map(([k, m]) => [k, m.days])), { fryer: 90, grill: 90, 'receipt-printer': 180 });
  assert.equal(nextServiceAt({ machine: 'fryer', lastAt: NOW }), NOW + 90 * DAY);
  assert.equal(nextServiceAt({ machine: 'fryer', lastAt: NOW }), NOW + 7_776_000_000);
  assert.equal(nextServiceAt({ machine: 'receipt-printer', lastAt: NOW }), NOW + 180 * 86_400_000);
  assert.equal(nextServiceAt({ machine: 'grill', lastAt: null }), null);
  assert.equal(isMachine('grill'), true);
  assert.equal(isMachine('toString'), false);
  assert.equal(serviceId('austin', 'fryer'), 'austin.fryer');
});

test('serviceState: overdue exactly on the due time, soon within 14 days, fine after', () => {
  const at = (next) => serviceState({ machine: 'fryer', lastAt: next - 90 * DAY }, NOW);
  assert.equal(at(NOW), 'overdue');
  assert.equal(at(NOW - 1), 'overdue');
  assert.equal(at(NOW + 1), 'soon');
  assert.equal(at(NOW + 14 * DAY), 'soon');
  assert.equal(at(NOW + 14 * DAY + 1), 'fine');
  assert.equal(serviceState({ machine: 'fryer' }, NOW), 'unknown');
});

test('serviceState with a booking: to-confirm only once the start has passed', () => {
  assert.equal(serviceState({ machine: 'fryer', booking: { startsAt: NOW - 1 } }, NOW), 'to-confirm');
  assert.equal(serviceState({ machine: 'fryer', booking: { startsAt: NOW } }, NOW), 'booked');
  assert.equal(serviceState({ machine: 'fryer', lastAt: NOW - 365 * DAY, booking: { startsAt: NOW + HOUR } }, NOW), 'booked');
});

const fryer = { storeId: 'austin', machine: 'fryer' };
const grillAt = (startsAt, storeId = 'austin') => ({ storeId, machine: 'grill', booking: { startsAt } });

test('two visits at one store clash when less than 60 minutes apart, not at exactly 60', () => {
  const startsAt = NOW + DAY;
  const book = (others) => bookService(fryer, { startsAt, technician: 'Ana', others, at: NOW, by: 'me' });
  assert.throws(() => book([grillAt(startsAt + 59 * MIN)]), { code: 'CONFLICT', message: /grill/ });
  assert.throws(() => book([grillAt(startsAt - HOUR + 1)]), { code: 'CONFLICT' });
  assert.equal(book([grillAt(startsAt + HOUR)]).booking.startsAt, startsAt);
  assert.equal(book([grillAt(startsAt - HOUR)]).booking.startsAt, startsAt);
});

test('a clash needs the same store, another machine and a booking', () => {
  const startsAt = NOW + DAY;
  const book = (others) => bookService(fryer, { startsAt, technician: ' Ana ', others, at: NOW, by: 'me' });
  assert.equal(book([grillAt(startsAt, 'dallas')]).booking.technician, 'Ana');
  assert.ok(book([{ storeId: 'austin', machine: 'fryer', booking: { startsAt } }]));
  assert.ok(book([{ storeId: 'austin', machine: 'grill', booking: null }]));
});

test('technician name: 80 characters allowed, 81 or blank refused', () => {
  const book = (technician) => bookService(fryer, { startsAt: NOW + DAY, technician, others: [], at: NOW, by: 'me' });
  assert.equal(book('x'.repeat(80)).booking.technician.length, 80);
  assert.throws(() => book('x'.repeat(81)), { code: 'INVALID' });
  assert.throws(() => book('   '), { code: 'INVALID' });
});

test('finishing keeps the last 10 visits, newest first, and clears the booking', () => {
  const history = Array.from({ length: 10 }, (_, i) => ({ at: i }));
  const done = finishService({ ...fryer, booking: { technician: 'Ana' }, google: { eventId: 'g' }, history }, { at: NOW, by: 'me' });
  assert.equal(done.history.length, 10);
  assert.deepEqual(done.history[0], { at: NOW, by: 'me', technician: 'Ana' });
  assert.equal(done.history[9].at, 8);
  assert.deepEqual([done.booking, done.google, done.lastAt], [null, null, NOW]);
  assert.throws(() => finishService(fryer, { at: NOW, by: 'me' }), { code: 'CONFLICT' });
});
