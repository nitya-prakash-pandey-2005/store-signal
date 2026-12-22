import test from 'node:test';
import assert from 'node:assert/strict';
import { lotsByStore, suspectLots, traceLot } from '../src/domain/trace.js';
import { WINDOW_MS } from '../src/domain/incidents.js';
import { batchesOf } from '../src/domain/inventory.js';
import { STATUS } from '../src/domain/requests.js';
import { sampleStores, sampleStock } from '../src/data/sample.js';

const STORES = sampleStores();
const STOCK = sampleStock(STORES);
const IDS = STORES.map((s) => s.id);
const NOW = 10 * WINDOW_MS;
const ITEMS = ['beef', 'chicken', 'cheese', 'buns', 'fries', 'lettuce', 'tomato', 'onion', 'cooking-oil', 'milk'];

const report = (id, storeId, over = {}) => ({
  id, storeId, createdAt: NOW - 1000, category: 'food-safety', itemKey: 'mystery', batch: null, status: 'OPEN', ...over,
});

const plant = (stock, storeIds, itemKey, batch) =>
  stock.map((s) => {
    if (!storeIds.includes(s.storeId)) return s;
    const prev = s.items[itemKey];
    const batches = [...(prev ? batchesOf(prev) : []), batch];
    return { ...s, items: { ...s.items, [itemKey]: { quantity: 5, minimum: 0, reserved: 0, batch, batches } } };
  });

const transfer = (id, storeId, donorId, itemKey, batches, status, at) => ({
  id, issueKey: `SS-${id}`, storeId, donorId, itemKey, quantity: 4, batches, status,
  history: [{ status: STATUS.RECEIVED, at }],
});

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const pick = (random, list, n) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
};

/** Random but repeatable scenario on the real sample stock. */
function scenario(seed) {
  const random = seeded(seed * 7919 + 1);
  const reporters = pick(random, IDS, 2 + Math.floor(random() * 9));
  const reports = [];
  reporters.forEach((s, i) => {
    const copies = 1 + Math.floor(random() * 2);
    for (let c = 0; c < copies; c++) {
      reports.push(report(`r${i}-${c}`, s, { itemKey: ITEMS[Math.floor(random() * ITEMS.length)] }));
    }
  });
  reports.push(report('old', IDS[seed % 120], { createdAt: NOW - WINDOW_MS * 3 }));
  const requests = Array.from({ length: 6 }, (_, n) => {
    const [to, from] = pick(random, IDS, 2);
    const itemKey = ITEMS[Math.floor(random() * ITEMS.length)];
    const batch = batchesOf(STOCK.find((s) => s.storeId === from).items[itemKey])[0];
    const statuses = [STATUS.RECEIVED, STATUS.RETURNED, STATUS.SENT, STATUS.APPROVED, STATUS.CANCELLED];
    return transfer(`${seed}-${n}`, to, from, itemKey, [batch], statuses[n % statuses.length], NOW - n * 1000);
  });
  return { reports, requests, stock: STOCK, now: NOW };
}

const holdersOf = (lot, input) => {
  const out = [];
  for (const [storeId, lots] of lotsByStore(input.stock, input.requests)) if (lots.has(lot)) out.push(storeId);
  return out;
};

// ---------------------------------------------------------------- invariants on random scenarios

for (let seed = 1; seed <= 25; seed++) {
  const input = scenario(seed);
  const result = suspectLots({ ...input, limit: 50 });

  test(`seed ${seed}: explains and missing partition the reporting stores; coverage matches`, () => {
    assert.ok(result.reportingStores.length >= 2);
    for (const s of result.suspects) {
      assert.ok(s.explains.length >= 2);
      assert.equal(s.explains.length + s.missing.length, result.reportingStores.length);
      assert.deepEqual([...s.explains, ...s.missing].sort(), [...result.reportingStores].sort());
      assert.equal(s.explains.filter((x) => s.missing.includes(x)).length, 0);
      assert.equal(s.coverage, s.explains.length / result.reportingStores.length);
    }
  });

  test(`seed ${seed}: exposed is holders minus reporters and never a reporter`, () => {
    for (const s of result.suspects) {
      const holders = holdersOf(s.lot, input);
      assert.equal(s.storesHolding, holders.length);
      assert.deepEqual([...s.exposed].sort(), holders.filter((h) => !result.reportingStores.includes(h)).sort());
      for (const e of s.exposed) assert.equal(result.reportingStores.includes(e), false);
      assert.equal(s.explains.length + s.exposed.length, s.storesHolding);
    }
  });

  test(`seed ${seed}: suspects are sorted by explains, hints, spread, then lot, and 'why' gives counts`, () => {
    const n = result.reportingStores.length;
    for (let i = 1; i < result.suspects.length; i++) {
      const a = result.suspects[i - 1];
      const b = result.suspects[i];
      const order =
        b.explains.length - a.explains.length || b.hints - a.hints || a.spread - b.spread || a.lot.localeCompare(b.lot);
      assert.ok(order < 0, `${a.lot} should come before ${b.lot}`);
    }
    for (const s of result.suspects) {
      assert.ok(s.why.startsWith(`Held by ${s.explains.length} of ${n} reporting stores`));
      assert.match(s.why, new RegExp(`at ${s.storesHolding} stores? in the chain`));
      if (s.exposed.length) assert.match(s.why, new RegExp(`${s.exposed.length} more stores? should check it`));
      assert.ok(s.why.endsWith('.'));
    }
  });
}

