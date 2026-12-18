import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const shortage = { storeId: 'kothrud', itemKey: 'paneer', quantity: 5 };

async function setup() {
  const net = await testNetwork();
  return { ...net, transfers: createTransfers(net.ctx) };
}

test('a shortage becomes a ticket and the nearest store is asked', async () => {
  const { transfers, jira } = await setup();
  const request = await transfers.report(shortage, managerOf('kothrud'));
  assert.deepEqual([request.status, request.donorId, request.issueKey], ['WAITING_FOR_STORE', 'baner', 'QFS-1']);
  assert.match(jira.calls.at(-1)[2], /Asked baner/);
});

test('a manager cannot report for another store', async () => {
  const { transfers, jira } = await setup();
  await assert.rejects(transfers.report(shortage, managerOf('aundh')), { code: 'FORBIDDEN' });
  assert.equal(jira.calls.length, 0);
});

test('a request nobody can cover is escalated', async () => {
  const { transfers } = await setup();
  const request = await transfers.report({ ...shortage, quantity: 500 }, headOffice);
  assert.equal(request.status, 'ESCALATED');
});

test('accepting reserves the stock at the giving store', async () => {
  const { transfers, repository } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await assert.rejects(transfers.accept(id, managerOf('aundh')), { code: 'FORBIDDEN' });
  assert.equal((await transfers.accept(id, managerOf('baner'))).status, 'APPROVED');
  assert.equal((await repository.get('stock', 'baner')).items.paneer.reserved, 5);
  await assert.rejects(transfers.accept(id, managerOf('baner')), { code: 'CONFLICT' });
  assert.equal((await repository.get('stock', 'baner')).items.paneer.reserved, 5);
});

test('stock under a safety hold cannot be accepted', async () => {
  const { transfers, repository } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  await repository.create('report', 'x', {
    category: 'food-safety', itemKey: 'paneer', batch: 'PN-1', storeId: 'kothrud', status: 'OPEN',
  });
  await assert.rejects(transfers.accept(id, managerOf('baner')), /safety hold/);
});

test('declining moves the request to the next store', async () => {
  const { transfers } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  const next = await transfers.decline(id, managerOf('baner'), 'Busy day');
  assert.deepEqual([next.donorId, next.declinedBy], ['aundh', ['baner']]);
});

async function approved() {
  const net = await setup();
  const { id } = await net.transfers.report(shortage, headOffice);
  await net.transfers.accept(id, managerOf('baner'));
  return { ...net, id };
}

test('sending removes stock and records the batch', async () => {
  const { transfers, repository, id } = await approved();
  assert.deepEqual((await transfers.send(id, managerOf('baner'))).batches, ['PN-1']);
  const { paneer } = (await repository.get('stock', 'baner')).items;
  assert.deepEqual([paneer.quantity, paneer.reserved], [15, 0]);
});

test('receipt adds the stock and closes the ticket', async () => {
  const { transfers, repository, jira, id } = await approved();
  await assert.rejects(transfers.confirmReceipt(id, managerOf('kothrud')), { code: 'CONFLICT' });
  await transfers.send(id, managerOf('baner'));
  await transfers.confirmReceipt(id, managerOf('kothrud'));
  assert.equal((await repository.get('stock', 'kothrud')).items.paneer.quantity, 6);
  assert.deepEqual(jira.calls.at(-1), ['close', 'QFS-1']);
});

test('cancelling an approved transfer releases the stock', async () => {
  const { transfers, repository, id } = await approved();
  await transfers.cancel(id, managerOf('kothrud'));
  assert.equal((await repository.get('stock', 'baner')).items.paneer.reserved, 0);
});

test('silence moves the request on, then to head office', async () => {
  const { transfers, repository, advance } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  assert.equal(await transfers.escalateOverdue(), 0);
  const donors = [];
  for (let i = 0; i < 3; i += 1) {
    donors.push((await repository.get('request', id)).donorId);
    advance(15 * 60 * 1000);
    await transfers.escalateOverdue();
  }
  assert.deepEqual(donors, ['baner', 'aundh', 'wakad']);
  assert.equal((await repository.get('request', id)).status, 'ESCALATED');
});

