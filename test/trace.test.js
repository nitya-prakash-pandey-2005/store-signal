import test from 'node:test';
import assert from 'node:assert/strict';
import { lotKey, lotsByStore, openSafetyReports, suspectLots, traceLot } from '../src/domain/trace.js';
import { WINDOW_MS } from '../src/domain/incidents.js';
import { batchesOf } from '../src/domain/inventory.js';
import { sampleStores, sampleStock } from '../src/data/sample.js';

const STORES = sampleStores();
const STOCK = sampleStock(STORES);
const IDS = STORES.map((s) => s.id);
const NOW = 10 * WINDOW_MS;

const report = (id, storeId, over = {}) => ({
  id, storeId, createdAt: NOW - 1000, category: 'food-safety', itemKey: 'mystery', batch: null, status: 'OPEN', ...over,
});

/** Adds a lot to the stock of the given stores, keeping any lots already there. */
const plant = (stock, storeIds, itemKey, batch) =>
  stock.map((s) => {
    if (!storeIds.includes(s.storeId)) return s;
    const prev = s.items[itemKey];
    const batches = [...(prev ? batchesOf(prev) : []), batch];
    return { ...s, items: { ...s.items, [itemKey]: { quantity: 5, minimum: 0, reserved: 0, batch, batches } } };
  });

/** Every real lot in the sample data, with the stores that hold it. */
const NATURAL = new Map();
for (const { storeId, items } of STOCK) {
  for (const [itemKey, entry] of Object.entries(items)) {
    for (const batch of batchesOf(entry)) {
      const key = `${itemKey}|${batch}`;
      if (!NATURAL.has(key)) NATURAL.set(key, { itemKey, batch, stores: [] });
      NATURAL.get(key).stores.push(storeId);
    }
  }
}
const NATURAL_LOTS = [...NATURAL.values()];

// ---------------------------------------------------------------- lotKey

for (const { itemKey, batch } of NATURAL_LOTS.slice(0, 20)) {
  test(`lotKey joins ${itemKey} and ${batch} with a pipe and splits back`, () => {
    const key = lotKey(itemKey, batch);
    assert.equal(key, `${itemKey}|${batch}`);
    assert.deepEqual(key.split('|'), [itemKey, batch]);
  });
}

test('lotKey keeps items that share a batch code apart', () => {
  assert.notEqual(lotKey('chicken', 'CH-203'), lotKey('cheese', 'CH-203'));
});

// ---------------------------------------------------------------- lotsByStore on sample stock

const BY_STORE = lotsByStore(STOCK);

test('lotsByStore has one entry for each of the 120 sample stores', () => {
  assert.equal(BY_STORE.size, 120);
  assert.deepEqual([...BY_STORE.keys()], IDS);
});

for (const store of STOCK.filter((_, i) => i % 3 === 0)) {
  test(`lotsByStore lists exactly the batched stock of ${store.storeId}`, () => {
    const expected = Object.entries(store.items)
      .filter(([, e]) => e.batch)
      .map(([k, e]) => `${k}|${e.batch}`)
      .sort();
    const lots = BY_STORE.get(store.storeId);
    assert.deepEqual([...lots.keys()].sort(), expected);
    for (const lot of lots.values()) assert.deepEqual(lot.via, ['stock']);
  });
}

const UNBATCHED = Object.entries(STOCK[0].items).filter(([, e]) => !e.batch).map(([k]) => k);
for (const itemKey of UNBATCHED) {
  test(`lotsByStore ignores ${itemKey}, which has no batch`, () => {
    for (const lots of BY_STORE.values()) {
      for (const lot of lots.values()) assert.notEqual(lot.itemKey, itemKey);
      assert.equal(lots.has(`${itemKey}|null`), false);
    }
  });
}

test('lotsByStore ignores empty and missing batches in transfers', () => {
  const byStore = lotsByStore([], [
    { id: 'r1', storeId: 'a', donorId: 'b', itemKey: 'beef', batches: [null, ''], status: 'RECEIVED' },
    { id: 'r2', storeId: 'a', donorId: 'b', itemKey: 'beef', status: 'RECEIVED' },
  ]);
  assert.equal(byStore.size, 0);
});

test('lotsByStore tolerates a store with no items', () => {
  assert.equal(lotsByStore([{ storeId: 'x' }]).size, 0);
});

// ---------------------------------------------------------------- openSafetyReports

const AGE_CASES = [
  [0, true], [1, true], [60_000, true], [WINDOW_MS - 1, true], [WINDOW_MS, true],
  [WINDOW_MS + 1, false], [WINDOW_MS * 2, false], [WINDOW_MS * 9, false],
];
for (const [age, kept] of AGE_CASES) {
  test(`openSafetyReports ${kept ? 'keeps' : 'drops'} a report ${age} ms old`, () => {
    const out = openSafetyReports([report('1', 'a', { createdAt: NOW - age })], NOW);
    assert.equal(out.length, kept ? 1 : 0);
  });
}

for (const status of ['RESOLVED', 'CLOSED', 'GROUPED', 'open', '']) {
  test(`openSafetyReports drops a report with status "${status}"`, () => {
    assert.deepEqual(openSafetyReports([report('1', 'a', { status })], NOW), []);
  });
}

