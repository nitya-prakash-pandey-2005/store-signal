import test from 'node:test';
import assert from 'node:assert/strict';
import { matchStore, matchQuantity, matchCategory, matchBatch, parseTicket, withMissing, mergeFacts } from '../src/domain/parse.js';

const stores = [
  { id: 'a', area: 'Pimple' }, { id: 'b', area: 'Pimple Saudagar' }, { id: 'c', area: 'Austin' },
  { id: 'h', area: 'Hinjewadi' }, { id: 'r', area: 'Round Rock' },
];

const STORE_CASES = [
  ['Round Rock needs beef', 'r'], ['round-rock out of milk', 'r'], ['AUSTIN needs buns', 'c'],
  ['Austin sends to Round Rock', 'c'], ['Round Rock asks Austin', 'r'], ['pimple saudagar fridge broken', 'b'],
  ['Pimple, Saudagar needs oil', 'b'], ['Pimple store needs oil', 'a'], ['help at hinjewadi!', 'h'],
  ['Austinville is out of beef', undefined], ['Rock needs fries', undefined], ['', undefined], ['Nashik needs milk', undefined],
];
for (const [text, id] of STORE_CASES) {
  test(`matchStore(${JSON.stringify(text)}) is ${id ?? 'no store'}`, () => assert.equal(matchStore(text, stores)?.id, id));
}

test('matchStore with no stores finds nothing', () => assert.equal(matchStore('Austin', []), undefined));

const QUANTITIES = [
  ['5 lb beef', 5], ['need 12 cooks', 12], ['need 15kg', 15], ['need 1.5 gallons', 1.5], ['order 100 buns', 100],
  ['need 7, fast', 7], ['need 8.', 8], ['need 0 beef', 0], ['by 6 pm need 4 lb', 4], ['7am delivery, need 9 lb', 9],
  ['need 3 at 5 pm', 3], ['by 6pm need beef', undefined], ['at 10:30 need beef', undefined], ['in 30 minutes', undefined],
  ['in 2 hours', undefined], ['3 stores need beef', undefined], ['beef40 please', undefined], ['', undefined],
  [null, undefined], ['5 AM delivery', undefined], ['wait 1 hour', undefined], ['need 5-6 lb', undefined], ['call 1 minute later', undefined],
];
for (const [text, q] of QUANTITIES) {
  test(`matchQuantity(${JSON.stringify(text)}) is ${q}`, () => assert.equal(matchQuantity(text), q));
}

const CATEGORIES = [
  ['the beef smells sour', 'food-safety'], ['milk has spoiled', 'food-safety'], ['spoilt cheese', 'food-safety'],
  ['rotten tomatoes', 'food-safety'], ['mouldy buns', 'food-safety'], ['moldy bread', 'food-safety'],
  ['slimy chicken', 'food-safety'], ['stale fries', 'food-safety'], ['expired milk', 'food-safety'],
  ['possible contamination in lettuce', 'food-safety'], ['beef is past its date', 'food-safety'],
  ['milk is past the use by date', 'food-safety'], ['buns past their sell by date', 'food-safety'],
  ['the POS is frozen', 'pos-it'], ['internet is down', 'pos-it'], ['wifi keeps dropping', 'pos-it'],
  ['cannot login to the till', 'pos-it'], ['software update failed', 'pos-it'],
  ['payment failed twice', 'payment'], ['customer wants a refund', 'payment'], ['card reader offline', 'payment'], ['card machine is broken', 'payment'],
  ['delivery app not working', 'online-orders'], ['online orders are stuck', 'online-orders'], ['no online order came in', 'online-orders'],
  ['fridge too warm', 'equipment'], ['freezer alarm', 'equipment'], ['oven will not heat', 'equipment'],
  ['the fryer is broken', 'equipment'], ['grill not working', 'equipment'], ['need a repair today', 'equipment'],
  ['late delivery again', 'supply'], ['delivery is late', 'supply'], ['delivery late by an hour', 'supply'],
  ['buns not delivered', 'supply'], ['boxes arrived damaged', 'supply'],
  ['no electricity since noon', 'building'], ['power cut', 'building'], ['no water in the sink', 'building'],
  ['roof leaking', 'building'], ['licence expires soon', 'building'], ['license check tomorrow', 'building'], ['pests in the storeroom', 'building'],
  ['a guest complained', 'complaint'], ['angry customer at the counter', 'complaint'],
  ['customer says beef is rotten', 'food-safety'], ['customer complained about the wifi', 'pos-it'], ['fridge leaking water', 'equipment'],
  ['We need 5 lb rice', undefined], ['Austin needs 2 cooks tonight', undefined], ['delivery was late', undefined],
  ['position open for cashier', undefined], ['powerful fryer wanted', undefined], ['watermelon for staff', undefined],
];
for (const [text, category] of CATEGORIES) {
  test(`matchCategory(${JSON.stringify(text)}) is ${category ?? 'none'}`, () => assert.equal(matchCategory(text), category));
}

