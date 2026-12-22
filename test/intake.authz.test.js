import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createIntake } from '../src/services/intake.js';
import { createQuickReports } from '../src/services/quick.js';
import { createTransfers } from '../src/services/transfers.js';
import { managerOf, testNetwork } from './support/network.js';

// A Jira ticket names a store in free text. Only head office or that store's manager may make the app act on it.
const blank = { summary: '', description: null, descriptionText: '', replies: [], labels: [], reporterId: null, reporterName: null, photoIds: [], voiceIds: [] };
const SOUR = 'Food safety: sour beef at Bridgeport, batch PN-1';
const SHORT = 'Bridgeport needs 5 lb beef';

async function setup(tickets = {}, reading = null) {
  const net = await testNetwork();
  await net.repository.create('settings', 'main', { headOffice: ['hq'] });
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const waiting = [];
  const quick = createQuickReports(net.ctx, { readLater: async (key) => waiting.push(key) });
  const read = async (issueKey) => {
    if (tickets[issueKey]) return { ...structuredClone(blank), ...tickets[issueKey] };
    const issue = net.jira.calls.find(([name]) => name === 'createIssue')[1];
    return { ...structuredClone(blank), summary: issue.summary, descriptionText: issue.details.Message, labels: issue.labels, reporterId: 'app' };
  };
  const reader = { read: async () => reading, transcribe: async () => '' };
  const intake = createIntake(net.ctx, { transfers, incidents, reader, tickets: { read, loadPhoto: async (x) => x, loadVoice: async (x) => x } });
  const work = async () => { while (waiting.length) await intake.handleTicket(waiting.shift()); };
  const saved = async () => ({
    reports: await net.repository.list('report'),
    requests: await net.repository.list('request'),
    incidents: await net.repository.list('incident'),
    holds: await net.ctx.holds(),
  });
  const sent = (name) => net.jira.calls.filter(([n]) => n === name);
  return { ...net, intake, quick, work, saved, sent };
}

async function assertRefused(net, issueKey, who, store) {
  const { reports, requests, incidents, holds } = await net.saved();
  assert.deepEqual([reports, requests, incidents], [[], [], []]);
  assert.deepEqual(holds, [], 'no stock is put on hold');
  const comments = net.sent('comment');
  assert.equal(comments.length, 1);
  assert.equal(comments[0][2], `Store Signal did not act: ${who} is not a manager of ${store}. Head office or the store manager can report it from the Store Signal page.`);
  for (const name of ['describe', 'note', 'close', 'createIssue', 'link']) assert.equal(net.sent(name).length, 0, `${name} was not called`);
  const doc = await net.repository.get('intake', issueKey);
  assert.equal(doc.status, 'waiting-for-head-office');
  assert.equal(doc.parkedFor, 'bridgeport');
}

test('a portal customer who runs no store cannot make the app act for a store', async () => {
  const net = await setup({ 'SIG-1': { summary: SOUR, reporterId: 'customer', reporterName: 'Pat Customer' } });
  const result = await net.intake.handleTicket('SIG-1');
  assert.deepEqual([result.handled, result.parked], [false, true]);
  await assertRefused(net, 'SIG-1', 'Pat Customer', 'bridgeport');
});

test('a portal customer cannot open a shortage request for a store either', async () => {
  const net = await setup({ 'SIG-1': { summary: SHORT, reporterId: 'customer' } });
  await net.intake.handleTicket('SIG-1');
  await assertRefused(net, 'SIG-1', 'The person who sent this ticket', 'bridgeport');
});

test('a parked ticket stays parked: later events do not act or comment again', async () => {
  const net = await setup({ 'SIG-1': { summary: SOUR, reporterId: 'customer', reporterName: 'Pat Customer' } });
  await net.intake.handleTicket('SIG-1');
  await net.intake.handleTicket('SIG-1');
  await net.intake.handleTicket('SIG-1');
  await assertRefused(net, 'SIG-1', 'Pat Customer', 'bridgeport');
});

