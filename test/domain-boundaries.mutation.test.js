// Single-line boundary tests across src/domain, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { recentActivity } from '../src/domain/activity.js';
import { canCloseInJira } from '../src/domain/alerts.js';
import { matchItem } from '../src/domain/catalogue.js';
import { balances, transferCost } from '../src/domain/costs.js';
import { inMiles } from '../src/domain/geo.js';
import { recordCount, spareQuantity } from '../src/domain/inventory.js';
import { findOperation } from '../src/domain/operations.js';
import { cleanReading } from '../src/domain/reading.js';
import { groupPins, isCovered, project } from '../src/domain/storemap.js';
import { summarise } from '../src/domain/summary.js';
import { suspectLots, traceLot } from '../src/domain/trace.js';

const NOW = Date.UTC(2026, 11, 23, 12);

test('operations: the alerts list holds only incidents with stores still to confirm', () => {
  const alerts = findOperation('alerts').matches;
  const pending = { storeIds: ['a', 'b'], alert: { storeIds: ['a', 'b'], confirmations: { a: { at: 1 } } } };
  const confirmed = { storeIds: ['a'], alert: { storeIds: ['a'], confirmations: { a: { at: 1 } } } };
  assert.equal(alerts({ kind: 'incident', doc: pending }), true);
  assert.equal(alerts({ kind: 'incident', doc: confirmed }), false);
  assert.equal(alerts({ kind: 'incident', doc: { storeIds: ['a'] } }), false);
  assert.equal(alerts({ kind: 'report', doc: pending }), false);
});

test('summary: waiting, escalated and completed are counted by exact status', () => {
  const r = (id, status, kind = 'stock') => ({ id, status, kind, itemKey: 'beef', quantity: 1, storeId: 'a', donorId: 'b' });
  const s = summarise({
    stores: [{ id: 'a', open: true }, { id: 'b', open: false }],
    requests: [r(1, 'ESCALATED'), r(2, 'WAITING_FOR_STORE'), r(3, 'WAITING_FOR_STORE'), r(7, 'WAITING_FOR_STORE'), r(4, 'RECEIVED'), r(5, 'APPROVED'), r(6, 'CANCELLED')],
    incidents: [{ status: 'OPEN', storeIds: ['a'] }, { status: 'RESOLVED', storeIds: ['b'] }],
  });
  assert.deepEqual([s.stores, s.openStores, s.activeRequests, s.waiting, s.escalated, s.completed, s.openIncidents], [2, 1, 5, 3, 1, 1, 1]);
});

test('storemap: a store exactly on the drawn border is outside the drawn country', () => {
  assert.equal(isCovered({ lat: 24, lon: -100 }), false);
  assert.equal(isCovered({ lat: 24.01, lon: -100 }), true);
  assert.equal(isCovered({ lat: 49.5, lon: -100 }), false);
  assert.equal(isCovered({ lat: 40, lon: -125 }), false);
  assert.equal(isCovered({ lat: 40, lon: -66 }), false);
  assert.equal(isCovered({ lat: 40, lon: -66.01 }), true);
});

test('storemap: Web Mercator projection, 1000 units per degree, origin at 42.48 N 88.95 W', () => {
  // Independent form of the Mercator y: atanh(sin(lat)), in degrees.
  const merc = (lat) => (Math.atanh(Math.sin((lat * Math.PI) / 180)) * 180) / Math.PI;
  assert.deepEqual(project({ lat: 42.48, lon: -88.95 }), { x: 0, y: 0 });
  const p = project({ lat: 30, lon: -87.95 });
  assert.ok(Math.abs(p.x - 1000) < 1e-9, String(p.x));
  assert.ok(Math.abs(p.y - (merc(42.48) - merc(30)) * 1000) < 1e-6, String(p.y));
  const north = project({ lat: 45, lon: -88.95 });
  assert.ok(Math.abs(north.y - (merc(42.48) - merc(45)) * 1000) < 1e-6, String(north.y));
  assert.ok(north.y < 0);
});

