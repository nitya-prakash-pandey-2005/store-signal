import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createIntake } from '../src/services/intake.js';
import { createTransfers } from '../src/services/transfers.js';
import { testNetwork } from './support/network.js';

async function setup() {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  return { ...net, intake: createIntake(net.ctx, transfers, createIncidents(net.ctx, transfers)) };
}

test('a portal ticket starts a transfer without a second ticket', async () => {
  const { intake, repository, jira } = await setup();
  const result = await intake.handleTicket({ issueKey: 'QFS-9', summary: 'Kothrud needs 5 kg paneer' });
  assert.equal((await repository.get('request', result.id)).issueKey, 'QFS-9');
  assert.equal(jira.calls.some(([name]) => name === 'createIssue'), false);
});

test('a portal ticket can report a problem', async () => {
  const { intake, repository } = await setup();
  const r = await intake.handleTicket({ issueKey: 'QFS-9', summary: 'Sour paneer at Baner', description: 'batch PN-1' });
  assert.equal((await repository.get('report', r.id)).batch, 'PN-1');
});

test('asks for missing details', async () => {
  const { intake, jira } = await setup();
  const result = await intake.handleTicket({ issueKey: 'QFS-9', summary: 'We need paneer' });
  assert.deepEqual(result.missing, ['store', 'quantity']);
  assert.match(jira.calls[0][2], /your store area, the quantity/);
});
