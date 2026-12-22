import test from 'node:test';
import assert from 'node:assert/strict';
import * as incidents from '../src/domain/incidents.js';
import * as alerts from '../src/domain/alerts.js';
import { CATEGORIES, isCategory } from '../src/domain/problems.js';
import { LEVELS, raise } from '../src/domain/severity.js';

const { WINDOW_MS } = incidents;
const KEYS = Object.keys(CATEGORIES);
const T0 = 10 * WINDOW_MS;

const report = (id, storeId, at, over = {}) => ({
  id, storeId, createdAt: at, category: 'food-safety', itemKey: 'beef', batch: 'P1', status: 'OPEN', ...over,
});
const stores = (n, category, from = 0) =>
  Array.from({ length: n }, (_, i) => report(`r${from + i}`, `s${from + i}`, T0, { category }));

// --- problems.js ---------------------------------------------------------

for (const key of KEYS) {
  test(`isCategory accepts ${key}`, () => assert.equal(isCategory(key), true));
  test(`category ${key} has a name, a known severity and a threshold of at least 2`, () => {
    const c = CATEGORIES[key];
    assert.equal(typeof c.name, 'string');
    assert.ok(c.name.length > 0);
    assert.ok(LEVELS.includes(c.severity));
    assert.ok(Number.isInteger(c.threshold) && c.threshold >= 2);
  });
}

for (const key of ['', 'Food-safety', 'food safety', 'FOOD-SAFETY', 'toString', 'constructor', '__proto__', 'hasOwnProperty', 'pos', 'payments']) {
  test(`isCategory rejects ${JSON.stringify(key)}`, () => assert.equal(isCategory(key), false));
}

test('CATEGORIES is frozen', () => assert.equal(Object.isFrozen(CATEGORIES), true));
test('food safety goes chain-wide at two stores, the rest at three', () => {
  assert.deepEqual(KEYS.map((k) => CATEGORIES[k].threshold), [2, 3, 3, 3, 3, 3, 3, 3]);
});

// --- signature -------------------------------------------------------------

for (const key of KEYS) {
  test(`signature for ${key} joins category, item and batch`, () => {
    assert.equal(incidents.signature({ category: key, itemKey: 'x', batch: 'B1' }), `${key}|x|B1`);
  });
}

const SIG_BASE = { category: 'supply', itemKey: 'buns', batch: 'B7' };
for (const [field, value] of [['category', 'equipment'], ['itemKey', 'beef'], ['batch', 'B8']]) {
  test(`signature differs when only ${field} differs`, () => {
    assert.notEqual(incidents.signature(SIG_BASE), incidents.signature({ ...SIG_BASE, [field]: value }));
  });
}

test('signature ignores store, time, id and status', () => {
  assert.equal(
    incidents.signature({ ...SIG_BASE, storeId: 'a', createdAt: 1, id: '1', status: 'OPEN' }),
    incidents.signature({ ...SIG_BASE, storeId: 'b', createdAt: 9, id: '2', status: 'DONE' }),
  );
});
test('signature uses any for a missing item', () => {
  assert.equal(incidents.signature({ category: 'supply', batch: 'B7' }), 'supply|any|B7');
});
test('signature uses any for a null item', () => {
  assert.equal(incidents.signature({ category: 'supply', itemKey: null, batch: 'B7' }), 'supply|any|B7');
});
test('signature uses unknown for a missing batch', () => {
  assert.equal(incidents.signature({ category: 'supply', itemKey: 'buns' }), 'supply|buns|unknown');
});
test('signature uses unknown for a null batch', () => {
  assert.equal(incidents.signature({ category: 'supply', itemKey: 'buns', batch: null }), 'supply|buns|unknown');
});
test('signature with neither item nor batch', () => {
  assert.equal(incidents.signature({ category: 'building' }), 'building|any|unknown');
});
test('a known batch never matches an unknown one', () => {
  assert.notEqual(incidents.signature(SIG_BASE), incidents.signature({ ...SIG_BASE, batch: undefined }));
});

// --- relatedReports window boundary per category ---------------------------

