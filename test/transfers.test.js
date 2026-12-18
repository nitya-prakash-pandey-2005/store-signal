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