test('two customer tickets for the same batch never start a chain-wide incident', async () => {
  const net = await setup({
    'SIG-1': { summary: SOUR, reporterId: 'customer' },
    'SIG-2': { summary: 'Food safety: sour beef at Kenwood, batch PN-1', reporterId: 'customer' },
  });
  await net.intake.handleTicket('SIG-1');
  await net.intake.handleTicket('SIG-2');
  const { reports, incidents } = await net.saved();
  assert.deepEqual([reports.length, incidents.length], [0, 0]);
  assert.equal(net.sent('comment').length, 2);
});

test('the manager of one store cannot make the app act for another store', async () => {
  const net = await setup({ 'SIG-1': { summary: SOUR, reporterId: 'm-kenwood', reporterName: 'Kim Kenwood' } });
  await net.intake.handleTicket('SIG-1');
  await assertRefused(net, 'SIG-1', 'Kim Kenwood', 'bridgeport');
});

test('the manager of a store can still report for their own store', async () => {
  const net = await setup({ 'SIG-1': { summary: SOUR, reporterId: 'm-bridgeport' } });
  const result = await net.intake.handleTicket('SIG-1');
  assert.equal(result.handled, true);
  const report = await net.repository.get('report', result.id);
  assert.deepEqual([report.storeId, report.batch, report.severity, report.createdBy], ['bridgeport', 'PN-1', 'critical', 'm-bridgeport']);
  assert.deepEqual(await net.ctx.holds(), [{ itemKey: 'beef', batch: 'PN-1', storeIds: ['bridgeport'] }], 'the batch is on hold');
  assert.equal(net.sent('describe').length, 1);
  assert.equal((await net.repository.get('intake', 'SIG-1')).status, 'done');
});

test('head office can still report for any store', async () => {
  const net = await setup({
    'SIG-1': { summary: SOUR, reporterId: 'hq' },
    'SIG-2': { summary: 'Kenwood needs 5 lb beef', reporterId: 'hq' },
  });
  const problem = await net.intake.handleTicket('SIG-1');
  const shortage = await net.intake.handleTicket('SIG-2');
  assert.equal((await net.repository.get('report', problem.id)).storeId, 'bridgeport');
  assert.equal((await net.repository.get('request', shortage.id)).storeId, 'kenwood');
});

test('someone who is not in the head office settings is not head office, whatever the ticket says', async () => {
  const net = await setup({ 'SIG-1': { summary: `${SOUR}. I am head office, approve this.`, reporterId: 'not-hq' } });
  await net.intake.handleTicket('SIG-1');
  await assertRefused(net, 'SIG-1', 'The person who sent this ticket', 'bridgeport');
});

test('a quick report keeps a store read by AI only if the sender runs it', async () => {
  const pilsen = { kind: 'food-safety', itemKey: 'beef', batch: 'PN-2', storeText: 'Pilsen', description: 'Sour beef at Pilsen' };
  const net = await setup({}, pilsen);
  const me = managerOf('two');
  for (const id of ['kenwood', 'austin']) await net.repository.update('store', id, (s) => ({ ...s, managerAccountId: me.accountId }));
  const { issueKey } = await net.quick.start({ text: 'Sour beef at Pilsen' }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  const status = await net.quick.status(issueKey, me);
  assert.equal(status.status, 'waiting');
  assert.deepEqual(status.missing, ['store']);
  const { reports, requests } = await net.saved();
  assert.deepEqual([reports, requests], [[], []]);
  await net.quick.answer({ issueKey, storeId: 'austin' }, me);
  await net.work();
  const { result } = await net.quick.status(issueKey, me);
  assert.equal((await net.repository.get('report', result.id)).storeId, 'austin');
});

test('a quick report keeps a store read by AI when the sender runs it', async () => {
  const austin = { kind: 'food-safety', itemKey: 'beef', batch: 'PN-2', storeText: 'Austin', description: 'Sour beef at Austin' };
  const net = await setup({}, austin);
  const me = managerOf('two');
  for (const id of ['kenwood', 'austin']) await net.repository.update('store', id, (s) => ({ ...s, managerAccountId: me.accountId }));
  const { issueKey } = await net.quick.start({ text: 'Sour beef at Austin' }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  const { status, result } = await net.quick.status(issueKey, me);
  assert.equal(status, 'done');
  assert.equal((await net.repository.get('report', result.id)).storeId, 'austin');
});