for (const key of KEYS) {
  const fresh = report('new', 'a', T0, { category: key });
  const cases = [
    ['exactly WINDOW_MS earlier is included', T0 - WINDOW_MS, true],
    ['WINDOW_MS + 1 ms earlier is excluded', T0 - WINDOW_MS - 1, false],
    ['exactly WINDOW_MS later is included', T0 + WINDOW_MS, true],
    ['WINDOW_MS + 1 ms later is excluded', T0 + WINDOW_MS + 1, false],
  ];
  for (const [what, at, included] of cases) {
    test(`relatedReports ${key}: ${what}`, () => {
      const other = report('old', 'b', at, { category: key });
      assert.deepEqual(incidents.relatedReports(fresh, [other]).map((r) => r.id), included ? ['old'] : []);
    });
  }
}

test('relatedReports honours a custom window (edge included)', () => {
  const found = incidents.relatedReports(report('n', 'a', 1000), [report('o', 'b', 900)], 100);
  assert.equal(found.length, 1);
});
test('relatedReports honours a custom window (1 ms past excluded)', () => {
  const found = incidents.relatedReports(report('n', 'a', 1000), [report('o', 'b', 899)], 100);
  assert.equal(found.length, 0);
});
test('relatedReports with a zero window only matches the same instant', () => {
  const found = incidents.relatedReports(report('n', 'a', 5), [report('o', 'b', 5), report('p', 'c', 6)], 0);
  assert.deepEqual(found.map((r) => r.id), ['o']);
});

for (const status of ['DONE', 'CLOSED', 'RESOLVED', 'open', 'IN_PROGRESS']) {
  test(`relatedReports skips reports with status ${status}`, () => {
    assert.equal(incidents.relatedReports(report('n', 'a', T0), [report('o', 'b', T0, { status })]).length, 0);
  });
}

test('relatedReports skips reports already in an incident', () => {
  assert.equal(incidents.relatedReports(report('n', 'a', T0), [report('o', 'b', T0, { incidentId: 'i1' })]).length, 0);
});
test('relatedReports keeps reports with an empty incident id', () => {
  assert.equal(incidents.relatedReports(report('n', 'a', T0), [report('o', 'b', T0, { incidentId: '' })]).length, 1);
});
for (const [field, value] of [['category', 'supply'], ['itemKey', 'chicken'], ['batch', 'P2']]) {
  test(`relatedReports skips a report whose ${field} differs`, () => {
    assert.equal(incidents.relatedReports(report('n', 'a', T0), [report('o', 'b', T0, { [field]: value })]).length, 0);
  });
}
test('relatedReports keeps the order of the input list', () => {
  const list = [report('3', 'c', T0), report('1', 'a', T0), report('2', 'b', T0)];
  assert.deepEqual(incidents.relatedReports(report('n', 'x', T0), list).map((r) => r.id), ['3', '1', '2']);
});
test('relatedReports of an empty list is empty', () => {
  assert.deepEqual(incidents.relatedReports(report('n', 'a', T0), []), []);
});

// --- isChainWide threshold per category ------------------------------------

for (const key of KEYS) {
  const { threshold } = CATEGORIES[key];
  test(`isChainWide ${key}: ${threshold - 1} distinct stores is false`, () => {
    assert.equal(incidents.isChainWide(stores(threshold - 1, key)), false);
  });
  test(`isChainWide ${key}: ${threshold} distinct stores is true`, () => {
    assert.equal(incidents.isChainWide(stores(threshold, key)), true);
  });
  test(`isChainWide ${key}: ${threshold + 1} distinct stores is true`, () => {
    assert.equal(incidents.isChainWide(stores(threshold + 1, key)), true);
  });
  test(`isChainWide ${key}: ${threshold * 2} reports from ${threshold - 1} stores is false`, () => {
    const list = [...stores(threshold - 1, key), ...stores(threshold - 1, key).map((r) => ({ ...r, id: `${r.id}-dup` }))];
    assert.equal(list.length >= threshold, true);
    assert.equal(incidents.isChainWide(list), false);
  });
  test(`isChainWide ${key}: one store reporting ${threshold + 2} times is false`, () => {
    const list = Array.from({ length: threshold + 2 }, (_, i) => report(`d${i}`, 'same', T0 + i, { category: key }));
    assert.equal(incidents.isChainWide(list), false);
  });
}

test('isChainWide of no reports is false', () => assert.equal(incidents.isChainWide([]), false));
test('isChainWide reads the threshold from the first report', () => {
  const list = [report('1', 'a', 0, { category: 'food-safety' }), report('2', 'b', 0, { category: 'supply' })];
  assert.equal(incidents.isChainWide(list), true);
});

// --- createIncident --------------------------------------------------------

