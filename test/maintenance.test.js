import test from 'node:test';
import assert from 'node:assert/strict';
import { agenda, googleLink } from '../src/domain/calendar.js';
import { nextServiceAt, serviceState } from '../src/domain/maintenance.js';
import { createDirectory } from '../src/services/directory.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const DAY = 86_400_000;
const me = managerOf('bridgeport');

async function setup() {
  const net = await testNetwork();
  const visit = (hours, machine = 'fryer') => ({ storeId: 'bridgeport', machine, startsAt: net.ctx.now() + hours * 3600_000, technician: 'Lakeside Repair' });
  return { ...net, maintenance: createMaintenance(net.ctx), visit };
}

test('a visit is booked, moved and finished with one ticket', async () => {
  const { maintenance, visit, jira, advance, ctx } = await setup();
  const first = await maintenance.book(visit(2), me);
  const moved = await maintenance.book(visit(5), me);
  assert.equal(moved.issueKey, first.issueKey);
  assert.equal(jira.calls.filter(([n]) => n === 'createIssue').length, 1);
  advance(6 * 3600_000);
  assert.equal(serviceState(moved, ctx.now()), 'to-confirm');
  const done = await maintenance.finish(visit(0), me);
  assert.equal(done.lastAt, ctx.now());
  assert.equal(nextServiceAt(done), ctx.now() + 90 * DAY);
  await assert.rejects(maintenance.finish(visit(0), me), { code: 'CONFLICT' });
  const again = await maintenance.book(visit(3), me);
  assert.notEqual(again.issueKey, first.issueKey);
});

test('a wrong booking creates no ticket', async () => {
  const { maintenance, visit, jira } = await setup();
  await assert.rejects(maintenance.book(visit(-1), me), { code: 'INVALID' });
  await assert.rejects(maintenance.book({ ...visit(1), machine: 'beef' }, me), { code: 'INVALID' });
  await assert.rejects(maintenance.book(visit(1), managerOf('austin')), { code: 'FORBIDDEN' });
  assert.equal(jira.calls.length, 0);
  await maintenance.book(visit(1), me);
  await assert.rejects(maintenance.book(visit(1, 'grill'), me), { code: 'CONFLICT' });
});

test('states follow the last service', () => {
  const at = (days) => ({ machine: 'grill', lastAt: -days * DAY });
  assert.deepEqual([at(10), at(80), at(91), { machine: 'grill' }].map((s) => serviceState(s, 0)), ['fine', 'soon', 'overdue', 'unknown']);
});

test('the calendar shows a visit, and only to people of that store', async () => {
  const { maintenance, visit, ctx } = await setup();
  await maintenance.book(visit(2), me);
  const directory = createDirectory(ctx);
  const [event] = agenda(await directory.overview(headOffice));
  assert.deepEqual([event.title, event.where], ['Fryer service', 'bridgeport']);
  assert.equal((await directory.overview(managerOf('austin'))).services.length, 0);
  const url = new URL(googleLink(event));
  assert.match(url.searchParams.get('dates'), /^\d{8}T\d{6}Z\/\d{8}T\d{6}Z$/);
  assert.equal(url.searchParams.get('text'), 'Fryer service, bridgeport');
});
