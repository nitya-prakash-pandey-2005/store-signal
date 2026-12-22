import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const shortage = { storeId: 'kenwood', itemKey: 'beef', quantity: 5 };

/**
 * The test network, plus a way to run one step in the middle of another. `between(name, step)` runs
 * `step` once, the next time the service calls ctx[name]. That is how two people acting at the same
 * time interleave in the real app, where every repository call is an await.
 */
async function setup() {
  const net = await testNetwork();
  const pending = {};
  const ctx = { ...net.ctx };
  for (const name of ['store', 'stockByStore', 'holds']) {
    ctx[name] = async (...args) => {
      const step = pending[name];
      if (step) {
        delete pending[name];
        await step();
      }
      return net.ctx[name](...args);
    };
  }
  const transfers = createTransfers(ctx);
  const between = (name, step) => (pending[name] = step);
  const beef = async (store) => (await net.repository.get('stock', store)).items.beef;
  return { ...net, transfers, between, beef };
}

// 1. cancel decided whether to release the hold from the status it read before the update.

test('cancel releases the hold when the store accepted while the cancel was in flight', async () => {
  const { transfers, repository, between, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  between('store', () => transfers.accept(id, managerOf('bridgeport')));
  await transfers.cancel(id, managerOf('kenwood'), 'not needed');
  assert.equal((await repository.get('request', id)).status, 'CANCELLED');
  assert.equal((await beef('bridgeport')).reserved, 0);
});

test('cancelling a waiting request does not release anything', async () => {
  const { transfers, repository, beef } = await setup();
  await repository.update('stock', 'bridgeport', (s) => ({
    ...s, items: { ...s.items, beef: { ...s.items.beef, reserved: 2 } },
  }));
  const { id } = await transfers.report(shortage, headOffice);
  await transfers.cancel(id, managerOf('kenwood'), 'not needed');
  assert.equal((await beef('bridgeport')).reserved, 2);
});

// 2. assign never checked the status, so an approved transfer could be moved and its hold leaked.

test('head office cannot reassign an approved transfer', async () => {
  const { transfers, repository, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await transfers.accept(id, managerOf('bridgeport'));
  await assert.rejects(transfers.assign(id, 'austin', headOffice), { code: 'CONFLICT' });
  const request = await repository.get('request', id);
  assert.deepEqual([request.status, request.donorId], ['APPROVED', 'bridgeport']);
  assert.equal((await beef('bridgeport')).reserved, 5);
  assert.equal((await beef('austin')).reserved, 0);
});

test('head office cannot reassign a sent, received or cancelled request', async () => {
  const { transfers, repository } = await setup();
  const sent = await transfers.report(shortage, headOffice);
  await transfers.accept(sent.id, headOffice);
  await transfers.send(sent.id, headOffice);
  await assert.rejects(transfers.assign(sent.id, 'austin', headOffice), { code: 'CONFLICT' });
  await transfers.confirmReceipt(sent.id, headOffice);
  await assert.rejects(transfers.assign(sent.id, 'austin', headOffice), { code: 'CONFLICT' });
  const cancelled = await transfers.report(shortage, headOffice);
  await transfers.cancel(cancelled.id, headOffice, 'not needed');
  await assert.rejects(transfers.assign(cancelled.id, 'austin', headOffice), { code: 'CONFLICT' });
  assert.equal((await repository.get('request', cancelled.id)).status, 'CANCELLED');
});

test('head office can still pick a store for a waiting request', async () => {
  const { transfers } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  const next = await transfers.assign(id, 'austin', headOffice);
  assert.deepEqual([next.status, next.donorId], ['WAITING_FOR_STORE', 'austin']);
});

test('assign is refused if the store accepts while head office is choosing', async () => {
  const { transfers, repository, between, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  between('stockByStore', () => transfers.accept(id, managerOf('bridgeport')));
  await assert.rejects(transfers.assign(id, 'austin', headOffice), { code: 'CONFLICT' });
  assert.equal((await repository.get('request', id)).status, 'APPROVED');
  assert.equal((await beef('bridgeport')).reserved, 5);
});

// 3. send marked the request SENT before taking the stock, so a failed dispatch left a SENT request.

test('a send that fails for lack of stock leaves the transfer approved', async () => {
  const { transfers, repository, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await transfers.accept(id, managerOf('bridgeport'));
  // A recount finds only 2 on the shelf.
  await repository.update('stock', 'bridgeport', (s) => ({
    ...s, items: { ...s.items, beef: { ...s.items.beef, quantity: 2 } },
  }));
  await assert.rejects(transfers.send(id, managerOf('bridgeport')), { code: 'CONFLICT' });
  const request = await repository.get('request', id);
  assert.equal(request.status, 'APPROVED');
  assert.equal(request.batches, undefined);
  assert.deepEqual([(await beef('bridgeport')).quantity, (await beef('bridgeport')).reserved], [2, 5]);
  await assert.rejects(transfers.confirmReceipt(id, managerOf('kenwood')), { code: 'CONFLICT' });
  assert.equal((await beef('kenwood')).quantity, 1);
});

test('a send that loses a race with cancel puts the stock back', async () => {
  const { transfers, repository, between, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await transfers.accept(id, managerOf('bridgeport'));
  // The cancel lands after send has read the request, before it takes the stock.
  between('holds', () => transfers.cancel(id, managerOf('kenwood'), 'not needed'));
  await assert.rejects(transfers.send(id, managerOf('bridgeport')), { code: 'CONFLICT' });
  assert.equal((await repository.get('request', id)).status, 'CANCELLED');
  assert.deepEqual([(await beef('bridgeport')).quantity, (await beef('bridgeport')).reserved], [20, 0]);
});

test('a normal send still removes the stock and records the batch', async () => {
  const { transfers, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await transfers.accept(id, managerOf('bridgeport'));
  const next = await transfers.send(id, managerOf('bridgeport'));
  assert.deepEqual([next.status, next.batches], ['SENT', ['PN-1']]);
  assert.deepEqual([(await beef('bridgeport')).quantity, (await beef('bridgeport')).reserved], [15, 0]);
});

// 4. After a decline, routing to the next store could pull back a request that was accepted meanwhile.

test('a decline does not undo an accept that lands while the next store is chosen', async () => {
  const { transfers, repository, between, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  between('stockByStore', () => transfers.accept(id, managerOf('bridgeport')));
  await transfers.decline(id, managerOf('bridgeport'), 'busy');
  const request = await repository.get('request', id);
  assert.deepEqual([request.status, request.donorId], ['APPROVED', 'bridgeport']);
  assert.equal((await beef('bridgeport')).reserved, 5);
  assert.equal((await beef('austin')).reserved, 0);
});

test('an overdue reply does not undo an accept that lands while the next store is chosen', async () => {
  const { transfers, repository, between, advance, beef } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  advance(15 * 60 * 1000);
  between('stockByStore', () => transfers.accept(id, managerOf('bridgeport')));
  await transfers.escalateOverdue();
  const request = await repository.get('request', id);
  assert.deepEqual([request.status, request.donorId], ['APPROVED', 'bridgeport']);
  assert.equal((await beef('bridgeport')).reserved, 5);
});

test('a plain decline still asks the next store', async () => {
  const { transfers, jira } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  const next = await transfers.decline(id, managerOf('bridgeport'), 'busy');
  assert.deepEqual([next.status, next.donorId], ['WAITING_FOR_STORE', 'austin']);
  assert.match(jira.calls.at(-1)[2], /Asked austin/);
});