for (const key of KEYS) {
  const expected = raise(CATEGORIES[key].severity);
  test(`createIncident ${key} with no report severity is ${expected}`, () => {
    const incident = incidents.createIncident({ id: 'i', at: 1, reports: stores(2, key) });
    assert.equal(incident.severity, expected);
  });
}

for (const a of LEVELS) {
  for (const b of LEVELS) {
    const top = LEVELS[Math.min(LEVELS.indexOf(a), LEVELS.indexOf(b))];
    test(`createIncident with ${a} and ${b} reports is ${raise(top)}`, () => {
      const reports = [report('1', 'a', 0, { severity: a }), report('2', 'b', 0, { severity: b })];
      assert.equal(incidents.createIncident({ id: 'i', at: 1, reports }).severity, raise(top));
    });
  }
}

test('createIncident mixes report severity with the category default', () => {
  const reports = [report('1', 'a', 0, { category: 'building', severity: 'medium' }), report('2', 'b', 0, { category: 'building' })];
  assert.equal(incidents.createIncident({ id: 'i', at: 1, reports }).severity, 'high');
});

test('createIncident dedupes store ids and keeps first-seen order', () => {
  const reports = [report('1', 'b', 0), report('2', 'a', 0), report('3', 'b', 0), report('4', 'c', 0), report('5', 'a', 0)];
  assert.deepEqual(incidents.createIncident({ id: 'i', at: 1, reports }).storeIds, ['b', 'a', 'c']);
});
test('createIncident keeps every report id, even from the same store', () => {
  const reports = [report('1', 'a', 0), report('2', 'a', 0), report('3', 'b', 0)];
  assert.deepEqual(incidents.createIncident({ id: 'i', at: 1, reports }).reportIds, ['1', '2', '3']);
});
test('createIncident copies category, item and batch from the first report', () => {
  const i = incidents.createIncident({ id: 'i', at: 1, reports: [report('1', 'a', 0)] });
  assert.deepEqual([i.category, i.itemKey, i.batch], ['food-safety', 'beef', 'P1']);
});
test('createIncident defaults a missing item and batch to null', () => {
  const i = incidents.createIncident({ id: 'i', at: 1, reports: [{ id: '1', storeId: 'a', category: 'supply' }] });
  assert.deepEqual([i.itemKey, i.batch], [null, null]);
});
test('createIncident starts open, unalerted, stamped with the given time', () => {
  const i = incidents.createIncident({ id: 'inc-7', at: 77, reports: [report('1', 'a', 0)] });
  assert.deepEqual([i.id, i.status, i.alert, i.createdAt, i.updatedAt], ['inc-7', 'OPEN', null, 77, 77]);
});
test('createIncident with no reports throws', () => {
  assert.throws(() => incidents.createIncident({ id: 'i', at: 1, reports: [] }), TypeError);
});

// --- addReport -------------------------------------------------------------

const seed = () => incidents.createIncident({ id: 'i', at: 1, reports: [report('1', 'a', 0), report('2', 'b', 0)] });

test('addReport adds a new store and report', () => {
  const next = incidents.addReport(seed(), report('3', 'c', 5), 5);
  assert.deepEqual([next.reportIds, next.storeIds, next.updatedAt], [['1', '2', '3'], ['a', 'b', 'c'], 5]);
});
test('addReport is idempotent for the same report', () => {
  const once = incidents.addReport(seed(), report('3', 'c', 5), 5);
  const twice = incidents.addReport(once, report('3', 'c', 5), 6);
  assert.deepEqual([twice.reportIds, twice.storeIds], [once.reportIds, once.storeIds]);
});
test('addReport re-adding an original report changes nothing but the time', () => {
  const next = incidents.addReport(seed(), report('1', 'a', 0), 9);
  assert.deepEqual([next.reportIds, next.storeIds, next.updatedAt], [['1', '2'], ['a', 'b'], 9]);
});
test('addReport a second report from a known store adds the report, not the store', () => {
  const next = incidents.addReport(seed(), report('3', 'a', 5), 5);
  assert.deepEqual([next.reportIds, next.storeIds], [['1', '2', '3'], ['a', 'b']]);
});
test('addReport keeps severity, status and creation time', () => {
  const s = seed();
  const next = incidents.addReport(s, report('3', 'c', 5), 5);
  assert.deepEqual([next.severity, next.status, next.createdAt], [s.severity, s.status, s.createdAt]);
});
test('addReport does not mutate the incident', () => {
  const s = seed();
  incidents.addReport(s, report('3', 'c', 5), 5);
  assert.deepEqual([s.reportIds.length, s.storeIds.length], [2, 2]);
});

