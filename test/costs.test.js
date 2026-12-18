import test from 'node:test';
import assert from 'node:assert/strict';
import { balances, transferCost } from '../src/domain/costs.js';

const done = { itemKey: 'beef', quantity: 5, storeId: 'a', donorId: 'b', status: 'RECEIVED' };

test('the receiving store owes the giving store', () => {
  assert.equal(transferCost(done), 30);
  assert.deepEqual(balances([done]), { b: 30, a: -30 });
});

test('unfinished and free transfers cost nothing', () => {
  assert.deepEqual(balances([{ ...done, status: 'SENT' }, { ...done, itemKey: 'fryer' }]), {});
});
