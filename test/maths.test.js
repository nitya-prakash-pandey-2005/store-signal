// Checks that the code follows every formula in the README section "The maths behind each answer".
// Each test builds many random cases and compares the code with the formula written out by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spareQuantity } from '../src/domain/inventory.js';
import { rankDonors, planSplit } from '../src/domain/matching.js';
import { distanceKm } from '../src/domain/geo.js';
import { shortageSeverity, SEVERITY, raise, dueAt } from '../src/domain/severity.js';
import { isChainWide, createIncident, relatedReports, signature, WINDOW_MS } from '../src/domain/incidents.js';
import { CATEGORIES } from '../src/domain/problems.js';

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

test('formula 1: spare = max(0, quantity - minimum - reserved)', () => {
  for (let i = 0; i < 500; i++) {
    const e = { quantity: int(0, 40), minimum: int(0, 20), reserved: int(0, 10) };
    assert.equal(spareQuantity(e), Math.max(0, e.quantity - e.minimum - e.reserved));
  }
});

test('formula 2: distance is the haversine great-circle distance', () => {
  // Chicago Loop to O'Hare is about 25 km; one degree of latitude is about 111.2 km.
  assert.ok(Math.abs(distanceKm({ lat: 41.8781, lon: -87.6298 }, { lat: 41.9742, lon: -87.9073 }) - 25.3) < 0.5);
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.19) < 0.01);
});

test('formulas 3 and 4: the store asked is the minimum of (covers all, distance, spare, id) over the stores that may help', () => {
  for (let run = 0; run < 200; run++) {
    const stores = Array.from({ length: 12 }, (_, i) => ({
      id: `S${String(i).padStart(2, '0')}`, name: `S${i}`, open: rnd() > 0.15,
      lat: 41.8 + rnd() * 0.3, lon: -87.8 + rnd() * 0.3,
    }));
    const stockByStore = Object.fromEntries(stores.map((s) => [s.id, { items: { beef: {
      quantity: int(0, 30), minimum: int(0, 12), reserved: int(0, 4), batch: `BE-20${int(0, 3)}` } } }]));
    const request = { storeId: 'S00', itemKey: 'beef', quantity: int(1, 15), declinedBy: rnd() > 0.5 ? ['S03'] : [] };
    const holds = rnd() > 0.5 ? [{ itemKey: 'beef', storeIds: [], batch: 'BE-201' }] : [];
    const o = stores[0];
    // The set of stores that may help, written out from the formula.
    const may = stores.filter((s) => {
      const e = stockByStore[s.id].items.beef;
      return s.id !== o.id && s.open && !request.declinedBy.includes(s.id)
        && !holds.some((h) => h.batch === e.batch) && spareQuantity(e) > 0;
    });
    const key = (s) => {
      const spare = spareQuantity(stockByStore[s.id].items.beef);
      return [spare >= request.quantity ? 0 : 1, Math.round(distanceKm(o, s) * 10) / 10, -spare, s.id];
    };
    const cmp = (a, b) => { for (let i = 0; i < 4; i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; } return 0; };
    const best = [...may].sort((a, b) => cmp(key(a), key(b)))[0];
    const { candidates } = rankDonors({ request, stores, stockByStore, holds });
    assert.deepEqual(candidates.map((c) => c.storeId).sort(), may.map((s) => s.id).sort());
    assert.equal(candidates[0]?.storeId, best?.id);
  }
});

test('formula 5: a split takes min(spare, what is left) from each store, nearest first, and adds up exactly', () => {
  for (let run = 0; run < 300; run++) {
    const cands = Array.from({ length: int(1, 6) }, (_, i) => ({ storeId: `S${i}`, name: `S${i}`, spare: int(1, 10), distanceKm: rnd() * 20 }));
    const Q = int(1, 40);
    const total = cands.reduce((t, c) => t + c.spare, 0);
    const plan = planSplit(Q, cands);
    if (total < Q) { assert.equal(plan, null); continue; }
    assert.equal(plan.reduce((t, p) => t + p.quantity, 0), Q);
    let left = Q;
    for (const [i, c] of [...cands].sort((a, b) => a.distanceKm - b.distanceKm).entries()) {
      if (left <= 0) { assert.equal(plan[i], undefined); break; }
      assert.equal(plan[i].quantity, Math.min(c.spare, left));
      left -= plan[i].quantity;
    }
  }
});

test('formula 6: shortage severity depends only on what is left', () => {
  for (let i = 0; i < 300; i++) {
    const e = { quantity: int(0, 20), minimum: int(0, 15) };
    const want = e.quantity <= 0 ? 'high' : e.quantity < e.minimum ? 'medium' : 'low';
    assert.equal(shortageSeverity(e), want);
    assert.equal(shortageSeverity(e, true), 'critical');
  }
});

test('formulas 7 and 8: chain-wide when enough different stores share a signature in 2 hours, one level more serious', () => {
  assert.equal(WINDOW_MS, 2 * 60 * 60 * 1000);
  for (const [category, c] of Object.entries(CATEGORIES)) {
    for (let n = 1; n <= 4; n++) {
      const reports = Array.from({ length: n }, (_, i) => ({ id: `r${i}`, storeId: `S${i}`, category, itemKey: 'beef', batch: 'BE-203', status: 'OPEN', createdAt: i * 60000 }));
      assert.equal(isChainWide(reports), n >= c.threshold);
      // The same store reporting twice counts once.
      assert.equal(isChainWide([...reports, { ...reports[0], id: 'again' }]), n >= c.threshold);
      if (n >= c.threshold) assert.equal(createIncident({ id: 'I', reports, at: 0 }).severity, raise(c.severity));
    }
  }
  const a = { category: 'food-safety', itemKey: 'beef', batch: 'BE-203', status: 'OPEN', createdAt: 0 };
  assert.equal(relatedReports({ ...a, createdAt: WINDOW_MS }, [a]).length, 1);
  assert.equal(relatedReports({ ...a, createdAt: WINDOW_MS + 1 }, [a]).length, 0);
  assert.equal(relatedReports({ ...a, batch: 'BE-201' }, [a]).length, 0);
  assert.equal(signature(a), 'food-safety|beef|BE-203');
});

test('formula 9: the due time is the report time plus the target for its level', () => {
  for (const [level, s] of Object.entries(SEVERITY)) assert.equal(dueAt(level, 1000), 1000 + s.target);
});

test('the README thresholds and targets match the code', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const part = readme.slice(readme.indexOf('<a id="the-maths-behind-each-answer">'), readme.indexOf('<a id="the-agent-in-rovo">'));
  assert.ok(part.length > 100);
  assert.match(part, /\\theta = 2/);
  assert.match(part, /\\theta = 3/);
  for (const s of Object.values(SEVERITY)) assert.ok(part.includes(s.targetText), s.targetText);
});
