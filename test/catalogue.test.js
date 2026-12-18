import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, KINDS, describeAmount, findItem, matchItem } from '../src/domain/catalogue.js';

test('item keys are unique', () => {
  assert.equal(new Set(CATALOGUE.map((i) => i.key)).size, CATALOGUE.length);
});

test('every kind of sharing has at least one item', () => {
  for (const kind of Object.values(KINDS)) assert.ok(CATALOGUE.some((i) => i.kind === kind));
});

test('finds an item by name or alias', () => {
  assert.equal(matchItem('We are out of BEEF!').key, 'beef');
  assert.equal(matchItem('need cheddar today').key, 'cheese');
});

test('does not match part of a word', () => {
  assert.equal(matchItem('the price is wrong'), undefined);
});

test('returns undefined for unknown keys', () => {
  assert.equal(findItem('gold'), undefined);
});

test('describes amounts in natural words', () => {
  assert.equal(describeAmount('beef', 5), '5 lb of beef');
  assert.equal(describeAmount('milk', 1), '1 gallon of milk');
  assert.equal(describeAmount('cook', 1), '1 cook');
  assert.equal(describeAmount('fryer', 2), '2 fryers');
  assert.equal(describeAmount('order-capacity', 20), 'capacity for 20 orders per hour');
});
