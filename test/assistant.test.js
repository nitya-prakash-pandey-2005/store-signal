import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistant } from '../src/services/assistant.js';
import { createDirectory } from '../src/services/directory.js';
import { createIncidents } from '../src/services/incidents.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

async function setup() {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const directory = createDirectory(net.ctx);
  return { ...net, assistant: createAssistant(net.ctx, { transfers, incidents, directory }) };
}

test('finds nearby help using everyday names', async () => {
  const { assistant } = await setup();
  const help = await assistant.findHelp({ store: 'Kothrud', item: 'Paneer', quantity: 5 });
  assert.equal(help.options[0].store, 'baner');
  await assert.rejects(assistant.findHelp({ store: 'Nashik', item: 'Paneer' }), { code: 'NOT_FOUND' });
});
