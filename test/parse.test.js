import test from 'node:test';
import assert from 'node:assert/strict';
import * as parse from '../src/domain/parse.js';

const stores = [{ id: 'a', area: 'Pimple' }, { id: 'b', area: 'Pimple Saudagar' }, { id: 'c', area: 'Austin' }];

test('picks the longest matching store name', () => {
  assert.equal(parse.matchStore('Pimple Saudagar is out of milk', stores).id, 'b');
  assert.equal(parse.matchStore('Nashik is out of milk', stores), undefined);
});

test('reads quantities but not times', () => {
  assert.equal(parse.matchQuantity('need 5 lb beef by 6 pm'), 5);
  assert.equal(parse.matchQuantity('need 2.5lb beef'), 2.5);
  assert.equal(parse.matchQuantity('beef needed by 6 pm'), undefined);
});

test('recognises the type of problem', () => {
  assert.equal(parse.matchCategory('Beef smells sour'), 'food-safety');
  assert.equal(parse.matchCategory('Billing is down'), 'pos-it');
  assert.equal(parse.matchCategory('We need 5 lb rice'), undefined);
});

test('reads batch numbers', () => {
  assert.equal(parse.matchBatch('sour beef, batch pn-204'), 'PN-204');
  assert.equal(parse.matchBatch('batch no. 77'), '77');
  assert.equal(parse.matchBatch('the whole batch is sour'), undefined);
});

test('builds a structured shortage', () => {
  const t = parse.parseTicket('Austin needs 5 lb beef by 6 pm', stores);
  assert.deepEqual([t.type, t.storeId, t.itemKey, t.quantity, t.missing], ['shortage', 'c', 'beef', 5, []]);
});

test('lists missing details', () => {
  assert.deepEqual(parse.parseTicket('we are out of beef', stores).missing, ['store', 'quantity']);
  assert.deepEqual(parse.parseTicket('Austin food smells sour', stores).missing, ['item']);
});

const seen = (over) => ({ kind: 'food-safety', itemKey: 'beef', batch: 'PA-201', storeText: '', description: 'Mould', ...over });

test('a photo completes a short message', () => {
  const written = parse.parseTicket('Austin, please look', stores);
  const facts = parse.mergeFacts(written, seen(), stores);
  assert.deepEqual([facts.type, facts.category, facts.storeId, facts.itemKey, facts.batch, facts.missing], ['problem', 'food-safety', 'c', 'beef', 'PA-201', []]);
});

test('written details win over the photo', () => {
  const written = parse.parseTicket('Austin milk smells sour, batch M-9', stores);
  const facts = parse.mergeFacts(written, seen(), stores);
  assert.deepEqual([facts.itemKey, facts.batch], ['milk', 'M-9']);
});

test('an unclear photo changes nothing', () => {
  const written = parse.parseTicket('Austin needs 5 lb beef', stores);
  assert.equal(parse.mergeFacts(written, seen({ kind: 'unclear' }), stores), written);
});

test('the first store mentioned is the one that needs help', () => {
  assert.equal(parse.matchStore('Austin is out of beef, Pimple has extra', stores).id, 'c');
});

test('reads common food safety words, not only "mold"', () => {
  for (const text of ['The cheese looks moldy', 'Beef is slimy', 'Chicken is past its date', 'Buns are mouldy']) {
    assert.equal(parse.parseTicket(text, []).category, 'food-safety', text);
  }
});

test('fryer oil is the oil, not the fryer', () => {
  assert.equal(parse.parseTicket('The fryer oil smells off', []).itemKey, 'cooking-oil');
});
