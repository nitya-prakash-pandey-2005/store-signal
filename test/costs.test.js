import test from 'node:test';
import assert from 'node:assert/strict';
import { balances, transferCost } from '../src/domain/costs.js';

const done = { itemKey: 'paneer', quantity: 5, storeId: 'a', donorId: 'b', status: 'RECEIVED' };

test('the receiving store owes the giving store', () => {
  assert.equal(transferCost(done), 1800);
  assert.deepEqual(balances([done]), { b: 1800, a: -1800 });
});

test('unfinished and free transfers cost nothing', () => {
  assert.deepEqual(balances([{ ...done, status: 'SENT' }, { ...done, itemKey: 'mixer' }]), {});
});
