// Boundary tests for src/domain/insights.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { insights } from '../src/domain/insights.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.UTC(2026, 11, 23, 12);
const stores = [{ id: 'a', area: 'Austin' }, { id: 'b', area: 'Boston' }, { id: 'c', area: 'Chicago' }];
const base = (over = {}) => ({ stores, reports: [], requests: [], incidents: [], services: [], ...over });
// A request that was received `minutes` after it was created.
const helped = (id, minutes, extra = {}) => ({
  id, storeId: 'a', donorId: 'b', itemKey: 'beef', createdAt: NOW - DAY,
  history: [{ status: 'SENT', at: NOW - DAY + MIN }, { status: 'RECEIVED', at: NOW - DAY + minutes * MIN }], ...extra,
});

test('the window starts exactly days * 86 400 000 ms before now and includes that instant', () => {
  const reports = [
    { id: 'in', category: 'supply', storeId: 'a', createdAt: NOW - 30 * DAY },
    { id: 'out', category: 'supply', storeId: 'a', createdAt: NOW - 30 * DAY - 1 },
    { id: 'edge7', category: 'supply', storeId: 'a', createdAt: NOW - 2_592_000_000 },
  ];
  assert.equal(insights(base({ reports }), { now: NOW }).problems, 2);
  assert.equal(insights(base({ reports }), { now: NOW }).days, 30);
  assert.equal(insights(base({ reports: [{ category: 'supply', createdAt: NOW - 7 * DAY }, { category: 'supply', createdAt: NOW - 7 * DAY - 1 }] }), { now: NOW, days: 7 }).problems, 1);
});

test('median minutes until help arrived: middle value for odd counts, mean of the two middles for even', () => {
  const run = (mins) => insights(base({ requests: mins.map((m, i) => helped(`r${i}`, m)) }), { now: NOW }).medianMinutesUntilHelpArrived;
  assert.equal(run([30]), 30);
  assert.equal(run([90, 10, 30]), 30);
  assert.equal(run([10, 20, 40, 100]), 30);
  assert.equal(run([10, 20]), 15);
  assert.equal(run([10, 11]), 11); // 10.5 rounds to 11
  assert.equal(run([]), null);
  // A request that never arrived does not count.
  assert.equal(insights(base({ requests: [helped('x', 5), { ...helped('y', 0), history: [] }] }), { now: NOW }).medianMinutesUntilHelpArrived, 5);
});

test('top lists: at most 5, highest count first, ties by name, blanks skipped', () => {
  const cats = ['supply', 'supply', 'supply', 'payment', 'payment', 'building', 'complaint', 'equipment', 'pos-it', 'nonsense'];
  const reports = cats.map((category, i) => ({ id: `r${i}`, category, storeId: i < 3 ? 'c' : 'a', createdAt: NOW - DAY }));
  const r = insights(base({ reports }), { now: NOW });
  assert.deepEqual(r.problemTypes, [
    { name: 'Supply', count: 3 }, { name: 'Payment', count: 2 },
    { name: 'Building and licences', count: 1 }, { name: 'Customer service', count: 1 }, { name: 'Equipment', count: 1 },
  ]);
  assert.deepEqual(r.storesWithMostProblems, [{ name: 'Austin', count: 7 }, { name: 'Chicago', count: 3 }]);
  assert.deepEqual(r.problemItems, []);
});

test('helpers counted only when they sent; escalations counted', () => {
  const requests = [
    helped('a', 10),
    helped('b', 10, { donorId: 'c' }),
    helped('c', 10, { donorId: 'c' }),
    { id: 'd', storeId: 'a', donorId: 'b', itemKey: 'buns', createdAt: NOW - DAY, history: [{ status: 'ESCALATED', at: NOW - DAY }] },
  ];
  const r = insights(base({ requests }), { now: NOW });
  assert.deepEqual(r.storesThatHelpedMost, [{ name: 'Chicago', count: 2 }, { name: 'Boston', count: 1 }]);
  assert.deepEqual(r.mostRequested, [{ name: 'Beef', count: 3 }, { name: 'Burger buns', count: 1 }]);
  assert.equal(r.neededHeadOffice, 1);
  assert.equal(r.requests, 4);
});

test('overdue maintenance lists at most 10 lines; incidents only inside the window', () => {
  const services = Array.from({ length: 12 }, (_, i) => ({ storeId: 'a', machine: 'fryer', lastAt: NOW - 100 * DAY - i }));
  services.push({ storeId: 'b', machine: 'grill', lastAt: NOW - DAY });
  const r = insights(base({ services, incidents: [{ createdAt: NOW - DAY }, { createdAt: NOW - 31 * DAY }] }), { now: NOW });
  assert.equal(r.overdueMaintenance.length, 10);
  assert.equal(r.overdueMaintenance[0], 'Austin: Fryer');
  assert.equal(r.chainWideIncidents, 1);
  assert.deepEqual(insights({ ...base(), services: undefined }, { now: NOW }).overdueMaintenance, []);
});