for (const category of ['equipment', 'staffing', 'stock', 'Food-Safety', 'food_safety']) {
  test(`openSafetyReports drops a report in category "${category}"`, () => {
    assert.deepEqual(openSafetyReports([report('1', 'a', { category })], NOW), []);
  });
}

for (const windowMs of [1000, 60_000, WINDOW_MS / 2]) {
  test(`openSafetyReports respects a custom window of ${windowMs} ms`, () => {
    const reports = [
      report('in', 'a', { createdAt: NOW - windowMs }),
      report('out', 'b', { createdAt: NOW - windowMs - 1 }),
    ];
    assert.deepEqual(openSafetyReports(reports, NOW, windowMs).map((r) => r.id), ['in']);
  });
}

// ---------------------------------------------------------------- planted lot ranks first

const STARTS = [0, 37, 81];
for (let k = 2; k <= 12; k++) {
  for (const start of STARTS) {
    const reporters = IDS.slice(start, start + k);
    test(`planted lot named in reports at ${k} stores from ${reporters[0]} ranks first`, () => {
      const stock = plant(STOCK, reporters, 'patty', 'PX-900');
      const reports = reporters.map((s, i) => report(`r${i}`, s, { itemKey: 'patty', batch: 'PX-900' }));
      const { reportingStores, suspects } = suspectLots({ reports, stock, now: NOW });
      assert.deepEqual(reportingStores, reporters);
      assert.equal(suspects[0].lot, 'patty|PX-900');
      assert.equal(suspects[0].coverage, 1);
      assert.equal(suspects[0].hints, 2 * k);
      assert.deepEqual(suspects[0].exposed, []);
    });
  }
}

for (let k = 2; k <= 10; k++) {
  for (const start of [5, 60]) {
    const reporters = IDS.slice(start, start + k);
    test(`unnamed planted lot at only the ${k} reporting stores from ${reporters[0]} wins on rarity`, () => {
      const stock = plant(STOCK, reporters, 'patty', 'PX-901');
      const reports = reporters.map((s, i) => report(`r${i}`, s));
      const { suspects } = suspectLots({ reports, stock, now: NOW });
      assert.equal(suspects[0].lot, 'patty|PX-901');
      assert.equal(suspects[0].storesHolding, k);
      assert.equal(suspects[0].spread, k / 120);
      assert.equal(suspects[0].hints, 0);
    });
  }
}

// ---------------------------------------------------------------- fewer than two reporting stores

for (const [i, storeId] of IDS.filter((_, i) => i % 8 === 0).entries()) {
  const count = 1 + (i % 3);
  test(`${count} report(s) from ${storeId} alone give no suspects`, () => {
    const stock = plant(STOCK, [storeId, IDS[(i + 50) % 120]], 'patty', 'PX-902');
    const reports = Array.from({ length: count }, (_, n) => report(`r${n}`, storeId, { itemKey: 'patty' }));
    const out = suspectLots({ reports, stock, now: NOW });
    assert.deepEqual(out.reportingStores, [storeId]);
    assert.deepEqual(out.suspects, []);
  });
}

test('no reports give no reporting stores and no suspects', () => {
  assert.deepEqual(suspectLots({ reports: [], stock: STOCK, now: NOW }), { reportingStores: [], suspects: [] });
});

// ---------------------------------------------------------------- ignored reports do not count

const IGNORED = {
  stale: { createdAt: NOW - WINDOW_MS - 1 },
  resolved: { status: 'RESOLVED' },
  'not food-safety': { category: 'equipment' },
};
for (const [why, over] of Object.entries(IGNORED)) {
  for (const start of [3, 44, 90, 116]) {
    const trio = [0, 1, 2].map((n) => IDS[(start + n) % 120]);
    test(`a ${why} report from ${trio[2]} is not a reporting store`, () => {
      const stock = plant(STOCK, trio, 'patty', 'PX-903');
      const reports = [report('a', trio[0]), report('b', trio[1]), report('c', trio[2], over)];
      const { reportingStores, suspects } = suspectLots({ reports, stock, now: NOW });
      assert.deepEqual(reportingStores, trio.slice(0, 2));
      const planted = suspects.find((s) => s.lot === 'patty|PX-903');
      assert.deepEqual(planted.explains, trio.slice(0, 2));
      assert.deepEqual(planted.exposed, [trio[2]]);
    });
  }
}

// ---------------------------------------------------------------- traceLot over every real lot

for (const lot of NATURAL_LOTS) {
  test(`traceLot finds every holder of ${lot.itemKey} ${lot.batch} in sample stock`, () => {
    const out = traceLot({ itemKey: lot.itemKey, batch: lot.batch, stock: STOCK });
    assert.equal(out.lot, `${lot.itemKey}|${lot.batch}`);
    assert.deepEqual(out.stores, lot.stores);
    assert.deepEqual(out.moves, []);
  });
}

test('traceLot of a lot nobody holds is empty', () => {
  assert.deepEqual(traceLot({ itemKey: 'beef', batch: 'BE-999', stock: STOCK }).stores, []);
});