// --- belongsTo -------------------------------------------------------------

for (const [status, expected] of [['OPEN', true], ['ALERTED', true], ['RESOLVED', false]]) {
  test(`belongsTo a matching report when incident is ${status} is ${expected}`, () => {
    assert.equal(incidents.belongsTo({ ...seed(), status }, report('9', 'z', 0)), expected);
  });
}
for (const [field, value] of [['category', 'supply'], ['itemKey', 'cheese'], ['batch', 'P9']]) {
  test(`belongsTo is false when the report ${field} differs`, () => {
    assert.equal(incidents.belongsTo(seed(), report('9', 'z', 0, { [field]: value })), false);
  });
}
test('belongsTo matches an incident with no batch to a report with no batch', () => {
  const i = incidents.createIncident({ id: 'i', at: 1, reports: [report('1', 'a', 0, { batch: undefined })] });
  assert.equal(incidents.belongsTo(i, report('2', 'b', 0, { batch: undefined })), true);
});

// --- alerts.js -------------------------------------------------------------

const incident = (over = {}) => ({ id: 'i', category: 'food-safety', batch: 'P1', status: 'OPEN', alert: null, ...over });
const sent = (storeIds = ['a', 'b'], over = {}) =>
  alerts.sendAlert(incident(over), { message: 'Stop using beef', storeIds, by: 'hq', at: 10 });

test('sendAlert marks the incident alerted and stores the alert', () => {
  const next = sent();
  assert.equal(next.status, 'ALERTED');
  assert.deepEqual(next.alert, { message: 'Stop using beef', storeIds: ['a', 'b'], approvedBy: 'hq', sentAt: 10, confirmations: {} });
  assert.equal(next.updatedAt, 10);
});
test('sendAlert trims the message', () => {
  assert.equal(alerts.sendAlert(incident(), { message: '  hi  ', storeIds: [], by: 'h', at: 1 }).alert.message, 'hi');
});
for (const message of ['', '   ', undefined, null]) {
  test(`sendAlert rejects message ${JSON.stringify(message)}`, () => {
    assert.throws(() => alerts.sendAlert(incident(), { message, storeIds: [], by: 'h', at: 1 }), { code: 'INVALID' });
  });
}
test('sendAlert accepts a 1000 character message', () => {
  assert.equal(alerts.sendAlert(incident(), { message: 'x'.repeat(1000), storeIds: [], by: 'h', at: 1 }).alert.message.length, 1000);
});
test('sendAlert rejects a 1001 character message', () => {
  assert.throws(() => alerts.sendAlert(incident(), { message: 'x'.repeat(1001), storeIds: [], by: 'h', at: 1 }), { code: 'INVALID' });
});
test('sendAlert refuses a resolved incident', () => {
  assert.throws(() => sent(['a'], { status: 'RESOLVED' }), { code: 'CONFLICT' });
});
test('sendAlert refuses a second alert', () => {
  assert.throws(() => alerts.sendAlert(sent(), { message: 'again', storeIds: ['a'], by: 'h', at: 2 }), { code: 'CONFLICT' });
});

test('confirmAlert records the store', () => {
  const next = alerts.confirmAlert(sent(), { storeId: 'a', by: 'm', at: 20 });
  assert.deepEqual(next.alert.confirmations, { a: { by: 'm', at: 20 } });
  assert.equal(next.updatedAt, 20);
});
test('confirmAlert twice keeps the first confirmation', () => {
  const once = alerts.confirmAlert(sent(), { storeId: 'a', by: 'm', at: 20 });
  assert.equal(alerts.confirmAlert(once, { storeId: 'a', by: 'n', at: 30 }), once);
});
test('confirmAlert without an alert is a conflict', () => {
  assert.throws(() => alerts.confirmAlert(incident(), { storeId: 'a', by: 'm', at: 1 }), { code: 'CONFLICT' });
});
test('confirmAlert from a store not on the alert is invalid', () => {
  assert.throws(() => alerts.confirmAlert(sent(), { storeId: 'z', by: 'm', at: 1 }), { code: 'INVALID' });
});

