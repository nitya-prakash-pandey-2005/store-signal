import test from 'node:test';
import assert from 'node:assert/strict';
import { canActFor, requireHeadOffice } from '../src/domain/policy.js';

test('managers act only for their own store', () => {
  const store = { name: 'A', managerAccountId: 'm1' };
  assert.equal(canActFor({ accountId: 'm1' }, store), true);
  assert.equal(canActFor({ accountId: 'm2' }, store), false);
  assert.equal(canActFor({ accountId: 'm2', isHeadOffice: true }, store), true);
});

test('a store without a manager is not open to everyone', () => {
  assert.equal(canActFor({}, { managerAccountId: undefined }), false);
  assert.equal(canActFor({ accountId: null }, { managerAccountId: null }), false);
});

test('head office actions are protected', () => {
  assert.throws(() => requireHeadOffice({ accountId: 'm1' }), { code: 'FORBIDDEN' });
});
