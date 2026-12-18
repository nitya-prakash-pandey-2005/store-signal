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
  const help = await assistant.findHelp({ store: 'Kenwood', item: 'Beef', quantity: 5 });
  assert.equal(help.options[0].store, 'bridgeport');
  await assert.rejects(assistant.findHelp({ store: 'Nashik', item: 'Beef' }), { code: 'NOT_FOUND' });
});

test('chat creates a structured ticket', async () => {
  const { assistant, jira } = await setup();
  const result = await assistant.reportShortage({ store: 'Kenwood', item: 'beef', quantity: '5' }, headOffice);
  assert.deepEqual([result.ticket, result.status, result.askedStore], ['SIG-1', 'waiting for store', 'bridgeport']);
  assert.equal(jira.calls[0][1].summary, 'kenwood needs 5 lb of beef');
});

test('chat can report a problem', async () => {
  const { assistant } = await setup();
  const problem = { category: 'food-safety', item: 'beef', batch: 'PN-1' };
  assert.equal((await assistant.reportProblem({ store: 'Bridgeport', ...problem }, headOffice)).partOfChainWideIncident, false);
  assert.equal((await assistant.reportProblem({ store: 'Kenwood', ...problem }, headOffice)).partOfChainWideIncident, true);
});

test('a manager can accept from chat and others cannot', async () => {
  const { assistant } = await setup();
  await assistant.reportShortage({ store: 'Kenwood', item: 'beef', quantity: 5 }, headOffice);
  const reply = { ticket: 'sig-1', decision: 'Accept' };
  await assert.rejects(assistant.replyToRequest(reply, managerOf('austin')), { code: 'FORBIDDEN' });
  assert.equal((await assistant.replyToRequest(reply, managerOf('bridgeport'))).status, 'approved');
  await assert.rejects(assistant.replyToRequest({ ticket: 'SIG-1', decision: 'constructor' }, headOffice), { code: 'INVALID' });
});

test('chat updates stock and reports the network status', async () => {
  const { assistant } = await setup();
  const stock = await assistant.updateStock({ store: 'Bridgeport', item: 'beef', quantity: 7 }, managerOf('bridgeport'));
  assert.deepEqual(stock, { store: 'bridgeport', item: 'Beef', quantity: 7, unit: 'lb' });
  await assistant.reportShortage({ store: 'Kenwood', item: 'beef', quantity: 900 }, headOffice);
  const status = await assistant.networkStatus(headOffice);
  assert.equal(status.escalated[0].ticket, 'SIG-1');
});
