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

test('chat creates a structured ticket', async () => {
  const { assistant, jira } = await setup();
  const result = await assistant.reportShortage({ store: 'Kothrud', item: 'paneer', quantity: '5' }, headOffice);
  assert.deepEqual([result.ticket, result.status, result.askedStore], ['QFS-1', 'waiting for store', 'baner']);
  assert.equal(jira.calls[0][1].summary, 'kothrud needs 5 kg of paneer');
});

test('chat can report a problem', async () => {
  const { assistant } = await setup();
  const problem = { category: 'food-safety', item: 'paneer', batch: 'PN-1' };
  assert.equal((await assistant.reportProblem({ store: 'Baner', ...problem }, headOffice)).partOfChainWideIncident, false);
  assert.equal((await assistant.reportProblem({ store: 'Kothrud', ...problem }, headOffice)).partOfChainWideIncident, true);
});

test('a manager can accept from chat and others cannot', async () => {
  const { assistant } = await setup();
  await assistant.reportShortage({ store: 'Kothrud', item: 'paneer', quantity: 5 }, headOffice);
  const reply = { ticket: 'qfs-1', decision: 'Accept' };
  await assert.rejects(assistant.replyToRequest(reply, managerOf('aundh')), { code: 'FORBIDDEN' });
  assert.equal((await assistant.replyToRequest(reply, managerOf('baner'))).status, 'approved');
  await assert.rejects(assistant.replyToRequest({ ticket: 'QFS-1', decision: 'constructor' }, headOffice), { code: 'INVALID' });
});

test('chat updates stock and reports the network status', async () => {
  const { assistant } = await setup();
  const stock = await assistant.updateStock({ store: 'Baner', item: 'paneer', quantity: 7 }, managerOf('baner'));
  assert.deepEqual(stock, { store: 'baner', item: 'Paneer', quantity: 7, unit: 'kg' });
  await assistant.reportShortage({ store: 'Kothrud', item: 'paneer', quantity: 900 }, headOffice);
  const status = await assistant.networkStatus(headOffice);
  assert.equal(status.escalated[0].ticket, 'QFS-1');
});
