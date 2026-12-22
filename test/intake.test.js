import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createIntake } from '../src/services/intake.js';
import { createTransfers } from '../src/services/transfers.js';
import { testNetwork } from './support/network.js';

const blank = { summary: '', description: null, descriptionText: '', replies: [], labels: [], reporterId: 'hq', photoIds: [], voiceIds: [] };
const mould = { kind: 'food-safety', itemKey: 'beef', batch: 'PN-1', storeText: '', description: 'Green mould on beef' };

const SPOKEN = { note1: 'Beef smells sour at Bridgeport, batch PN-1', note2: 'Kenwood mein beef khatam ho gaya, paanch pound chahiye' };

async function setup(ticket, reading = null) {
  const net = await testNetwork();
  // These tickets come from head office or a store's own manager. test/intake.authz.test.js covers everyone else.
  await net.repository.create('settings', 'main', { headOffice: ['hq'] });
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const current = { ...structuredClone(blank), ...ticket };
  let spokenCalls = 0;
  const tickets = { read: async () => current, loadPhoto: async (id) => `photo-${id}`, loadVoice: async (id) => id };
  const reader = { read: async () => reading, transcribe: async (id) => { spokenCalls += 1; return SPOKEN[id]; } };
  const intake = createIntake(net.ctx, { transfers, incidents, tickets, reader });
  return { ...net, intake, incidents, current, spokenCalls: () => spokenCalls, sent: (name) => net.jira.calls.filter(([n]) => n === name) };
}

test('one photo from a store manager becomes a complete ticket', async () => {
  const net = await setup({ summary: 'Please check', reporterId: 'm-bridgeport', photoIds: ['1'] }, mould);
  const result = await net.intake.handleTicket('SIG-9');
  const report = await net.repository.get('report', result.id);
  assert.deepEqual([report.storeId, report.category, report.itemKey, report.batch, report.severity], ['bridgeport', 'food-safety', 'beef', 'PN-1', 'critical']);
  const [, , analysis] = net.sent('describe')[0];
  assert.equal(analysis.rows.Summary, 'Green mould on beef');
  const [, , parts] = net.sent('note')[0];
  assert.match(parts[0].lines[0], /Stop using/);
  assert.match(parts[1].lines[0], /^austin/, 'kenwood has the same batch, so austin is offered');
  assert.equal(net.sent('createIssue').length, 0);
});

test('a short message is enough for a shortage', async () => {
  const net = await setup({ summary: 'Kenwood needs 5 lb beef' });
  const { id } = await net.intake.handleTicket('SIG-9');
  assert.equal((await net.repository.get('request', id)).donorId, 'bridgeport');
});

test('a reply completes a ticket that was missing details', async () => {
  const net = await setup({ summary: 'We need beef' });
  assert.deepEqual((await net.intake.handleTicket('SIG-9')).missing, ['store', 'quantity']);
  assert.match(net.sent('comment')[0][2], /Which store is this\? How much do you need\?/);
  net.current.replies.push('Kenwood, 5 lb');
  assert.equal((await net.intake.handleTicket('SIG-9')).handled, true);
});

test('repeated events create only one report', async () => {
  const net = await setup({ summary: 'Sour beef at Bridgeport' });
  await Promise.all([net.intake.handleTicket('SIG-9'), net.intake.handleTicket('SIG-9')]);
  await net.intake.handleTicket('SIG-9');
  assert.equal((await net.repository.list('report')).length, 1);
});

test('the app stops asking after a few rounds', async () => {
  const net = await setup({ summary: 'Hello' });
  for (let i = 0; i < 10; i += 1) await net.intake.handleTicket('SIG-9');
  assert.equal(net.sent('comment').length, 6);
});

test('an unsafe item can be replaced once', async () => {
  const net = await setup({ summary: 'Sour beef at Bridgeport, batch PN-1' });
  const { id } = await net.intake.handleTicket('SIG-9');
  const actor = { accountId: 'hq', isHeadOffice: true };
  const request = await net.incidents.requestReplacement(id, actor);
  assert.deepEqual([request.donorId, request.quantity], ['austin', 3]);
  await assert.rejects(net.incidents.requestReplacement(id, actor), { code: 'CONFLICT' });
});

test('a voice note alone becomes a ticket', async () => {
  const net = await setup({ summary: 'Voice message', voiceIds: ['note1'] });
  const { id } = await net.intake.handleTicket('SIG-9');
  const report = await net.repository.get('report', id);
  assert.deepEqual([report.storeId, report.itemKey, report.batch], ['bridgeport', 'beef', 'PN-1']);
  assert.match(net.sent('describe')[0][2].rows['They said'], /smells sour/);
});

test('AI structures a message in another language', async () => {
  const understood = { kind: 'shortage', itemKey: 'beef', quantity: 5, storeText: 'Kenwood', description: 'Kenwood is out of beef', blocking: false };
  const net = await setup({ summary: 'Voice message', voiceIds: ['note2'] }, understood);
  const { id } = await net.intake.handleTicket('SIG-9');
  assert.equal((await net.repository.get('request', id)).quantity, 5);
});

test('each voice note is transcribed only once', async () => {
  const net = await setup({ summary: 'Voice message', voiceIds: ['note2'] });
  await net.intake.handleTicket('SIG-9');
  await net.intake.handleTicket('SIG-9');
  assert.equal(net.spokenCalls(), 1);
});