test('head office can ask a store again but cannot force it', async () => {
  const { transfers } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  for (const s of ['baner', 'aundh', 'wakad']) await transfers.decline(id, managerOf(s));
  await assert.rejects(transfers.assign(id, 'aundh', managerOf('aundh')), { code: 'FORBIDDEN' });
  const next = await transfers.assign(id, 'aundh', headOffice);
  assert.deepEqual([next.status, next.donorId], ['WAITING_FOR_STORE', 'aundh']);
});

test('a new safety hold moves an approved transfer to a safe store', async () => {
  const { transfers, repository, id } = await approved();
  await repository.create('report', 'x', {
    category: 'food-safety', itemKey: 'paneer', batch: 'PN-1', storeId: 'kothrud', status: 'OPEN',
  });
  assert.equal(await transfers.rerouteHeld(), 1);
  const next = await repository.get('request', id);
  assert.deepEqual([next.status, next.donorId], ['WAITING_FOR_STORE', 'aundh']);
  assert.equal((await repository.get('stock', 'baner')).items.paneer.reserved, 0);
});

async function lend(itemKey, quantity) {
  const net = await setup();
  const { id } = await net.transfers.report({ storeId: 'kothrud', itemKey, quantity }, headOffice);
  await net.transfers.accept(id, headOffice);
  await net.transfers.send(id, headOffice);
  await net.transfers.confirmReceipt(id, headOffice);
  const count = async (store) => (await net.repository.get('stock', store)).items[itemKey].quantity;
  return { ...net, id, count };
}

test('a borrowed mixer goes back to the giving store', async () => {
  const { transfers, jira, id, count } = await lend('mixer', 1);
  assert.deepEqual([await count('kothrud'), await count('baner')], [2, 1]);
  assert.equal(jira.calls.some(([name]) => name === 'close'), false);
  await assert.rejects(transfers.confirmReturn(id, managerOf('kothrud')), { code: 'FORBIDDEN' });
  await transfers.confirmReturn(id, managerOf('baner'));
  assert.deepEqual([await count('kothrud'), await count('baner')], [1, 2]);
  assert.equal(jira.calls.at(-1)[0], 'close');
});

test('moved orders give their capacity back', async () => {
  const { transfers, id, count } = await lend('order-capacity', 10);
  assert.deepEqual([await count('kothrud'), await count('baner')], [1, 10]);
  await transfers.confirmReturn(id, headOffice);
  assert.deepEqual([await count('kothrud'), await count('baner')], [1, 20]);
});

test('head office splits a request that is too big for one store', async () => {
  const { transfers, repository, jira } = await setup();
  const { id } = await transfers.report({ ...shortage, quantity: 30 }, headOffice);
  await assert.rejects(transfers.split(id, managerOf('kothrud')), { code: 'FORBIDDEN' });
  const { requests } = await transfers.split(id, headOffice);
  assert.deepEqual(requests.map((r) => [r.donorId, r.quantity, r.status]), [
    ['baner', 17, 'WAITING_FOR_STORE'],
    ['aundh', 13, 'WAITING_FOR_STORE'],
  ]);
  assert.equal((await repository.get('request', id)).status, 'CANCELLED');
  assert.equal(jira.calls.filter(([name]) => name === 'link').length, 2);
});

test('a request bigger than the whole network is not split', async () => {
  const { transfers, repository } = await setup();
  const { id } = await transfers.report({ ...shortage, quantity: 500 }, headOffice);
  await assert.rejects(transfers.split(id, headOffice), /do not have enough/);
  assert.equal((await repository.get('request', id)).status, 'ESCALATED');
});

test('the manager of the asked store is mentioned', async () => {
  const { transfers, jira } = await setup();
  const { id } = await transfers.report(shortage, headOffice);
  assert.deepEqual(jira.calls.at(-1)[3], ['m-baner']);
  await transfers.decline(id, managerOf('baner'));
  assert.deepEqual(jira.calls.at(-1)[3], ['m-aundh']);
});

test('severity comes from the stock, never from the caller', async () => {
  const { transfers } = await setup();
  const asked = await transfers.report({ ...shortage, severity: 'critical' }, headOffice);
  assert.equal(asked.severity, 'medium');
  const blocked = await transfers.report({ ...shortage, blocking: true }, headOffice);
  assert.equal(blocked.severity, 'critical');
});
