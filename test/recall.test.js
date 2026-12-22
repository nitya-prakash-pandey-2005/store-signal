import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLUMNS, DISCLAIMER, HOLDER_COLUMNS, csvField, csvRow, fdaDate, ftlCategory, recallPack, toCsv,
} from '../src/domain/recall.js';
import { CATALOGUE } from '../src/domain/catalogue.js';
import { sampleStock, sampleStores } from '../src/data/sample.js';

const stores = sampleStores();
const stock = sampleStock(stores);
const DAY = 86_400_000;

/** Minimal RFC 4180 reader, so tests check what a spreadsheet would see. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\r' && text[i + 1] === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; }
    else field += c;
  }
  row.push(field);
  rows.push(row);
  return rows;
}

const holdersOf = (itemKey, batch) =>
  stock.filter((s) => s.items[itemKey]?.batch === batch).map((s) => s.storeId);

const transfer = (id, donorId, storeId, at, over = {}) => ({
  id, issueKey: `SIG-${id}`, kind: 'stock', donorId, storeId, itemKey: 'beef', quantity: 6,
  batches: ['BE-203'], status: 'RECEIVED', history: [{ status: 'RECEIVED', at }], ...over,
});

// ---- Food Traceability List: never overclaim ----

const ON_LIST = { lettuce: 'Leafy greens', tomato: 'Tomatoes' };
for (const item of CATALOGUE) {
  test(`FTL category for ${item.key} is honest`, () => {
    const got = ftlCategory(item.key);
    if (ON_LIST[item.key]) assert.equal(got, ON_LIST[item.key]);
    else assert.match(got, /^Not on FTL/);
  });
}

for (const key of ['beef', 'chicken']) {
  test(`${key} is marked as USDA-regulated, not on the FDA list`, () => {
    assert.equal(ftlCategory(key), 'Not on FTL (USDA-regulated)');
  });
}

for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', 'unknown']) {
  test(`FTL lookup is not fooled by the key ${JSON.stringify(key)}`, () => {
    assert.equal(ftlCategory(key), 'Not on FTL');
  });
}

// ---- Dates in FDA's mm/dd/yyyy format, UTC ----

const DATES = [
  [Date.UTC(2026, 11, 22, 23, 59), '12/22/2026'],
  [Date.UTC(2026, 0, 1, 0, 0), '01/01/2026'],
  [Date.UTC(2028, 6, 20, 12), '07/20/2028'],
  [Date.UTC(2024, 1, 29), '02/29/2024'],
  [0, '01/01/1970'],
];
for (const [at, want] of DATES) {
  test(`fdaDate(${at}) is ${want}`, () => assert.equal(fdaDate(at), want));
}
for (const bad of [null, undefined, NaN, Infinity, -Infinity]) {
  test(`fdaDate(${String(bad)}) is empty, never "Invalid Date"`, () => assert.equal(fdaDate(bad), ''));
}

// ---- CSV safety (red team: spreadsheet formula injection, CWE-1236) ----

for (const lead of ['=', '+', '-', '@', '\t', '\r']) {
  const payload = `${lead}HYPERLINK("http://evil.example","x")`;
  test(`a field starting with ${JSON.stringify(lead)} cannot run as a formula`, () => {
    const [value] = parseCsv(csvField(payload))[0];
    assert.equal(value[0], "'");
    assert.equal(value.slice(1), payload);
  });
}

const SAFE = ['SIG-11', 'BE-203', '6', 'Brightfork Old Town', '41.911, -87.637', '12/22/2026', ''];
for (const value of SAFE) {
  test(`ordinary value ${JSON.stringify(value)} is kept exactly`, () => {
    assert.equal(parseCsv(csvField(value))[0][0], value);
  });
}

const AWKWARD = ['say "hi"', 'a,b,c', 'line\nbreak', 'both "quotes", commas', '""', ',', 'tail "'];
for (const value of AWKWARD) {
  test(`awkward value ${JSON.stringify(value)} survives a round trip`, () => {
    assert.deepEqual(parseCsv(csvRow(['x', value, 'y']))[0], ['x', value, 'y']);
  });
}

test('null and undefined become empty fields, never the words', () => {
  assert.deepEqual(parseCsv(csvRow([null, undefined, 0]))[0], ['', '', '0']);
});

test('toCsv puts the header first and uses CRLF line endings', () => {
  const text = toCsv(['A', 'B'], [[1, 2], [3, 4]]);
  assert.equal(text.split('\r\n').length, 3);
  assert.deepEqual(parseCsv(text), [['A', 'B'], ['1', '2'], ['3', '4']]);
});

test('columns cover every receiving Key Data Element of 21 CFR 1.1345(a)', () => {
  for (const kde of ['Traceability Lot Code', 'Quantity', 'Unit of Measure', 'Product Description', 'From Location', 'To Location', 'Date (mm/dd/yyyy, UTC)', 'Traceability Lot Code Source Reference', 'Reference Document Type', 'Reference Document Number']) {
    assert.ok(COLUMNS.includes(kde), kde);
  }
  assert.ok(Object.isFrozen(COLUMNS));
  assert.ok(Object.isFrozen(HOLDER_COLUMNS));
});

// ---- The pack on the sample chain ----

const LOTS = [...new Set(stock.flatMap((s) => Object.entries(s.items).filter(([, e]) => e.batch).map(([k, e]) => `${k}|${e.batch}`)))];

for (const lot of LOTS) {
  const [itemKey, batch] = lot.split('|');
  test(`recall pack for ${lot} lists exactly the stores that hold it`, () => {
    const pack = recallPack({ itemKey, batch, stock, stores, chain: 'Brightfork Burgers' });
    const want = holdersOf(itemKey, batch);
    assert.deepEqual(pack.stores, want);
    assert.equal(pack.holders.length, want.length);
    const parsed = parseCsv(pack.holdersCsv);
    assert.deepEqual(parsed[0], [...HOLDER_COLUMNS]);
    assert.equal(parsed.length, want.length + 1);
    for (const row of parsed.slice(1)) {
      assert.equal(row.length, HOLDER_COLUMNS.length);
      assert.equal(row[3], batch);
      assert.match(row[0], /^Brightfork Burgers - Brightfork /);
    }
    assert.deepEqual(parseCsv(pack.csv), [[...COLUMNS]]);
    assert.ok(pack.gaps.some((g) => /No transfers/.test(g)));
    assert.equal(pack.disclaimer, DISCLAIMER);
  });
}

test('beef BE-203 is held by 34 stores, as in the judges story', () => {
  assert.equal(recallPack({ itemKey: 'beef', batch: 'BE-203', stock, stores }).stores.length, 34);
});

test('every transfer gives one shipping and one receiving row', () => {
  const [a, b, c] = holdersOf('beef', 'BE-203');
  const requests = [transfer('1', a, b, DAY * 3), transfer('2', b, c, DAY)];
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests, stores });
  const rows = parseCsv(pack.csv).slice(1);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((r) => r[0]), ['Shipping', 'Receiving', 'Shipping', 'Receiving']);
  assert.deepEqual(rows.map((r) => r[13]), ['SIG-2', 'SIG-2', 'SIG-1', 'SIG-1']);
  assert.equal(rows[0][10], fdaDate(DAY));
  assert.equal(rows[0][5], 'Not on FTL (USDA-regulated)');
  assert.ok(!pack.gaps.some((g) => /No transfers/.test(g)));
});

for (const status of ['OPEN', 'WAITING_FOR_STORE', 'APPROVED', 'ESCALATED', 'CANCELLED']) {
  test(`a ${status} transfer is not in the regulator file`, () => {
    const [a, b] = holdersOf('beef', 'BE-203');
    const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [transfer('9', a, b, DAY, { status })], stores });
    assert.equal(pack.rows.length, 0);
  });
}

for (const status of ['RECEIVED', 'RETURNED']) {
  test(`a ${status} transfer is in the regulator file`, () => {
    const [a, b] = holdersOf('beef', 'BE-203');
    const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [transfer('9', a, b, DAY, { status })], stores });
    assert.equal(pack.rows.length, 2);
  });
}

test('a transfer of another batch or item stays out', () => {
  const [a, b] = holdersOf('beef', 'BE-203');
  const requests = [transfer('1', a, b, DAY, { batches: ['BE-201'] }), transfer('2', a, b, DAY, { itemKey: 'chicken' })];
  assert.equal(recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests, stores }).rows.length, 0);
});

test('a lettuce lot is marked as on the Food Traceability List', () => {
  const lot = LOTS.find((l) => l.startsWith('lettuce|'));
  const [itemKey, batch] = lot.split('|');
  const pack = recallPack({ itemKey, batch, stock, stores });
  assert.equal(pack.onFoodTraceabilityList, true);
  assert.equal(pack.ftl, 'Leafy greens');
});

test('the supplier gap is always reported, never invented', () => {
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, stores });
  assert.ok(pack.gaps[0].startsWith('Supplier'));
  for (const row of pack.rows) assert.equal(row[11], '');
});

test('a store name written as a formula is defused in the file', () => {
  const [a, b] = holdersOf('beef', 'BE-203');
  const evil = stores.map((s) => (s.id === a ? { ...s, name: '=cmd|"/c calc"!A1' } : s));
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [transfer('1', a, b, DAY)], stores: evil });
  const rows = parseCsv(pack.csv).slice(1);
  assert.equal(rows[0][6], "'=cmd|\"/c calc\"!A1");
  for (const row of parseCsv(pack.holdersCsv).slice(1)) assert.ok(!/^[=+\-@]/.test(row[0]));
});

test('a store missing from the directory is reported as a gap', () => {
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, stores: stores.slice(0, 10) });
  assert.ok(pack.gaps.some((g) => /no location description/.test(g)));
});

test('an unknown lot gives an empty pack, not an error', () => {
  const pack = recallPack({ itemKey: 'beef', batch: 'ZZ-999', stock, stores });
  assert.deepEqual(pack.stores, []);
  assert.equal(pack.rows.length, 0);
});

test('the pack does not change its inputs', () => {
  const [a, b] = holdersOf('beef', 'BE-203');
  const requests = [transfer('1', a, b, DAY)];
  const before = JSON.stringify({ stock, requests, stores });
  recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests, stores });
  assert.equal(JSON.stringify({ stock, requests, stores }), before);
});

test('a lot still in transit gives a shipping row with the send date, and no receiving row', () => {
  const [a] = holdersOf('beef', 'BE-203');
  const b = stores.find((s) => !holdersOf('beef', 'BE-203').includes(s.id)).id;
  const sent = transfer('5', a, b, null, { status: 'SENT', history: [{ status: 'SENT', at: DAY * 2 }] });
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [sent], stores });
  assert.equal(pack.rows.length, 1);
  assert.equal(pack.rows[0][0], 'Shipping');
  assert.equal(pack.rows[0][10], fdaDate(DAY * 2));
  assert.ok(pack.stores.includes(b), 'the store the lot is driving to must be warned');
  const row = parseCsv(pack.holdersCsv).slice(1).find((r) => r[1] === stores.find((s) => s.id === b).area);
  assert.equal(row[5], 'In transit');
});

test('shipping uses the send date and receiving uses the receipt date', () => {
  const [a, b] = holdersOf('beef', 'BE-203');
  const moved = transfer('6', a, b, DAY * 3, { history: [{ status: 'SENT', at: DAY }, { status: 'RECEIVED', at: DAY * 3 }] });
  const [ship, receive] = recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [moved], stores }).rows;
  assert.equal(ship[10], fdaDate(DAY));
  assert.equal(receive[10], fdaDate(DAY * 3));
});

test('quantity on hand is per lot: a shelf mixing batches is not counted as this lot', () => {
  const [a] = holdersOf('beef', 'BE-203');
  const mixed = stock.map((s) => (s.storeId === a ? { ...s, items: { ...s.items, beef: { ...s.items.beef, batch: null, batches: ['BE-203', 'BE-201'] } } } : s));
  const pack = recallPack({ itemKey: 'beef', batch: 'BE-203', stock: mixed, stores });
  const row = parseCsv(pack.holdersCsv).slice(1).find((r) => r[1] === stores.find((s) => s.id === a).area);
  assert.equal(row[5], 'Mixed with other batches');
});

test('an empty shelf does not count as holding the lot', () => {
  const [a] = holdersOf('beef', 'BE-203');
  const empty = stock.map((s) => (s.storeId === a ? { ...s, items: { ...s.items, beef: { ...s.items.beef, quantity: 0 } } } : s));
  assert.ok(!recallPack({ itemKey: 'beef', batch: 'BE-203', stock: empty, stores }).stores.includes(a));
});

for (const [lat, lon] of [[-33.87, 151.21], [-23.55, -46.63], [51.5, -0.12]]) {
  test(`real coordinates ${lat}, ${lon} are exported unchanged, not as a defused formula`, () => {
    const [a, b] = holdersOf('beef', 'BE-203');
    const far = stores.map((s) => (s.id === a ? { ...s, lat, lon } : s));
    const rows = parseCsv(recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [transfer('7', a, b, DAY)], stores: far }).csv).slice(1);
    assert.equal(rows[0][7], `${lat}, ${lon}`);
  });
}

test('a forged {raw} object in transfer data cannot skip the formula guard', () => {
  const [a, b] = holdersOf('beef', 'BE-203');
  const forged = transfer('8', a, b, DAY, { quantity: { raw: '=1+1' } });
  const rows = parseCsv(recallPack({ itemKey: 'beef', batch: 'BE-203', stock, requests: [forged], stores }).csv).slice(1);
  assert.ok(!rows[0][2].startsWith('='));
});