const BATCHES = [
  ['batch BE-201', 'BE-201'], ['Batch #77', '77'], ['batch: ch-12', 'CH-12'], ['batch number 4451', '4451'],
  ['batch no 9', '9'], ['batch No.12', '12'], ['Batch#B7', 'B7'], ['batch x-9y', 'X-9Y'], ['Batch:   CH-77', 'CH-77'],
  ['from batch pn-204 today', 'PN-204'], ['batch 2024-01-A', '2024-01-A'],
  ['batch abc', undefined], ['batches 5', undefined], ['rebatch 5', undefined], ['no batch given', undefined], [null, undefined],
];
for (const [text, batch] of BATCHES) {
  test(`matchBatch(${JSON.stringify(text)}) is ${batch ?? 'none'}`, () => assert.equal(matchBatch(text), batch));
}

const pick = (t) => ({ type: t.type, storeId: t.storeId, itemKey: t.itemKey, batch: t.batch, category: t.category, quantity: t.quantity, ranOut: t.ranOut, unit: t.unit, missing: t.missing });
const shortage = (over) => ({ type: 'shortage', storeId: undefined, itemKey: undefined, batch: undefined, category: undefined, quantity: undefined, ranOut: false, unit: undefined, missing: [], ...over });
const problem = (over) => ({ type: 'problem', storeId: undefined, itemKey: undefined, batch: undefined, quantity: undefined, ranOut: undefined, unit: undefined, missing: [], ...over });

const TICKETS = [
  ['Hinjewadi needs 3 cooks', shortage({ storeId: 'h', itemKey: 'cook', quantity: 3, unit: 'person' })],
  ['Round Rock ran out of fries', shortage({ storeId: 'r', itemKey: 'fries', ranOut: true, unit: 'lb', missing: ['quantity'] })],
  ['Austin fridge is broken', problem({ storeId: 'c', category: 'equipment' })],
  ['Austin chicken smells off, batch CH-12', problem({ storeId: 'c', itemKey: 'chicken', batch: 'CH-12', category: 'food-safety' })],
  ['mouldy cheese, batch ch-9', problem({ itemKey: 'cheese', batch: 'CH-9', category: 'food-safety', missing: ['store'] })],
  ['need 10 lb onions', shortage({ itemKey: 'onion', quantity: 10, unit: 'lb', missing: ['store'] })],
  ['Pimple Saudagar billing is down', problem({ storeId: 'b', category: 'pos-it' })],
  ['Austin needs 4 gallons of oil', shortage({ storeId: 'c', itemKey: 'cooking-oil', quantity: 4, unit: 'gallon' })],
  ['Round Rock sold out of buns, need 20', shortage({ storeId: 'r', itemKey: 'buns', quantity: 20, ranOut: true, unit: 'pack' })],
  ['hello', shortage({ missing: ['store', 'item', 'quantity'] })],
  ['Austin needs 0 beef', shortage({ storeId: 'c', itemKey: 'beef', quantity: 0, unit: 'lb', missing: ['quantity'] })],
  ['Austin needs beef by 6 pm', shortage({ storeId: 'c', itemKey: 'beef', unit: 'lb', missing: ['quantity'] })],
  ['Austin customer complained about cold fries', problem({ storeId: 'c', itemKey: 'fries', category: 'complaint' })],
  ['Hinjewadi no more milk need 2', shortage({ storeId: 'h', itemKey: 'milk', quantity: 2, ranOut: true, unit: 'gallon' })],
  ['Round Rock power cut', problem({ storeId: 'r', category: 'building' })],
  ['rotten food somewhere', problem({ category: 'food-safety', missing: ['store', 'item'] })],
  ['Pimple needs 2 griddles', shortage({ storeId: 'a', quantity: 2, missing: ['item'] })],
  ['Pimple needs 1 griddle', shortage({ storeId: 'a', itemKey: 'grill', quantity: 1, unit: 'unit' })],
  ['Austin delivery app down', problem({ storeId: 'c', category: 'online-orders' })],
  ['Hinjewadi need 30 orders capacity', shortage({ storeId: 'h', itemKey: 'order-capacity', quantity: 30, unit: 'orders per hour' })],
];
for (const [text, expected] of TICKETS) {
  test(`parseTicket(${JSON.stringify(text)})`, () => assert.deepEqual(pick(parseTicket(text, stores)), expected));
}

const RAN_OUT = [
  ['Austin is out of beef', true], ['Austin runs out of beef', true], ['Austin running out of beef', true],
  ['Austin will run out of beef', true], ['Austin has none left of beef', true], ['nothing left of beef at Austin', true],
  ['Austin finished the beef', true], ['beef sold out at Austin', true],
  ['Austin beef machine out of order', false], ['Austin running low on beef', false], ['Austin beef nearly empty', false],
];
for (const [text, ranOut] of RAN_OUT) {
  test(`"${text}" ${ranOut ? 'means' : 'does not mean'} the store ran out`, () => assert.equal(parseTicket(text, stores).ranOut, ranOut));
}

