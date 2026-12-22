// Boundary tests for src/domain/briefing.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { briefing } from '../src/domain/briefing.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.UTC(2026, 11, 23, 8);
const manager = { accountId: 'm-austin' };
const headOffice = { accountId: 'ho', isHeadOffice: true };
const store = (id, area) => ({ id, area, managerAccountId: `m-${id}` });

const view = (over = {}) => ({ stores: [store('austin', 'Austin'), store('dallas', 'Dallas')], stock: [], services: [], hires: [], ...over });
// A booked service visit lasts 60 minutes, so its end is startsAt + 1 hour.
const visit = (id, storeId, startsAt) => ({ id, storeId, machine: 'fryer', issueKey: id, booking: { startsAt, technician: 'Ana' } });
const overdue = (storeId, machine = 'grill') => ({ id: `${storeId}.${machine}`, storeId, machine, lastAt: NOW - 91 * DAY });

test('the next 24 hours end exactly 86 400 000 ms after now', () => {
  const v = view({ services: [visit('in', 'austin', NOW + DAY - 1), visit('edge', 'austin', NOW + DAY), visit('far', 'austin', NOW + DAY + 1)] });
  assert.deepEqual(briefing(v, manager, NOW).next24Hours.map((e) => e.ticket), ['in']);
});

test('an event still running is listed, one that already ended is not', () => {
  const v = view({ services: [
    visit('ended', 'austin', NOW - 60 * MIN),
    visit('running', 'austin', NOW - 60 * MIN + 1),
    visit('other-store', 'dallas', NOW + MIN),
  ] });
  const { next24Hours } = briefing(v, manager, NOW);
  assert.deepEqual(next24Hours.map((e) => e.ticket), ['running']);
  assert.deepEqual(next24Hours[0], { title: 'Fryer service', store: 'Austin', at: new Date(NOW - 59 * MIN - 59_999).toISOString(), ticket: 'running' });
});

test('low stock: only items with a minimum above 0 and a count below it', () => {
  const v = view({ stock: [
    { storeId: 'austin', items: {
      beef: { quantity: 2, minimum: 5 },
      onion: { quantity: 0, minimum: 1 },
      buns: { quantity: 5, minimum: 5 },
      milk: { quantity: 0, minimum: 0 },
      fries: { quantity: 9, minimum: 3 },
    } },
    { storeId: 'dallas', items: { beef: { quantity: 0, minimum: 5 } } },
  ] });
  assert.deepEqual(briefing(v, manager, NOW).lowStock, [
    { store: 'Austin', item: 'Beef', has: 2, minimum: 5, unit: 'lb' },
    { store: 'Austin', item: 'Onions', has: 0, minimum: 1, unit: 'lb' },
  ]);
});

test('late machine services: overdue ones at my store only', () => {
  const v = view({ services: [overdue('austin'), overdue('dallas'), { id: 'ok', storeId: 'austin', machine: 'fryer', lastAt: NOW - DAY }] });
  assert.deepEqual(briefing(v, manager, NOW).lateMachineServices, [{ store: 'Austin', machine: 'Grill' }]);
});

test('new staff: the store manager tasks are mine, the rest belong to others', () => {
  const hire = { id: 'h', storeId: 'austin', stage: 'ONBOARDING', name: 'Alex', roleKey: 'cook', issueKey: 'BRF-9', tasks: { documents: { at: 1 } } };
  const staff = briefing(view({ hires: [hire, { ...hire, id: 'x', stage: 'APPLIED' }, { ...hire, id: 'y', storeId: 'dallas' }] }), manager, NOW).newStaff;
  assert.equal(staff.length, 1);
  const [s] = staff;
  assert.deepEqual(s.yourTasks, ['Give uniform and name badge', 'Store tour, hygiene and safety rules']);
  assert.deepEqual(s.othersStillDo, ['Check food handler training (HR)', 'Create POS login and time clock access (IT)', 'Role training and first shifts with a senior (Trainer)']);
  assert.deepEqual([s.name, s.role, s.ticket, s.page], ['Alex', 'Cook', 'BRF-9', null]);
});

test('a person with no store hears "No store"; a manager hears their area', () => {
  assert.equal(briefing(view(), { accountId: 'nobody' }, NOW).scope, 'No store');
  assert.equal(briefing(view(), manager, NOW).scope, 'Austin');
});

test('head office: at most 5 rows, the rest counted, most short store first', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const stores = ids.map((id) => store(id, id.toUpperCase()));
  const short = { quantity: 0, minimum: 1 };
  // Store D (index 3) is shortest, then F (index 5); the rest are short of one item.
  const itemsFor = (i) => (i === 3 ? { beef: short, buns: short, milk: short } : i === 5 ? { beef: short, buns: short } : { beef: short });
  const stock = ids.map((id, i) => ({ storeId: id, items: itemsFor(i) }));
  const services = ids.map((id, i) => visit(`v${i}`, id, NOW + (i + 1) * MIN));
  const r = briefing({ stores, stock, services: [...services, overdue('a')], hires: [] }, headOffice, NOW);
  assert.equal(r.scope, 'All stores');
  assert.equal(r.storesBelowMinimum, 7);
  assert.equal(r.lowestStores.length, 5);
  assert.deepEqual(r.lowestStores[0], { store: 'D', items: ['Beef', 'Burger buns', 'Milk'] });
  assert.deepEqual(r.lowestStores[1], { store: 'F', items: ['Beef', 'Burger buns'] });
  assert.deepEqual(r.next24Hours.map((e) => e.ticket), ['v0', 'v1', 'v2', 'v3', 'v4']);
  assert.equal(r.moreEvents, 2);
  assert.equal(r.lateMachineServices, 1);
  assert.equal(r.peopleInOnboarding, 0);
  const hire = { id: 'h', storeId: 'a', stage: 'ONBOARDING', name: 'Alex', roleKey: 'cook', tasks: {} };
  assert.equal(briefing({ stores, stock: [], services: [], hires: [hire, { ...hire, id: 'h2', stage: 'READY' }] }, headOffice, NOW).peopleInOnboarding, 1);
});

test('head office: moreEvents is 0, never negative, with few events', () => {
  const r = briefing(view({ services: [visit('one', 'austin', NOW + MIN)] }), headOffice, NOW);
  assert.equal(r.moreEvents, 0);
  assert.equal(r.next24Hours.length, 1);
  const five = briefing(view({ services: [1, 2, 3, 4, 5].map((i) => visit(`v${i}`, 'austin', NOW + i * MIN)) }), headOffice, NOW);
  assert.deepEqual([five.next24Hours.length, five.moreEvents], [5, 0]);
});