// ---------------------------------------------------------------- limit

{
  const input = scenario(101);
  const all = suspectLots({ ...input, limit: 100 }).suspects;
  for (let limit = 0; limit <= 8; limit++) {
    test(`limit ${limit} returns the first ${limit} suspects of the full ranking`, () => {
      const some = suspectLots({ ...input, limit }).suspects;
      assert.equal(some.length, Math.min(limit, all.length));
      assert.deepEqual(some.map((s) => s.lot), all.slice(0, limit).map((s) => s.lot));
    });
  }
  test('the default limit is 5', () => {
    assert.equal(suspectLots(input).suspects.length, Math.min(5, all.length));
  });
}

// ---------------------------------------------------------------- determinism

for (let seed = 200; seed < 210; seed++) {
  test(`seed ${seed}: same input gives the same result, and stock order does not change the ranking`, () => {
    const input = scenario(seed);
    const first = suspectLots(input);
    assert.deepEqual(suspectLots(input), first);
    const shuffled = pick(seeded(seed), input.stock, input.stock.length);
    const again = suspectLots({ ...input, stock: shuffled });
    assert.deepEqual(again.suspects.map((s) => [s.lot, s.explains, s.hints]), first.suspects.map((s) => [s.lot, s.explains, s.hints]));
  });
}

// ---------------------------------------------------------------- rarer lot wins ties

for (const [m, n] of [[0, 1], [0, 5], [1, 2], [2, 9], [3, 4], [4, 30], [10, 11], [0, 60]]) {
  test(`lot with ${m} extra holders beats one with ${n} when both explain the same reports`, () => {
    const reporters = IDS.slice(100, 104);
    const rest = IDS.slice(0, 100);
    let stock = plant(STOCK, [...reporters, ...rest.slice(0, n)], 'patty', 'PA-common');
    stock = plant(stock, [...reporters, ...rest.slice(0, m)], 'wrap', 'WR-rare');
    const reports = reporters.map((s, i) => report(`r${i}`, s));
    const lots = suspectLots({ reports, stock, now: NOW, limit: 50 }).suspects.map((s) => s.lot);
    assert.ok(lots.indexOf('wrap|WR-rare') < lots.indexOf('patty|PA-common'));
    assert.ok(lots.indexOf('wrap|WR-rare') >= 0);
  });
}

for (const [x, y] of [['aa', 'bb'], ['patty', 'wrap'], ['m1', 'm2']]) {
  test(`identical ${x} and ${y} lots fall back to name order`, () => {
    const reporters = IDS.slice(10, 13);
    let stock = plant(STOCK, reporters, y, 'ZZ-1');
    stock = plant(stock, reporters, x, 'ZZ-1');
    const reports = reporters.map((s, i) => report(`r${i}`, s));
    const lots = suspectLots({ reports, stock, now: NOW, limit: 2 }).suspects.map((s) => s.lot);
    assert.deepEqual(lots, [`${x}|ZZ-1`, `${y}|ZZ-1`]);
  });
}

// ---------------------------------------------------------------- hints break ties

for (const [named, extra] of [[1, 0], [1, 20], [2, 5], [3, 40], [1, 80]]) {
  test(`${named} report(s) naming the item beat a lot ${extra} stores rarer`, () => {
    const reporters = IDS.slice(20, 24);
    const others = IDS.slice(30, 120);
    let stock = plant(STOCK, [...reporters, ...others.slice(0, extra)], 'zz-named', 'ZN-1');
    stock = plant(stock, reporters, 'aa-unnamed', 'AU-1');
    const reports = reporters.map((s, i) => report(`r${i}`, s, i < named ? { itemKey: 'zz-named' } : {}));
    const [top, second] = suspectLots({ reports, stock, now: NOW }).suspects;
    assert.equal(top.lot, 'zz-named|ZN-1');
    assert.equal(top.hints, named);
    assert.equal(second.lot, 'aa-unnamed|AU-1');
    assert.equal(second.hints, 0);
  });
}