const MISSING = [
  ['beef 10001 is too many', { type: 'shortage', storeId: 'a', itemKey: 'beef', quantity: 10_001 }, { quantity: undefined, missing: ['quantity'] }],
  ['beef 10000 is fine', { type: 'shortage', storeId: 'a', itemKey: 'beef', quantity: 10_000 }, { quantity: 10_000, missing: [] }],
  ['fryer 101 is too many', { type: 'shortage', storeId: 'a', itemKey: 'fryer', quantity: 101 }, { quantity: undefined, missing: ['quantity'] }],
  ['cooks 100 is fine', { type: 'shortage', storeId: 'a', itemKey: 'cook', quantity: 100 }, { quantity: 100, missing: [] }],
  ['orders 1001 is too many', { type: 'shortage', storeId: 'a', itemKey: 'order-capacity', quantity: 1001 }, { quantity: undefined, missing: ['quantity'] }],
  ['lower-case batch is asked again', { type: 'problem', category: 'equipment', storeId: 'a', batch: 'be-201' }, { batch: undefined, missing: [] }],
  ['printed batch is kept', { type: 'problem', category: 'equipment', storeId: 'a', batch: 'BE-201' }, { batch: 'BE-201', missing: [] }],
  ['batch with a semicolon is dropped', { type: 'problem', category: 'supply', storeId: 'a', batch: 'BE;1' }, { batch: undefined, missing: [] }],
  ['food safety needs an item', { type: 'problem', category: 'food-safety', storeId: 'a' }, { missing: ['item'] }],
  ['equipment problem needs no item', { type: 'problem', category: 'equipment', storeId: 'a' }, { missing: [] }],
  ['a problem needs a store', { type: 'problem', category: 'payment' }, { missing: ['store'] }],
  ['a shortage with nothing needs everything', { type: 'shortage' }, { missing: ['store', 'item', 'quantity'] }],
  ['negative quantity counts as missing', { type: 'shortage', storeId: 'a', itemKey: 'milk', quantity: -2 }, { quantity: -2, missing: ['quantity'] }],
];
for (const [label, input, expected] of MISSING) {
  test(`withMissing: ${label}`, () => {
    const out = withMissing(input);
    for (const [k, v] of Object.entries(expected)) assert.deepEqual(out[k], v, k);
  });
}

const written = (text) => parseTicket(text, stores);
const photo = (over) => ({ kind: 'shortage', itemKey: undefined, storeText: '', description: 'seen', blocking: false, ...over });

test('mergeFacts without a photo returns the written facts unchanged', () => {
  const w = written('Austin needs 5 lb beef');
  assert.equal(mergeFacts(w, null, stores), w);
});

test('mergeFacts marks a vague message with an unclear photo as unclear', () => {
  assert.equal(mergeFacts(written('hello there'), photo({ kind: 'unclear' }), stores).unclear, true);
});

test('mergeFacts keeps a clear message when the photo is unclear', () => {
  const w = written('Austin needs 5 lb beef');
  assert.equal(mergeFacts(w, photo({ kind: 'unclear' }), stores), w);
});

test('a photo of a broken machine turns a shortage message into a problem', () => {
  const m = mergeFacts(written('Austin help'), photo({ kind: 'equipment' }), stores);
  assert.deepEqual([m.type, m.category, m.storeId], ['problem', 'equipment', 'c']);
});

test('written category wins over the photo kind', () => {
  const m = mergeFacts(written('Austin billing is down'), photo({ kind: 'equipment' }), stores);
  assert.equal(m.category, 'pos-it');
});

test('the store can come from text in the photo', () => {
  const m = mergeFacts(written('need 5 lb beef'), photo({ storeText: 'ROUND ROCK store' }), stores);
  assert.deepEqual([m.storeId, m.missing], ['r', []]);
});

test('written batch wins over the photo batch', () => {
  const m = mergeFacts(written('Austin beef smells, batch BE-1'), photo({ kind: 'food-safety', batch: 'BE-2' }), stores);
  assert.equal(m.batch, 'BE-1');
});

test('photo fills the item, quantity and ran-out for a shortage', () => {
  const m = mergeFacts(written('Austin help'), photo({ itemKey: 'milk', quantity: 3, ranOut: true }), stores);
  assert.deepEqual([m.type, m.itemKey, m.quantity, m.ranOut, m.unit, m.missing], ['shortage', 'milk', 3, true, 'gallon', []]);
});

test('photo description and blocking flag are kept', () => {
  const m = mergeFacts(written('Austin fryer'), photo({ description: 'Fryer smoking', blocking: true, kind: 'equipment' }), stores);
  assert.deepEqual([m.seen, m.blocking], ['Fryer smoking', true]);
});
