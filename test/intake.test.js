import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createIntake } from '../src/services/intake.js';
import { createTransfers } from '../src/services/transfers.js';
import { testNetwork } from './support/network.js';

const blank = { summary: '', description: null, descriptionText: '', replies: [], labels: [], reporterId: 'customer', photoIds: [] };
const mould = { kind: 'food-safety', itemKey: 'paneer', batch: 'PN-1', storeText: '', description: 'Green mould on paneer' };

async function setup(ticket, reading = null) {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const current = { ...blank, ...ticket };
  const tickets = { read: async () => current, loadPhoto: async (id) => `photo-${id}` };
  const vision = { read: async ({ photos }) => (photos.length ? reading : null) };
  const intake = createIntake(net.ctx, { transfers, incidents, tickets, vision });
  return { ...net, intake, incidents, current, sent: (name) => net.jira.calls.filter(([n]) => n === name) };
}

test('one photo from a store manager becomes a complete ticket', async () => {
  const net = await setup({ summary: 'Please check', reporterId: 'm-baner', photoIds: ['1'] }, mould);
  const result = await net.intake.handleTicket('QFS-9');
  const report = await net.repository.get('report', result.id);
  assert.deepEqual([report.storeId, report.category, report.itemKey, report.batch, report.severity], ['baner', 'food-safety', 'paneer', 'PN-1', 'critical']);
  const [, , analysis] = net.sent('describe')[0];
  assert.equal(analysis.rows['In the photo'], 'Green mould on paneer');
  const [, , parts] = net.sent('note')[0];
  assert.match(parts[0].lines[0], /Stop using/);
  assert.match(parts[1].lines[0], /^aundh/, 'kothrud has the same batch, so aundh is offered');
  assert.equal(net.sent('createIssue').length, 0);
});

test('a short message is enough for a shortage', async () => {
  const net = await setup({ summary: 'Kothrud needs 5 kg paneer' });
  const { id } = await net.intake.handleTicket('QFS-9');
  assert.equal((await net.repository.get('request', id)).donorId, 'baner');
});

test('a reply completes a ticket that was missing details', async () => {
  const net = await setup({ summary: 'We need paneer' });
  assert.deepEqual((await net.intake.handleTicket('QFS-9')).missing, ['store', 'quantity']);
  assert.match(net.sent('comment')[0][2], /Which store is this\? How much do you need\?/);
  net.current.replies.push('Kothrud, 5 kg');
  assert.equal((await net.intake.handleTicket('QFS-9')).handled, true);
});

test('repeated events create only one report', async () => {
  const net = await setup({ summary: 'Sour paneer at Baner' });
  await Promise.all([net.intake.handleTicket('QFS-9'), net.intake.handleTicket('QFS-9')]);
  await net.intake.handleTicket('QFS-9');
  assert.equal((await net.repository.list('report')).length, 1);
});

test('the app stops asking after a few rounds', async () => {
  const net = await setup({ summary: 'Hello' });
  for (let i = 0; i < 10; i += 1) await net.intake.handleTicket('QFS-9');
  assert.equal(net.sent('comment').length, 6);
});

test('an unsafe item can be replaced once', async () => {
  const net = await setup({ summary: 'Sour paneer at Baner, batch PN-1' });
  const { id } = await net.intake.handleTicket('QFS-9');
  const actor = { accountId: 'hq', isHeadOffice: true };
  const request = await net.incidents.requestReplacement(id, actor);
  assert.deepEqual([request.donorId, request.quantity], ['aundh', 3]);
  await assert.rejects(net.incidents.requestReplacement(id, actor), { code: 'CONFLICT' });
});
