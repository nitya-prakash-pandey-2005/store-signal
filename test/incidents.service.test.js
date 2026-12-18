import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncidents } from '../src/services/incidents.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const sour = (storeId, over = {}) => ({
  storeId, category: 'food-safety', itemKey: 'paneer', batch: 'PN-1', note: 'Smells sour', ...over,
});

async function setup() {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  return { ...net, transfers, incidents: createIncidents(net.ctx, transfers) };
}

test('a food safety report must name the item', async () => {
  const { incidents } = await setup();
  await assert.rejects(incidents.reportProblem(sour('baner', { itemKey: undefined }), headOffice), /which item/);
});

test('one food safety report already protects open transfers', async () => {
  const { incidents, transfers, repository } = await setup();
  const { id } = await transfers.report({ storeId: 'kothrud', itemKey: 'paneer', quantity: 5 }, headOffice);
  await incidents.reportProblem(sour('baner'), managerOf('baner'));
  assert.equal((await repository.get('request', id)).donorId, 'aundh');
});

test('two stores with the same bad batch become one incident', async () => {
  const { incidents, repository, jira } = await setup();
  assert.equal((await incidents.reportProblem(sour('baner'), headOffice)).incidentId, null);
  const second = await incidents.reportProblem(sour('kothrud', { batch: 'pn-1' }), headOffice);
  const incident = await repository.get('incident', second.incidentId);
  assert.deepEqual(incident.storeIds, ['baner', 'kothrud']);
  assert.equal(jira.calls.filter(([name]) => name === 'link').length, 2);
  const third = await incidents.reportProblem(sour('aundh'), headOffice);
  assert.equal(third.incidentId, incident.id);
});

test('different batches stay separate', async () => {
  const { incidents, repository } = await setup();
  await incidents.reportProblem(sour('baner'), headOffice);
  await incidents.reportProblem(sour('aundh', { batch: 'PN-2' }), headOffice);
  assert.equal((await repository.list('incident')).length, 0);
});

async function withIncident() {
  const net = await setup();
  await net.incidents.reportProblem(sour('baner'), headOffice);
  const { incidentId } = await net.incidents.reportProblem(sour('kothrud'), headOffice);
  return { ...net, incidentId };
}

test('only head office can send an alert', async () => {
  const { incidents, incidentId } = await withIncident();
  await assert.rejects(incidents.approveAlert(incidentId, 'Stop', managerOf('baner')), { code: 'FORBIDDEN' });
  const sent = await incidents.approveAlert(incidentId, 'Stop using PN-1', headOffice);
  assert.equal(sent.alert.storeIds.length, 4);
});

test('a manager confirms only for their own store', async () => {
  const { incidents, incidentId } = await withIncident();
  await incidents.approveAlert(incidentId, 'Stop', headOffice);
  await assert.rejects(incidents.confirm(incidentId, 'aundh', managerOf('baner')), { code: 'FORBIDDEN' });
  const after = await incidents.confirm(incidentId, 'baner', managerOf('baner'));
  assert.ok(after.alert.confirmations.baner);
});

test('resolving lifts the safety hold', async () => {
  const { incidents, incidentId, ctx } = await withIncident();
  await incidents.approveAlert(incidentId, 'Stop', headOffice);
  await assert.rejects(incidents.resolve(incidentId, 'Done', headOffice), /not confirmed/);
  for (const s of ['kothrud', 'baner', 'aundh', 'wakad']) await incidents.confirm(incidentId, s, managerOf(s));
  assert.ok((await ctx.holds()).length > 0);
  await incidents.resolve(incidentId, 'Batch returned', headOffice);
  assert.equal((await ctx.holds()).length, 0);
});

test('a single report can be closed on its own', async () => {
  const { incidents, ctx } = await setup();
  const { id } = await incidents.reportProblem(sour('baner'), headOffice);
  await incidents.resolveReport(id, headOffice);
  assert.equal((await ctx.holds()).length, 0);
});

test('regrouping finds reports that missed each other', async () => {
  const { incidents, repository, ctx } = await setup();
  for (const storeId of ['baner', 'kothrud']) {
    await repository.create('report', storeId, {
      id: storeId, issueKey: `T-${storeId}`, ...sour(storeId), status: 'OPEN', incidentId: null, createdAt: ctx.now(),
    });
  }
  assert.equal(await incidents.regroup(), 1);
  assert.equal((await repository.list('incident')).length, 1);
  assert.equal(await incidents.regroup(), 0);
});

test('an alert mentions every store manager', async () => {
  const { incidents, incidentId, jira } = await withIncident();
  await incidents.approveAlert(incidentId, 'Stop', headOffice);
  assert.equal(jira.calls.at(-1)[3].length, 4);
});

test('a problem becomes more serious when it spreads', async () => {
  const { incidents, repository } = await setup();
  const supply = (storeId) => ({ storeId, category: 'supply' });
  const first = await incidents.reportProblem(supply('baner'), headOffice);
  assert.equal(first.severity, 'medium');
  await incidents.reportProblem(supply('aundh'), headOffice);
  const { incidentId } = await incidents.reportProblem(supply('wakad'), headOffice);
  assert.equal((await repository.get('incident', incidentId)).severity, 'high');
});

test('payment failures and blocked stores are critical', async () => {
  const { incidents } = await setup();
  const level = async (input) => (await incidents.reportProblem({ storeId: 'baner', ...input }, headOffice)).severity;
  assert.equal(await level({ category: 'payment' }), 'critical');
  assert.equal(await level({ category: 'building' }), 'low');
  assert.equal(await level({ category: 'building', blocking: true }), 'critical');
});
