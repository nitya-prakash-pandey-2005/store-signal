import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const sour = (storeId, over = {}) => ({
  storeId, category: 'food-safety', itemKey: 'paneer', batch: 'PN-1', note: 'Smells sour', ...over,
});

async function setup() {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  return { ...net, transfers, incidents: createIncidents(net.ctx, transfers) };
}

test('a food safety report must name the item', async () => {
  const { incidents } = await setup();
  await assert.rejects(incidents.reportProblem(sour('baner', { itemKey: undefined }), headOffice), /which item/);
});

test('one food safety report already protects open transfers', async () => {
  const { incidents, transfers, repository } = await setup();
  const { id } = await transfers.report({ storeId: 'kothrud', itemKey: 'paneer', quantity: 5 }, headOffice);
  await incidents.reportProblem(sour('baner'), managerOf('baner'));
  assert.equal((await repository.get('request', id)).donorId, 'aundh');
});