for (const n of [2, 3, 4]) {
  test(`a lot held by ${n + 1} reporters beats a named lot held by ${n}`, () => {
    const reporters = IDS.slice(40, 40 + n + 1);
    let stock = plant(STOCK, reporters, 'wide', 'WI-1');
    stock = plant(stock, reporters.slice(0, n), 'named', 'NA-1');
    const reports = reporters.map((s, i) => report(`r${i}`, s, { itemKey: 'named', batch: 'NA-1' }));
    const lots = suspectLots({ reports, stock, now: NOW, limit: 50 }).suspects.map((s) => s.lot);
    assert.ok(lots.indexOf('wide|WI-1') < lots.indexOf('named|NA-1'));
  });
}

// ---------------------------------------------------------------- transfers

const COUNTED = new Set([STATUS.RECEIVED, STATUS.RETURNED]);
const PAIRS = [[0, 1, 2], [50, 51, 70], [118, 119, 3]];
for (const status of Object.values(STATUS)) {
  for (const [a, b, donor] of PAIRS) {
    const counts = COUNTED.has(status);
    test(`${status} transfer to ${IDS[b]} ${counts ? 'counts' : 'does not count'} as holding the lot`, () => {
      const stock = plant(STOCK, [IDS[a], IDS[donor]], 'patty', 'TR-1');
      const requests = [transfer('t1', IDS[b], IDS[donor], 'patty', ['TR-1'], status, NOW - 5000)];
      const reports = [report('r1', IDS[a]), report('r2', IDS[b])];
      const planted = suspectLots({ reports, stock, requests, now: NOW, limit: 100 }).suspects
        .find((s) => s.lot === 'patty|TR-1');
      if (!counts) {
        assert.equal(planted, undefined);
        assert.equal(lotsByStore(stock, requests).get(IDS[b]).has('patty|TR-1'), false);
        return;
      }
      assert.deepEqual(planted.explains, [IDS[a], IDS[b]]);
      assert.deepEqual(planted.exposed, [IDS[donor]]);
      assert.deepEqual(planted.transfers, [{ to: IDS[b], transfer: 'SS-t1', from: IDS[donor], at: NOW - 5000 }]);
      assert.match(planted.why, /moved by 1 transfer,/);
    });
  }
}

test('received transfer falls back to updatedAt, then null, for its time', () => {
  const base = { storeId: 'a', donorId: 'b', itemKey: 'patty', status: STATUS.RECEIVED };
  const byStore = lotsByStore([], [
    { ...base, id: 'x', batches: ['B1'], updatedAt: 77 },
    { ...base, id: 'y', batches: ['B2'] },
  ]);
  assert.deepEqual(byStore.get('a').get('patty|B1').via, [{ transfer: 'x', from: 'b', at: 77 }]);
  assert.deepEqual(byStore.get('a').get('patty|B2').via, [{ transfer: 'y', from: 'b', at: null }]);
});

// ---------------------------------------------------------------- traceLot with transfers

for (let seed = 300; seed < 315; seed++) {
  test(`seed ${seed}: traceLot moves are received transfers in time order and stores match lotsByStore`, () => {
    const random = seeded(seed);
    const itemKey = ITEMS[seed % ITEMS.length];
    const holder = STOCK[Math.floor(random() * 120)];
    const batch = batchesOf(holder.items[itemKey])[0];
    const statuses = Object.values(STATUS);
    const requests = Array.from({ length: 10 }, (_, n) => {
      const [to, from] = pick(random, IDS, 2);
      return transfer(`${seed}-${n}`, to, from, n % 4 === 3 ? 'other' : itemKey, [batch], statuses[n % statuses.length],
        NOW - Math.floor(random() * 1e6));
    });
    const out = traceLot({ itemKey, batch, stock: STOCK, requests });
    const expectedStores = [...lotsByStore(STOCK, requests)]
      .filter(([, lots]) => lots.has(`${itemKey}|${batch}`)).map(([s]) => s);
    assert.deepEqual(out.stores, expectedStores);
    const counted = requests.filter((r) => COUNTED.has(r.status) && r.itemKey === itemKey);
    assert.equal(out.moves.length, counted.length);
    for (let i = 1; i < out.moves.length; i++) assert.ok(out.moves[i - 1].at <= out.moves[i].at);
    for (const m of out.moves) {
      assert.ok(out.stores.includes(m.to));
      assert.equal(m.quantity, 4);
      assert.ok(m.transfer.startsWith('SS-'));
    }
  });
}