test('storemap: pins closer than the distance join the most serious one; exactly at the distance they do not', () => {
  const pins = [
    { id: 'low', x: 100, y: 103, severity: 'low' },
    { id: 'crit', x: 100, y: 100, severity: 'critical' },
    { id: 'edge', x: 100, y: 110, severity: 'high' },
  ];
  assert.deepEqual(groupPins(pins, 10), [
    { x: 100, y: 100, severity: 'critical', ids: ['crit', 'low'] },
    { x: 100, y: 110, severity: 'high', ids: ['edge'] },
  ]);
});

test('costs: an unknown item is worth 0, so it moves no money', () => {
  assert.equal(transferCost({ quantity: 5, itemKey: 'no-such-item' }), 0);
  assert.equal(transferCost({ quantity: 3, itemKey: 'beef' }), 18);
  assert.deepEqual(balances([
    { status: 'RECEIVED', quantity: 5, itemKey: 'no-such-item', storeId: 'a', donorId: 'b' },
    { status: 'RECEIVED', quantity: 2, itemKey: 'buns', storeId: 'a', donorId: 'b' },
    { status: 'SENT', quantity: 2, itemKey: 'buns', storeId: 'a', donorId: 'b' },
  ]), { b: 6, a: -6 });
});

test('geo: miles are rounded to one decimal and 1 mile is singular', () => {
  assert.equal(inMiles(1.609344), '1 mile');
  assert.equal(inMiles(10), '6.2 miles');
  assert.equal(inMiles(0), '0 miles');
});

test('inventory: a first count starts from 0 minimum and 0 reserved', () => {
  const next = recordCount({ items: {} }, 'beef', { quantity: 4 }).items.beef;
  assert.deepEqual(next, { quantity: 4, minimum: 0, reserved: 0, batch: null });
  assert.equal(spareQuantity(next), 4);
});

test('activity: the latest 8 events by default, newest first', () => {
  const reports = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, storeId: 'a', createdAt: i }));
  const list = recentActivity({ stores: [{ id: 'a', area: 'Austin' }], requests: [], incidents: [], reports });
  assert.equal(list.length, 8);
  assert.deepEqual([list[0].id, list[7].id], ['r8', 'r1']);
});

test('alerts: Jira names at most 5 silent stores and counts the rest', () => {
  const alert = (n) => ({ category: 'food-safety', status: 'OPEN', alert: { storeIds: Array.from({ length: n }, (_, i) => `s${i + 1}`), confirmations: {} } });
  assert.equal(canCloseInJira(alert(6)).errorMessage, 'Store Signal: 6 store(s) have not confirmed the food safety alert yet: s1, s2, s3, s4, s5 and 1 more.');
  assert.equal(canCloseInJira(alert(5)).errorMessage, 'Store Signal: 5 store(s) have not confirmed the food safety alert yet: s1, s2, s3, s4, s5.');
});

test('catalogue: the longest name wins; on a tie the earlier catalogue item wins', () => {
  assert.equal(matchItem('we need milk and beef').key, 'beef');
  assert.equal(matchItem('cooking oil and beef').key, 'cooking-oil');
});

test('reading: quantity must be above 0, and ranOut only when the reader says true', () => {
  assert.equal(cleanReading({ kind: 'supply', quantity: 1 }).quantity, 1);
  assert.equal(cleanReading({ kind: 'supply', quantity: 0.5 }).quantity, 0.5);
  assert.equal(cleanReading({ kind: 'supply', quantity: 0 }).quantity, undefined);
  assert.equal(cleanReading({ kind: 'supply', ranOut: true }).ranOut, true);
  assert.equal(cleanReading({ kind: 'supply', ranOut: 'yes' }).ranOut, false);
  assert.equal(cleanReading({ kind: 'supply', blocking: true }).blocking, true);
});

