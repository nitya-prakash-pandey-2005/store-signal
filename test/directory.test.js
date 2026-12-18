import test from 'node:test';
import assert from 'node:assert/strict';
import { createDirectory } from '../src/services/directory.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

async function setup() {
  const net = await testNetwork();
  return { ...net, directory: createDirectory(net.ctx) };
}

test('managers update their own stock only', async () => {
  const { directory } = await setup();
  const stock = await directory.updateStock('baner', 'paneer', { quantity: 8 }, managerOf('baner'));
  assert.equal(stock.items.paneer.quantity, 8);
  await assert.rejects(directory.updateStock('baner', 'paneer', { quantity: 8 }, managerOf('aundh')));
});

test('only head office assigns managers', async () => {
  const { directory } = await setup();
  await assert.rejects(directory.setManager('baner', 'me', 'Me', managerOf('baner')), { code: 'FORBIDDEN' });
  assert.equal((await directory.setManager('baner', 'new', 'New', headOffice)).managerName, 'New');
  assert.equal((await directory.setOpen('baner', false, headOffice)).open, false);
});

test('the overview shows what the viewer may do', async () => {
  const { directory } = await setup();
  const view = await directory.overview(managerOf('baner'));
  assert.equal(view.isHeadOffice, false);
  assert.deepEqual(view.stores.filter((s) => s.canAct).map((s) => s.id), ['baner']);
});

test('head office adds a store once, with valid details', async () => {
  const { directory, repository } = await setup();
  const place = { area: 'Bhugaon Road', lat: 18.5, lon: 73.7 };
  await assert.rejects(directory.addStore(place, managerOf('baner')), { code: 'FORBIDDEN' });
  await assert.rejects(directory.addStore({ ...place, lat: 200 }, headOffice), /latitude/);
  assert.equal((await directory.addStore(place, headOffice)).id, 'bhugaon-road');
  assert.equal((await repository.get('stock', 'bhugaon-road')).items.paneer.quantity, 0);
  await assert.rejects(directory.addStore(place, headOffice), { code: 'CONFLICT' });
});
