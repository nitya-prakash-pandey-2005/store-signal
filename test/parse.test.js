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
