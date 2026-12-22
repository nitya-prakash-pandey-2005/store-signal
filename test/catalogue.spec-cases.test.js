import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, KINDS, findItem, matchItem, isLoan, withUnit, describeAmount } from '../src/domain/catalogue.js';

const { STOCK, EQUIPMENT, STAFF, ORDERS } = KINDS;

const BY_KEY = [
  ['beef', 'Beef', STOCK, 'lb', 6],
  ['chicken', 'Chicken', STOCK, 'lb', 4],
  ['cheese', 'Cheese', STOCK, 'lb', 5],
  ['buns', 'Burger buns', STOCK, 'pack', 3],
  ['fries', 'Fries', STOCK, 'lb', 2],
  ['lettuce', 'Lettuce', STOCK, 'lb', 2],
  ['tomato', 'Tomatoes', STOCK, 'lb', 2],
  ['onion', 'Onions', STOCK, 'lb', 1],
  ['cooking-oil', 'Cooking oil', STOCK, 'gallon', 12],
  ['milk', 'Milk', STOCK, 'gallon', 4],
  ['fryer', 'Fryer', EQUIPMENT, 'unit', 0],
  ['grill', 'Countertop grill', EQUIPMENT, 'unit', 0],
  ['receipt-printer', 'Receipt printer', EQUIPMENT, 'unit', 0],
  ['cook', 'Cook', STAFF, 'person', 0],
  ['cashier', 'Cashier', STAFF, 'person', 0],
  ['helper', 'Kitchen helper', STAFF, 'person', 0],
  ['order-capacity', 'Order capacity', ORDERS, 'orders per hour', 0],
];

test('catalogue holds exactly the 17 documented items with unique keys', () => {
  assert.equal(CATALOGUE.length, BY_KEY.length);
  assert.equal(new Set(CATALOGUE.map((i) => i.key)).size, CATALOGUE.length);
});

for (const [key, name, kind, unit, unitCost] of BY_KEY) {
  test(`findItem("${key}") returns ${name} as ${kind} in ${unit}`, () => {
    const found = findItem(key);
    assert.deepEqual([found.key, found.name, found.kind, found.unit, found.unitCost], [key, name, kind, unit, unitCost]);
    assert.ok(Object.isFrozen(found));
  });
}

for (const key of ['Beef', 'BEEF', 'rice', '', undefined, null, 'patties', 'Burger buns', 'cooking oil', ' beef', 'receipt printer']) {
  test(`findItem(${JSON.stringify(key)}) finds nothing (exact key lookup only)`, () => {
    assert.equal(findItem(key), undefined);
  });
}

for (const [key, name] of BY_KEY) {
  test(`matchItem finds ${key} by its name "${name}" in a sentence`, () => {
    assert.equal(matchItem(`we need ${name} please`)?.key, key);
  });
}

const KEY_ONLY = [['tomato', 'tomato'], ['onion', 'onion'], ['grill', 'grill'], ['helper', 'helper'], ['cooking-oil', 'cooking-oil'], ['receipt-printer', 'receipt-printer'], ['order-capacity', 'order-capacity'], ['buns', 'buns']];
for (const [text, key] of KEY_ONLY) {
  test(`matchItem finds ${key} by its key spelling "${text}"`, () => {
    assert.equal(matchItem(`short on ${text} today`)?.key, key);
  });
}

const ALIASES = [
  ['patties', 'beef'], ['burger meat', 'beef'], ['wings', 'chicken'], ['cheddar', 'cheese'], ['bread', 'buns'],
  ['french fries', 'fries'], ['tomatoes', 'tomato'], ['onions', 'onion'], ['oil', 'cooking-oil'], ['fryer oil', 'cooking-oil'],
  ['griddle', 'grill'], ['printer', 'receipt-printer'], ['cooks', 'cook'], ['chef', 'cook'], ['chefs', 'cook'],
  ['cashiers', 'cashier'], ['helpers', 'helper'], ['orders', 'order-capacity'],
];
for (const [alias, key] of ALIASES) {
  test(`matchItem finds ${key} by alias "${alias}"`, () => {
    assert.equal(matchItem(`Austin is low on ${alias}`)?.key, key);
  });
}

const TRICKY = [
  ['fryer oil is running low', 'cooking-oil', 'longer alias beats the fryer item'],
  ['cheese burger buns', 'buns', 'longest name wins over an earlier shorter one'],
  ['beef and chicken', 'chicken', 'longest name wins, not the first'],
  ['BEEF!!!', 'beef', 'upper case and punctuation are ignored'],
  ['milk,', 'milk', 'trailing comma is ignored'],
  ['Receipt-Printer jammed', 'receipt-printer', 'hyphen counts as a space'],
  ['kitchen   helper', 'helper', 'repeated spaces collapse'],
  ['order capacity', 'order-capacity', 'full name of the orders item'],
  ['(lettuce)', 'lettuce', 'brackets are ignored'],
];
for (const [text, key, why] of TRICKY) {
  test(`matchItem("${text}") is ${key}: ${why}`, () => {
    assert.equal(matchItem(text)?.key, key);
  });
}

for (const text of ['beefy taste', 'chickens', 'oils', 'cookies', 'rice and beans', '', 'printers', 'grilled', 'milkshake']) {
  test(`matchItem(${JSON.stringify(text)}) finds nothing: whole words only`, () => {
    assert.equal(matchItem(text), undefined);
  });
}

test('matchItem copes with null and undefined', () => {
  assert.equal(matchItem(null), undefined);
  assert.equal(matchItem(undefined), undefined);
});

for (const [kind, loan] of [[STOCK, false], [EQUIPMENT, true], [STAFF, true], [ORDERS, true], [undefined, false], ['', false], [null, false]]) {
  test(`isLoan(${JSON.stringify(kind)}) is ${loan}`, () => assert.equal(isLoan(kind), loan));
}

const UNITS = [
  [1, 'lb', '1 lb'], [5, 'lb', '5 lb'], [1, 'unit', '1 unit'], [2, 'unit', '2 units'], [1, 'gallon', '1 gallon'],
  [3, 'gallon', '3 gallons'], [1, 'person', '1 person'], [4, 'person', '4 people'], [2, 'pack', '2 pack'],
  [0, 'person', '0 people'], [10, 'orders per hour', '10 orders per hour'], [2.5, 'gallon', '2.5 gallons'],
];
for (const [q, unit, text] of UNITS) {
  test(`withUnit(${q}, "${unit}") reads "${text}"`, () => assert.equal(withUnit(q, unit), text));
}

const AMOUNTS = [
  ['beef', 5, '5 lb of beef'], ['buns', 2, '2 pack of burger buns'], ['cooking-oil', 1, '1 gallon of cooking oil'],
  ['milk', 3, '3 gallons of milk'], ['cook', 2, '2 cooks'], ['cook', 1, '1 cook'], ['fryer', 1, '1 fryer'],
  ['grill', 2, '2 countertop grills'], ['helper', 3, '3 kitchen helpers'], ['order-capacity', 20, 'capacity for 20 orders per hour'],
  ['receipt-printer', 2, '2 receipt printers'], ['tomato', 4, '4 lb of tomatoes'], ['cashier', 0, '0 cashiers'],
];
for (const [key, q, text] of AMOUNTS) {
  test(`describeAmount("${key}", ${q}) reads "${text}"`, () => assert.equal(describeAmount(key, q), text));
}

test('catalogue and kinds cannot be changed at run time', () => {
  assert.ok(Object.isFrozen(CATALOGUE));
  assert.ok(Object.isFrozen(KINDS));
});
