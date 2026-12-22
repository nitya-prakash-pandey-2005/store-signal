#!/usr/bin/env node
/**
 * Benchmark: Store Signal against two simple rules a chain might use instead.
 *
 * Every run is one store asking for food. The run may have a safety hold on one batch of that item
 * (a bad batch that must not travel), some closed stores and one store that already said no.
 *   Simple rule A: ask the nearest store that has any of the item.
 *   Simple rule B: ask the nearest store that has at least the amount.
 *   Store Signal: the first store from rankDonors, the real code the app uses.
 * Each pick is then checked by the same five harm tests, written here, apart from the app code.
 *
 *   npm run benchmark                # 1,000 runs on the 120 sample stores
 */
import { pathToFileURL } from 'node:url';
import { sampleStores, sampleStock } from '../src/data/sample.js';
import { rankDonors } from '../src/domain/matching.js';
import { distanceKm } from '../src/domain/geo.js';

export const FOOD = ['beef', 'chicken', 'cheese', 'buns', 'fries', 'lettuce', 'tomato', 'onion', 'cooking-oil', 'milk'];
export const HARMS = {
  'unsafe-batch': 'sends food from a batch on a safety hold',
  closed: 'asks a store that is closed',
  'said-no': 'asks a store that already said no',
  'below-minimum': 'leaves the other store below its own minimum or takes stock promised to someone else',
  'not-enough': 'asks a store that cannot send what it promised',
};

function random(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** One run: the request, the stores and stock as they are at that moment. */
export function scenario(i, rnd, stores, baseStock) {
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const requester = pick(stores);
  const itemKey = pick(FOOD);
  const quantity = 2 + Math.floor(rnd() * 9);
  const open = new Map(stores.map((s) => [s.id, s.id === requester.id || rnd() > 0.06]));
  const runStores = stores.map((s) => ({ ...s, open: open.get(s.id) }));
  const stockByStore = Object.fromEntries(baseStock.map((st) => [st.storeId, {
    ...st,
    items: { ...st.items, [itemKey]: { ...st.items[itemKey], reserved: rnd() < 0.15 ? 1 + Math.floor(rnd() * 3) : 0 } },
  }]));
  const batches = [...new Set(baseStock.map((st) => st.items[itemKey]?.batch).filter(Boolean))];
  const holds = rnd() < 0.5 ? [{ itemKey, storeIds: [], batch: pick(batches) }] : [];
  const others = runStores.filter((s) => s.id !== requester.id);
  const declinedBy = rnd() < 0.3 ? [[...others].sort((a, b) => distanceKm(requester, a) - distanceKm(requester, b))[0].id] : [];
  return { i, requester, request: { storeId: requester.id, itemKey, quantity, declinedBy }, stores: runStores, stockByStore, holds };
}

/** The harm tests. They read the run directly and use none of the app's rules. */
export function harmsOf(run, storeId, sends) {
  if (!storeId) return [];
  const store = run.stores.find((s) => s.id === storeId);
  const e = run.stockByStore[storeId].items[run.request.itemKey];
  const out = [];
  if (run.holds.some((h) => h.itemKey === run.request.itemKey && h.batch === e.batch)) out.push('unsafe-batch');
  if (!store.open) out.push('closed');
  if (run.request.declinedBy.includes(storeId)) out.push('said-no');
  if (e.quantity - (e.reserved ?? 0) - sends < e.minimum) out.push('below-minimum');
  if (e.quantity < sends) out.push('not-enough');
  return out;
}

const nearest = (run, ok) => run.stores
  .filter((s) => s.id !== run.requester.id && ok(run.stockByStore[s.id].items[run.request.itemKey]))
  .sort((a, b) => distanceKm(run.requester, a) - distanceKm(run.requester, b))[0];

export const RULES = {
  'Simple rule A: nearest store with any': (run) => {
    const s = nearest(run, (e) => e.quantity > 0);
    return { storeId: s?.id, sends: run.request.quantity };
  },
  'Simple rule B: nearest store with enough': (run) => {
    const s = nearest(run, (e) => e.quantity >= run.request.quantity);
    return { storeId: s?.id, sends: run.request.quantity };
  },
  'Store Signal': (run) => {
    const best = rankDonors({ request: run.request, stores: run.stores, stockByStore: run.stockByStore, holds: run.holds }).candidates[0];
    return { storeId: best?.storeId, sends: best ? Math.min(best.spare, run.request.quantity) : 0 };
  },
};

export function benchmark({ runs = 1000, seed = 2026 } = {}) {
  const rnd = random(seed);
  const stores = sampleStores();
  const stock = sampleStock(stores);
  const result = Object.fromEntries(Object.keys(RULES).map((r) => [r, { harmful: 0, byHarm: Object.fromEntries(Object.keys(HARMS).map((h) => [h, 0])), noStore: 0 }]));
  let withHold = 0;
  for (let i = 0; i < runs; i++) {
    const run = scenario(i, rnd, stores, stock);
    if (run.holds.length) withHold++;
    for (const [name, rule] of Object.entries(RULES)) {
      const { storeId, sends } = rule(run);
      if (!storeId) { result[name].noStore++; continue; }
      const harms = harmsOf(run, storeId, sends);
      if (harms.length) result[name].harmful++;
      for (const h of harms) result[name].byHarm[h]++;
    }
  }
  return { runs, withHold, result };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { runs, withHold, result } = benchmark();
  console.log(`\nBenchmark: ${runs} requests on the 120 sample stores, ${withHold} of them with a bad batch on hold\n`);
  const names = Object.keys(RULES);
  console.log('Harm'.padEnd(64) + names.map((n) => n.split(':')[0].padStart(16)).join(''));
  console.log('-'.repeat(64 + 16 * names.length));
  console.log('Harmful picks (any of the below)'.padEnd(64) + names.map((n) => String(result[n].harmful).padStart(16)).join(''));
  for (const [h, text] of Object.entries(HARMS)) console.log(`  ${text}`.slice(0, 63).padEnd(64) + names.map((n) => String(result[n].byHarm[h]).padStart(16)).join(''));
  console.log('No store found'.padEnd(64) + names.map((n) => String(result[n].noStore).padStart(16)).join(''));
  console.log('');
}
