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