test('storesPending with no alert is empty', () => assert.deepEqual(alerts.storesPending(incident()), []));
test('storesPending lists every store before anyone confirms', () => assert.deepEqual(alerts.storesPending(sent()), ['a', 'b']));
test('storesPending drops confirmed stores', () => {
  assert.deepEqual(alerts.storesPending(alerts.confirmAlert(sent(), { storeId: 'a', by: 'm', at: 1 })), ['b']);
});

const allConfirmed = () =>
  ['a', 'b'].reduce((i, storeId) => alerts.confirmAlert(i, { storeId, by: 'm', at: 2 }), sent());

test('resolveIncident closes food safety once every store confirmed', () => {
  const r = alerts.resolveIncident(allConfirmed(), { by: 'hq', at: 3, note: 'done' });
  assert.deepEqual([r.status, r.resolvedBy, r.resolvedAt, r.note, r.updatedAt], ['RESOLVED', 'hq', 3, 'done', 3]);
});
test('resolveIncident refuses food safety without an alert', () => {
  assert.throws(() => alerts.resolveIncident(incident(), { by: 'h', at: 1 }), { code: 'CONFLICT' });
});
test('resolveIncident refuses food safety with stores still silent and counts them', () => {
  assert.throws(() => alerts.resolveIncident(sent(), { by: 'h', at: 1 }), { message: '2 store(s) have not confirmed the alert yet.' });
});
test('resolveIncident refuses an already resolved incident', () => {
  assert.throws(() => alerts.resolveIncident(incident({ category: 'supply', status: 'RESOLVED' }), { by: 'h', at: 1 }), { code: 'CONFLICT' });
});
for (const key of KEYS.filter((k) => k !== 'food-safety')) {
  test(`resolveIncident closes ${key} without an alert`, () => {
    assert.equal(alerts.resolveIncident(incident({ category: key }), { by: 'h', at: 1 }).status, 'RESOLVED');
  });
}

test('suggestedAlert names the item in lower case and the batch', () => {
  assert.equal(
    alerts.suggestedAlert(incident(), 'Beef'),
    'Stop using beef from batch P1. Keep it apart, label it "Do not use" and wait for head office.',
  );
});
test('suggestedAlert leaves out an unknown batch', () => {
  assert.equal(
    alerts.suggestedAlert(incident({ batch: null }), 'Beef'),
    'Stop using beef. Keep it apart, label it "Do not use" and wait for head office.',
  );
});
test('suggestedAlert is empty without an item name', () => assert.equal(alerts.suggestedAlert(incident(), ''), ''));
for (const key of KEYS.filter((k) => k !== 'food-safety')) {
  test(`suggestedAlert is empty for ${key}`, () => assert.equal(alerts.suggestedAlert(incident({ category: key }), 'Beef'), ''));
}

test('canCloseInJira allows a missing incident', () => assert.deepEqual(alerts.canCloseInJira(null), { result: true }));
test('canCloseInJira allows a resolved food safety incident', () => {
  assert.deepEqual(alerts.canCloseInJira(incident({ status: 'RESOLVED' })), { result: true });
});
test('canCloseInJira blocks food safety without an alert', () => {
  const r = alerts.canCloseInJira(incident());
  assert.equal(r.result, false);
  assert.match(r.errorMessage, /must send the chain-wide alert/);
});
test('canCloseInJira names pending stores through storeName', () => {
  const r = alerts.canCloseInJira(sent(), (id) => id.toUpperCase());
  assert.equal(r.errorMessage, 'Store Signal: 2 store(s) have not confirmed the food safety alert yet: A, B.');
});
test('canCloseInJira lists five stores then counts the rest', () => {
  const r = alerts.canCloseInJira(sent(['a', 'b', 'c', 'd', 'e', 'f', 'g']));
  assert.equal(r.errorMessage, 'Store Signal: 7 store(s) have not confirmed the food safety alert yet: a, b, c, d, e and 2 more.');
});
test('canCloseInJira with exactly five pending has no "more" suffix', () => {
  const r = alerts.canCloseInJira(sent(['a', 'b', 'c', 'd', 'e']));
  assert.equal(r.errorMessage.includes('more'), false);
});
test('canCloseInJira allows food safety once every store confirmed', () => {
  assert.deepEqual(alerts.canCloseInJira(allConfirmed()), { result: true });
});
for (const key of KEYS.filter((k) => k !== 'food-safety')) {
  test(`canCloseInJira always allows ${key}`, () => assert.deepEqual(alerts.canCloseInJira(incident({ category: key })), { result: true }));
}
