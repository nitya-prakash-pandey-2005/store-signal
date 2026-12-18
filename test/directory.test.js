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
  const stock = await directory.updateStock('bridgeport', 'beef', { quantity: 8 }, managerOf('bridgeport'));
  assert.equal(stock.items.beef.quantity, 8);
  await assert.rejects(directory.updateStock('bridgeport', 'beef', { quantity: 8 }, managerOf('austin')));
});

test('only head office assigns managers', async () => {
  const { directory } = await setup();
  await assert.rejects(directory.setManager('bridgeport', 'me', 'Me', managerOf('bridgeport')), { code: 'FORBIDDEN' });
  assert.equal((await directory.setManager('bridgeport', 'new', 'New', headOffice)).managerName, 'New');
  assert.equal((await directory.setOpen('bridgeport', false, headOffice)).open, false);
});

test('the overview shows what the viewer may do', async () => {
  const { directory } = await setup();
  const view = await directory.overview(managerOf('bridgeport'));
  assert.equal(view.isHeadOffice, false);
  assert.deepEqual(view.stores.filter((s) => s.canAct).map((s) => s.id), ['bridgeport']);
});

test('head office adds a store once, with valid details', async () => {
  const { directory, repository } = await setup();
  const place = { area: 'Calumet Heights', lat: 41.5, lon: -87.5 };
  await assert.rejects(directory.addStore(place, managerOf('bridgeport')), { code: 'FORBIDDEN' });
  await assert.rejects(directory.addStore({ ...place, lat: 200 }, headOffice), /latitude/);
  assert.equal((await directory.addStore(place, headOffice)).id, 'calumet-heights');
  assert.equal((await repository.get('stock', 'calumet-heights')).items.beef.quantity, 0);
  await assert.rejects(directory.addStore(place, headOffice), { code: 'CONFLICT' });
});
