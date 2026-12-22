import test from 'node:test';
import assert from 'node:assert/strict';
import { canActFor, requireStoreAccess, requireHeadOffice } from '../src/domain/policy.js';

const STORES = {
  austin: { id: 'austin', name: 'Austin', managerAccountId: 'm-austin' },
  dallas: { id: 'dallas', name: 'Dallas', managerAccountId: 'm-dallas' },
  unmanaged: { id: 'waco', name: 'Waco' },
};

// [label, actor, head office?, stores this actor may act for]
const ACTORS = [
  ['head office with an account', { accountId: 'ho-1', isHeadOffice: true }, true, ['austin', 'dallas', 'unmanaged']],
  ['head office without an account id', { isHeadOffice: true }, true, ['austin', 'dallas', 'unmanaged']],
  ['manager of Austin', { accountId: 'm-austin' }, false, ['austin']],
  ['manager of Dallas', { accountId: 'm-dallas', isHeadOffice: false }, false, ['dallas']],
  ['unknown user', { accountId: 'stranger' }, false, []],
  ['no actor (null)', null, false, []],
  ['no actor (undefined)', undefined, false, []],
  ['empty actor', {}, false, []],
  ['actor with empty account id', { accountId: '' }, false, []],
  ['Austin manager flagged not head office', { accountId: 'm-austin', isHeadOffice: 0 }, false, ['austin']],
  ['account id differing only by case', { accountId: 'M-AUSTIN' }, false, []],
];

for (const [label, actor, headOffice, allowed] of ACTORS) {
  for (const [storeKey, store] of Object.entries(STORES)) {
    const ok = allowed.includes(storeKey);
    test(`${label} ${ok ? 'may' : 'may not'} act for ${store.name}`, () => {
      assert.equal(canActFor(actor, store), ok);
      if (ok) assert.doesNotThrow(() => requireStoreAccess(actor, store));
      else {
        assert.throws(
          () => requireStoreAccess(actor, store),
          (e) => e.name === 'DomainError' && e.code === 'FORBIDDEN' && e.message === `Only the manager of ${store.name} or head office can do this.`,
        );
      }
    });
  }
  test(`requireHeadOffice ${headOffice ? 'lets' : 'stops'} ${label}`, () => {
    if (headOffice) assert.doesNotThrow(() => requireHeadOffice(actor));
    else {
      assert.throws(
        () => requireHeadOffice(actor),
        (e) => e.name === 'DomainError' && e.code === 'FORBIDDEN' && e.message === 'Only head office can do this.',
      );
    }
  });
}

test('an unmanaged store does not let an actor without an account through', () => {
  assert.equal(canActFor({ accountId: undefined }, STORES.unmanaged), false);
});

test('canActFor always returns a boolean', () => {
  assert.equal(canActFor({ isHeadOffice: 'yes' }, STORES.austin), true);
  assert.equal(canActFor(null, null), false);
});