test('reading: the store text from the AI reader is cut to 60 characters', () => {
  const r = cleanReading({ kind: 'supply', item: 'beef', store: 'x'.repeat(61), quantity: 10_000 });
  assert.equal(r.storeText.length, 60);
  assert.equal(r.quantity, 10_000);
  assert.equal(cleanReading({ kind: 'supply', quantity: 10_001 }).quantity, undefined);
});

const report = (storeId, extra = {}) => ({ storeId, category: 'food-safety', status: 'OPEN', createdAt: NOW - 1000, ...extra });
const received = (id, storeId, donorId, batch) => ({
  id, issueKey: id, status: 'RECEIVED', itemKey: 'beef', quantity: 2, storeId, donorId, batches: [batch],
  history: [{ status: 'SENT', at: NOW - 5000 }, { status: 'RECEIVED', at: NOW - 4000 }],
});

test('trace: "1 transfer" is singular and "2 transfers" plural in the explanation', () => {
  const stock = [
    { storeId: 'a', items: { beef: { quantity: 5, batch: 'L1' } } },
    { storeId: 'z', items: { beef: { quantity: 5, batch: 'L1' } } },
  ];
  const one = suspectLots({ reports: [report('a'), report('b')], stock, requests: [received('T1', 'b', 'z', 'L1')], now: NOW });
  assert.match(one.suspects[0].why, /moved by 1 transfer, /);
  const two = suspectLots({
    reports: [report('a'), report('b'), report('c')], stock,
    requests: [received('T1', 'b', 'z', 'L1'), received('T2', 'c', 'z', 'L1')], now: NOW,
  });
  assert.match(two.suspects[0].why, /moved by 2 transfers, /);
  assert.match(two.suspects[0].why, /^Held by 3 of 3 reporting stores, at 4 stores in the chain/);
  assert.match(two.suspects[0].why, /1 more store should check it\.$/);
});

test('trace: singular words for one naming store and two holding stores', () => {
  const stock = [
    { storeId: 'a', items: { beef: { quantity: 5, batch: 'L1' } } },
    { storeId: 'b', items: { beef: { quantity: 5, batch: 'L1' } } },
  ];
  const r = suspectLots({ reports: [report('a', { itemKey: 'beef' }), report('b')], stock, now: NOW });
  assert.equal(r.suspects[0].why, 'Held by 2 of 2 reporting stores, named by 1 reporting store, at 2 stores in the chain.');
  const two = suspectLots({ reports: [report('a', { itemKey: 'beef' }), report('b', { itemKey: 'beef' })], stock, now: NOW });
  assert.match(two.suspects[0].why, /named by 2 reporting stores, /);
});

test('trace: a store that already holds the lot is not listed twice when more is on the way', () => {
  const sent = { ...received('T2', 'z', 'b', 'L1'), status: 'SENT', history: [{ status: 'SENT', at: NOW - 100 }] };
  const t = traceLot({ itemKey: 'beef', batch: 'L1', stock: [{ storeId: 'z', items: { beef: { quantity: 1, batch: 'L1' } } }], requests: [sent] });
  assert.deepEqual(t.stores, ['z']);
  assert.deepEqual(t.moves.map((m) => [m.transfer, m.inTransit, m.at]), [['T2', true, null]]);
  const toNew = traceLot({ itemKey: 'beef', batch: 'L1', stock: [{ storeId: 'z', items: { beef: { quantity: 1, batch: 'L1' } } }], requests: [{ ...sent, storeId: 'n', donorId: 'z' }] });
  assert.deepEqual(toNew.stores, ['z', 'n']);
});

test('trace: a forward trace lists every holder and the moves in time order', () => {
  const t = traceLot({ itemKey: 'beef', batch: 'L1', stock: [{ storeId: 'z', items: { beef: { quantity: 1, batch: 'L1' } } }], requests: [received('T1', 'b', 'z', 'L1')] });
  assert.deepEqual(t.stores, ['z', 'b']);
  assert.deepEqual(t.moves.map((m) => [m.transfer, m.from, m.to, m.sentAt, m.at, m.inTransit]), [['T1', 'z', 'b', NOW - 5000, NOW - 4000, false]]);
});
