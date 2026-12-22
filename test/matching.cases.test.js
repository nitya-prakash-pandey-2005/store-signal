import test from 'node:test';
import assert from 'node:assert/strict';
import { exclusionReason, planSplit, rankDonors } from '../src/domain/matching.js';
import { distanceKm } from '../src/domain/geo.js';
import { spareQuantity } from '../src/domain/inventory.js';
import { sampleStores } from '../src/data/sample.js';

const ALL_STORES = sampleStores();

// Small repeatable random generator so every scenario is the same on every run.
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** A random but repeatable network: some stores closed, some declined, some held, random shelves. */
function scenario(seed) {
  const random = seeded(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const size = 8 + Math.floor(random() * 25);
  const start = Math.floor(random() * (ALL_STORES.length - size));
  const stores = ALL_STORES.slice(start, start + size).map((s) => ({ ...s, open: random() > 0.15 }));
  const origin = pick(stores);
  const itemKey = pick(['beef', 'cheese', 'buns', 'fries']);
  const batchPool = ['B-200', 'B-201', 'B-202', 'B-203'];
  const stockByStore = {};
  for (const store of stores) {
    if (random() < 0.1) continue; // no count for this store yet
    const minimum = Math.floor(random() * 6);
    const quantity = Math.floor(random() * 30);
    const reserved = Math.floor(random() * 5);
    const entry = { quantity, minimum, reserved, batch: pick(batchPool) };
    stockByStore[store.id] = { storeId: store.id, items: random() < 0.1 ? {} : { [itemKey]: entry } };
  }
  const declinedBy = stores.filter(() => random() < 0.15).map((s) => s.id);
  const holds = [];
  if (random() < 0.5) holds.push({ itemKey, batch: pick(batchPool), storeIds: [pick(stores).id] });
  if (random() < 0.3) holds.push({ itemKey, batch: null, storeIds: [pick(stores).id] });
  if (random() < 0.3) holds.push({ itemKey: 'milk', batch: pick(batchPool), storeIds: [pick(stores).id] });
  const quantity = 1 + Math.floor(random() * 20);
  const request = { storeId: origin.id, itemKey, quantity, declinedBy };
  return { stores, stockByStore, holds, request, origin };
}

/** What the reason should be, worked out independently of exclusionReason. */
function expectedReason({ donor, stockByStore, request, holds }) {
  const entry = stockByStore[donor.id]?.items?.[request.itemKey];
  if (donor.id === request.storeId) return 'same-store';
  if (!donor.open) return 'closed';
  if (request.declinedBy.includes(donor.id)) return 'declined';
  const batches = entry ? (entry.batches ?? (entry.batch ? [entry.batch] : [])) : [];
  const held = holds.some(
    (h) => h.itemKey === request.itemKey && (h.storeIds.includes(donor.id) || (h.batch && batches.includes(h.batch))),
  );
  if (held) return 'safety-hold';
  const spare = entry ? Math.max(0, entry.quantity - entry.minimum - (entry.reserved ?? 0)) : 0;
  if (spare <= 0) return 'no-spare';
  return null;
}

const SEEDS = Array.from({ length: 60 }, (_, i) => 1000 + i * 37);

for (const seed of SEEDS) {
  test(`donor ranking is valid for random network ${seed}`, () => {
    const { stores, stockByStore, holds, request, origin } = scenario(seed);
    const { candidates, excluded } = rankDonors({ request, stores, stockByStore, holds });
    const ids = candidates.map((c) => c.storeId);

    // Never the requesting store, never a declined, closed or held store.
    assert.ok(!ids.includes(request.storeId));
    assert.ok(!excluded.some((e) => e.storeId === request.storeId));
    for (const id of ids) {
      const donor = stores.find((s) => s.id === id);
      assert.ok(donor.open, `${id} is closed`);
      assert.ok(!request.declinedBy.includes(id), `${id} declined`);
      assert.equal(expectedReason({ donor, stockByStore, request, holds }), null);
    }

    // Every other store is either a candidate or excluded with the right reason, once.
    assert.equal(candidates.length + excluded.length, stores.length - 1);
    assert.equal(new Set([...ids, ...excluded.map((e) => e.storeId)]).size, stores.length - 1);
    for (const { storeId, reason } of excluded) {
      const donor = stores.find((s) => s.id === storeId);
      assert.equal(reason, expectedReason({ donor, stockByStore, request, holds }), storeId);
    }

    // Each candidate reports its real spare, distance and whether it covers the request.
    for (const c of candidates) {
      const entry = stockByStore[c.storeId].items[request.itemKey];
      assert.equal(c.spare, spareQuantity(entry));
      assert.ok(c.spare > 0);
      assert.equal(c.coversAll, c.spare >= request.quantity);
      const km = distanceKm(origin, stores.find((s) => s.id === c.storeId));
      assert.ok(Math.abs(c.distanceKm - km) <= 0.05 + 1e-9);
    }

    // Covering stores come first; within each group nearest first.
    const firstPartial = candidates.findIndex((c) => !c.coversAll);
    if (firstPartial >= 0) assert.ok(candidates.slice(firstPartial).every((c) => !c.coversAll));
    for (let i = 1; i < candidates.length; i += 1) {
      const [a, b] = [candidates[i - 1], candidates[i]];
      if (a.coversAll === b.coversAll) {
        assert.ok(a.distanceKm <= b.distanceKm);
        if (a.distanceKm === b.distanceKm) assert.ok(a.spare >= b.spare);
      }
    }

    // The chosen donor is the nearest store with enough spare (brute force check).
    const covering = candidates.filter((c) => c.coversAll);
    if (covering.length) {
      const chosen = candidates[0];
      assert.ok(chosen.spare >= request.quantity);
      const nearest = Math.min(...covering.map((c) => c.distanceKm));
      assert.equal(chosen.distanceKm, nearest);
    } else if (candidates.length) {
      assert.ok(candidates.every((c) => c.spare < request.quantity));
    }
  });
}

for (const seed of SEEDS.slice(0, 30)) {
  test(`split plan for random network ${seed} covers the request or returns null`, () => {
    const { stores, stockByStore, holds, request } = scenario(seed);
    const { candidates } = rankDonors({ request, stores, stockByStore, holds });
    const total = candidates.reduce((sum, c) => sum + c.spare, 0);
    // Ask for more than any single store has, to force a real split.
    const big = Math.max(request.quantity, ...candidates.map((c) => c.spare + 1));
    const plan = planSplit(big, candidates);
    if (total < big) {
      assert.equal(plan, null);
      return;
    }
    assert.equal(plan.reduce((sum, p) => sum + p.quantity, 0), big);
    for (const part of plan) {
      const c = candidates.find((x) => x.storeId === part.storeId);
      assert.ok(part.quantity > 0 && part.quantity <= c.spare);
    }
    for (let i = 1; i < plan.length; i += 1) assert.ok(plan[i - 1].distanceKm <= plan[i].distanceKm);
    assert.ok(plan.length >= 2);
    // Only the last store gives less than all its spare.
    for (const part of plan.slice(0, -1)) {
      assert.equal(part.quantity, candidates.find((x) => x.storeId === part.storeId).spare);
    }
  });
}

const store = (id, lat, over = {}) => ({ id, name: id, lat, lon: -87.6, open: true, ...over });
const shelf = (quantity, over = {}) => ({ items: { beef: { quantity, minimum: 2, reserved: 0, batch: 'P1', ...over } } });
const ask = { storeId: 'me', itemKey: 'beef', quantity: 5, declinedBy: [] };

const REASONS = [
  ['same store wins over every other reason', store('me', 41.5, { open: false }), shelf(0), { declinedBy: ['me'] }, [], 'same-store'],
  ['closed wins over declined', store('b', 41.5, { open: false }), shelf(20), { declinedBy: ['b'] }, [], 'closed'],
  ['declined wins over a safety hold', store('b', 41.5), shelf(20), { declinedBy: ['b'] }, [{ itemKey: 'beef', batch: null, storeIds: ['b'] }], 'declined'],
  ['a hold on the store itself', store('b', 41.5), shelf(20), {}, [{ itemKey: 'beef', batch: null, storeIds: ['b'] }], 'safety-hold'],
  ['a hold on the batch elsewhere', store('b', 41.5), shelf(20), {}, [{ itemKey: 'beef', batch: 'P1', storeIds: ['x'] }], 'safety-hold'],
  ['a hold on a batch in the mixed list', store('b', 41.5), shelf(20, { batch: null, batches: ['P0', 'P1'] }), {}, [{ itemKey: 'beef', batch: 'P1', storeIds: ['x'] }], 'safety-hold'],
  ['a hold on another batch does not count', store('b', 41.5), shelf(20), {}, [{ itemKey: 'beef', batch: 'P9', storeIds: ['x'] }], null],
  ['a hold on another item does not count', store('b', 41.5), shelf(20), {}, [{ itemKey: 'milk', batch: 'P1', storeIds: ['b'] }], null],
  ['no spare at the minimum', store('b', 41.5), shelf(2), {}, [], 'no-spare'],
  ['no spare once reserved', store('b', 41.5), shelf(6, { reserved: 4 }), {}, [], 'no-spare'],
  ['no spare without the item', store('b', 41.5), { items: {} }, {}, [], 'no-spare'],
  ['no spare without any count', store('b', 41.5), undefined, {}, [], 'no-spare'],
  ['some spare is enough to be a candidate', store('b', 41.5), shelf(3), {}, [], null],
];
for (const [name, donor, stock, over, holds, reason] of REASONS) {
  test(`exclusionReason: ${name}`, () => {
    assert.equal(exclusionReason({ donor, stock, request: { ...ask, ...over }, holds }), reason);
  });
}

test('rankDonors returns nothing when the requesting store is unknown', () => {
  const result = rankDonors({ request: { ...ask, storeId: 'ghost' }, stores: [store('b', 41.5)], stockByStore: { b: shelf(20) } });
  assert.deepEqual(result, { candidates: [], excluded: [] });
});

const TIES = [
  ['equal distance: more spare first', [store('x', 41.51), store('y', 41.51)], { x: shelf(10), y: shelf(20) }, ['y', 'x']],
  ['equal distance and spare: by id', [store('y', 41.51), store('x', 41.51)], { x: shelf(10), y: shelf(10) }, ['x', 'y']],
  ['a covering far store beats a partial near one', [store('near', 41.501), store('far', 41.7)], { near: shelf(4), far: shelf(30) }, ['far', 'near']],
  ['among covering stores nearest wins', [store('far', 41.7), store('near', 41.52)], { near: shelf(8), far: shelf(30) }, ['near', 'far']],
  ['among partial stores nearest wins', [store('far', 41.7), store('near', 41.52)], { near: shelf(4), far: shelf(5) }, ['near', 'far']],
];
for (const [name, donors, stockByStore, order] of TIES) {
  test(`rankDonors order: ${name}`, () => {
    const stores = [store('me', 41.5), ...donors];
    const { candidates } = rankDonors({ request: ask, stores, stockByStore: { me: shelf(0), ...stockByStore } });
    assert.deepEqual(candidates.map((c) => c.storeId), order);
  });
}

const SPLITS = [
  [10, [{ storeId: 'a', spare: 4, distanceKm: 1 }, { storeId: 'b', spare: 10, distanceKm: 2 }], [['a', 4], ['b', 6]]],
  [4, [{ storeId: 'a', spare: 4, distanceKm: 1 }, { storeId: 'b', spare: 10, distanceKm: 2 }], [['a', 4]]],
  [3, [{ storeId: 'b', spare: 10, distanceKm: 2 }, { storeId: 'a', spare: 4, distanceKm: 1 }], [['a', 3]]],
  [15, [{ storeId: 'a', spare: 4, distanceKm: 1 }, { storeId: 'b', spare: 10, distanceKm: 2 }], null],
  [14, [{ storeId: 'c', spare: 5, distanceKm: 3 }, { storeId: 'a', spare: 4, distanceKm: 1 }, { storeId: 'b', spare: 6, distanceKm: 2 }], [['a', 4], ['b', 6], ['c', 4]]],
  [1, [], null],
  [0, [], []],
  [0.3, [{ storeId: 'a', spare: 0.1, distanceKm: 1 }, { storeId: 'b', spare: 0.2, distanceKm: 2 }], [['a', 0.1], ['b', 0.2]]],
];
for (const [quantity, candidates, expected] of SPLITS) {
  test(`planSplit ${quantity} over ${candidates.length} stores`, () => {
    const plan = planSplit(quantity, candidates);
    if (expected === null) return assert.equal(plan, null);
    assert.deepEqual(plan.map((p) => [p.storeId, p.quantity]), expected);
  });
}

test('planSplit does not reorder the list it was given', () => {
  const candidates = [{ storeId: 'b', spare: 1, distanceKm: 2 }, { storeId: 'a', spare: 1, distanceKm: 1 }];
  planSplit(2, candidates);
  assert.deepEqual(candidates.map((c) => c.storeId), ['b', 'a']);
});
