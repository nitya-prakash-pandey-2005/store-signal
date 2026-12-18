import test from 'node:test';
import assert from 'node:assert/strict';
import * as parse from '../src/domain/parse.js';

const stores = [{ id: 'a', area: 'Pimple' }, { id: 'b', area: 'Pimple Saudagar' }, { id: 'c', area: 'Aundh' }];

test('picks the longest matching store name', () => {
  assert.equal(parse.matchStore('Pimple Saudagar is out of milk', stores).id, 'b');
  assert.equal(parse.matchStore('Nashik is out of milk', stores), undefined);
});

test('reads quantities but not times', () => {
  assert.equal(parse.matchQuantity('need 5 kg paneer by 6 pm'), 5);
  assert.equal(parse.matchQuantity('need 2.5kg paneer'), 2.5);
  assert.equal(parse.matchQuantity('paneer needed by 6 pm'), undefined);
});

test('recognises the type of problem', () => {
  assert.equal(parse.matchCategory('Paneer smells sour'), 'food-safety');
  assert.equal(parse.matchCategory('Billing is down'), 'pos-it');
  assert.equal(parse.matchCategory('We need 5 kg rice'), undefined);
});

test('reads batch numbers', () => {
  assert.equal(parse.matchBatch('sour paneer, batch pn-204'), 'PN-204');
  assert.equal(parse.matchBatch('batch no. 77'), '77');
  assert.equal(parse.matchBatch('the whole batch is sour'), undefined);
});

test('builds a structured shortage', () => {
  const t = parse.parseTicket('Aundh needs 5 kg paneer by 6 pm', stores);
  assert.deepEqual([t.type, t.storeId, t.itemKey, t.quantity, t.missing], ['shortage', 'c', 'paneer', 5, []]);
});

test('lists missing details', () => {
  assert.deepEqual(parse.parseTicket('we are out of paneer', stores).missing, ['store', 'quantity']);
  assert.deepEqual(parse.parseTicket('Aundh food smells sour', stores).missing, ['item']);
});
