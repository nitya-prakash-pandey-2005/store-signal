import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, KINDS, findItem, matchItem } from '../src/domain/catalogue.js';

test('item keys are unique', () => {
  assert.equal(new Set(CATALOGUE.map((i) => i.key)).size, CATALOGUE.length);
});

test('every kind of sharing has at least one item', () => {
  for (const kind of Object.values(KINDS)) assert.ok(CATALOGUE.some((i) => i.kind === kind));
});

test('finds an item by name or alias', () => {
  assert.equal(matchItem('We are out of PANEER!').key, 'paneer');
  assert.equal(matchItem('need atta today').key, 'flour');
});

test('does not match part of a word', () => {
  assert.equal(matchItem('the price is wrong'), undefined);
});

test('returns undefined for unknown keys', () => {
  assert.equal(findItem('gold'), undefined);
});
