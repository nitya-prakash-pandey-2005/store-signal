import test from 'node:test';
import assert from 'node:assert/strict';
import { createAssistant } from '../src/services/assistant.js';
import { createDirectory } from '../src/services/directory.js';
import { createHiring } from '../src/services/hiring.js';
import { createIncidents } from '../src/services/incidents.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

async function setup() {
  const net = await testNetwork();
  await net.repository.update('stock', 'bridgeport', (s) => ({ ...s, items: { ...s.items, cook: { quantity: 2, minimum: 3, reserved: 0, batch: null } } }));
  const guides = { forProblem: async (c) => ({ title: c, url: 'https://wiki/1' }), writeReview: async () => ({ title: 'Review', url: 'https://wiki/2' }), writeReport: async () => ({ title: 'Report', url: 'https://wiki/3' }) };
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers, guides);
  const people = ['Sam Lee', 'Sam Green', 'Ana Ruiz'].map((name) => ({ name, accountId: name }));
  const assistant = createAssistant(net.ctx, {
    transfers, incidents, guides, directory: createDirectory(net.ctx), hiring: createHiring(net.ctx), maintenance: createMaintenance(net.ctx),
    findPeople: async (q) => people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())),
  });
  return { ...net, assistant };
}

const sour = { category: 'food-safety', item: 'beef', batch: 'PN-1' };

test('a manager sees only the steps that are theirs', async () => {
  const { assistant } = await setup();
  await assistant.reportShortage({ store: 'Kenwood', item: 'beef', quantity: 5 }, managerOf('kenwood'));
  const giving = await assistant.getMyWork(managerOf('bridgeport'));
  assert.deepEqual([giving.role, giving.tasks[0].step], ['Manager of bridgeport', 'kenwood needs 5 lb of beef. Accept or decline.']);
  assert.equal((await assistant.getMyWork(managerOf('kenwood'))).tasks.length, 0);
  assert.equal((await assistant.getMyWork(headOffice)).tasks.length, 0);
  await assistant.replyToRequest({ ticket: 'SIG-1', decision: 'accept' }, managerOf('bridgeport'));
  assert.match((await assistant.getTicket({ ticket: 'sig-1' }, managerOf('bridgeport'))).yourSteps[0], /^Send 5 lb/);
});

test('an alert is shown as a draft before anything is sent', async () => {
  const { assistant, jira } = await setup();
  for (const store of ['Bridgeport', 'Kenwood']) await assistant.reportProblem({ store, ...sour }, headOffice);
  const [{ ticket }] = (await assistant.getMyWork(headOffice)).tasks;
  const before = jira.calls.length;
  const draft = await assistant.sendAlert({ ticket }, headOffice);
  assert.equal(draft.sent, false);
  assert.match(draft.draft, /PN-1/);
  assert.equal(jira.calls.length, before);
  await assert.rejects(assistant.sendAlert({ ticket, message: 'x' }, managerOf('austin')), { code: 'FORBIDDEN' });
  assert.equal((await assistant.sendAlert({ ticket, message: draft.draft }, headOffice)).stores, 4);
  assert.match((await assistant.getMyWork(managerOf('austin'))).tasks[0].step, /confirm for austin/);
  for (const store of ['Kenwood', 'Bridgeport', 'Austin', 'Pilsen']) await assistant.confirmAlert({ ticket, store }, headOffice);
  assert.equal((await assistant.closeProblem({ ticket }, headOffice)).reviewPage, 'https://wiki/2');
});

test('a replacement and a split can be asked for in chat', async () => {
  const { assistant } = await setup();
  const { ticket } = await assistant.reportProblem({ store: 'Kenwood', ...sour }, headOffice);
  await assert.rejects(assistant.requestReplacement({ ticket }, managerOf('pilsen')), { code: 'FORBIDDEN' });
  assert.equal((await assistant.requestReplacement({ ticket }, managerOf('kenwood'))).askedStore, 'austin');
  const big = await assistant.reportShortage({ store: 'Kenwood', item: 'order capacity', quantity: 30 }, headOffice);
  assert.equal(big.status, 'escalated');
  assert.ok((await assistant.settleRequest({ ticket: big.ticket }, headOffice)).splitInto.length > 1);
});

test('the planner refuses unclear times and people', async () => {
  const { assistant, ctx } = await setup();
  const startsAt = new Date(ctx.now() + 3600_000).toISOString();
  const { ticket } = await assistant.startHiring({ store: 'Bridgeport', role: 'cook', name: 'Alex Kim' }, headOffice);
  await assert.rejects(assistant.planInterview({ ticket, startsAt: '2027-01-15T09:00', interviewer: 'Ana Ruiz' }, headOffice), /time zone/);
  assert.deepEqual((await assistant.planInterview({ ticket, startsAt, interviewer: 'Sam' }, headOffice)).options, ['Sam Lee', 'Sam Green']);
  assert.equal((await assistant.planInterview({ ticket, startsAt, interviewer: 'ana ruiz' }, headOffice)).planned, true);
  await assistant.bookMaintenance({ store: 'Bridgeport', machine: 'fryer', startsAt, technician: 'Lakeside Repair' }, headOffice);
  assert.deepEqual((await assistant.getCalendar({}, headOffice)).events.map((e) => e.title).sort(), ['Fryer service', 'Interview: Alex Kim']);
  assert.equal((await assistant.getCalendar({}, managerOf('austin'))).events.length, 0);
});

test('store details and patterns use real records', async () => {
  const { assistant } = await setup();
  await assistant.reportProblem({ store: 'Bridgeport', ...sour }, headOffice);
  const store = await assistant.checkStore({ store: 'Bridgeport' }, managerOf('bridgeport'));
  assert.deepEqual([store.lowStock[0].item, store.openTickets.length, store.machines[0].state], ['Cook', 1, 'unknown']);
  await assert.rejects(assistant.checkStore({ store: 'Bridgeport' }, managerOf('austin')), { code: 'FORBIDDEN' });
  const facts = await assistant.getInsights({}, headOffice);
  assert.deepEqual([facts.problems, facts.problemTypes[0], facts.medianMinutesUntilHelpArrived], [1, { name: 'Food safety', count: 1 }, null]);
  await assert.rejects(assistant.getInsights({}, managerOf('austin')), { code: 'FORBIDDEN' });
  assert.equal((await assistant.publishReport({}, headOffice)).url, 'https://wiki/3');
});
