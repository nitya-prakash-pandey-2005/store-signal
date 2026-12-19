import test from 'node:test';
import assert from 'node:assert/strict';
import { agenda, isOutdated } from '../src/domain/calendar.js';
import { createHiring } from '../src/services/hiring.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { createMeetings } from '../src/services/meetings.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const me = managerOf('bridgeport');
const HOUR = 3600_000;

async function setup() {
  const net = await testNetwork();
  const calls = [];
  const google = {
    isConnected: async () => true,
    saveEvent: async (e) => { calls.push(['save', e]); return { eventId: e.eventId ?? 'g1', url: 'https://cal/g1', meetUrl: e.meetId ? 'https://meet/abc' : null }; },
    removeEvent: async (id) => void calls.push(['remove', id]),
  };
  const hiring = createHiring(net.ctx);
  const plan = (id, hours) => hiring.interview(id, { startsAt: net.ctx.now() + hours * HOUR, interviewer: { accountId: 'sam', name: 'Sam' } }, me);
  const hire = await hiring.start({ storeId: 'bridgeport', roleKey: 'cook', name: 'Alex Kim' }, me);
  return { ...net, calls, google, hiring, plan, hire, meetings: createMeetings(net.ctx, google) };
}

test('an interview gets one Meet link, also after it moves', async () => {
  const { meetings, plan, hire, calls, jira, repository } = await setup();
  await assert.rejects(meetings.add({ kind: 'interview', id: hire.id }, me), /Plan a date/);
  await plan(hire.id, 2);
  const first = await meetings.add({ kind: 'interview', id: hire.id, guestEmail: 'alex@example.com' }, me);
  assert.deepEqual([first.meetUrl, first.invited], ['https://meet/abc', true]);
  assert.equal(jira.calls.at(-1)[2][0].lines[0].url, 'https://meet/abc');
  const moved = await plan(hire.id, 5);
  assert.equal(isOutdated(agenda({ hires: [moved], services: [], stores: [] })[0]), true);
  assert.equal((await meetings.add({ kind: 'interview', id: hire.id }, me)).meetUrl, 'https://meet/abc');
  assert.deepEqual([calls.length, calls[1][1].eventId, calls[1][1].meetId], [2, 'g1', undefined]);
  assert.doesNotMatch(JSON.stringify(await repository.get('hire', hire.id)), /alex@example/);
});

test('only people of the store can add it, and only the owner can change it', async () => {
  const { meetings, plan, hire } = await setup();
  await plan(hire.id, 2);
  await assert.rejects(meetings.add({ kind: 'interview', id: hire.id }, managerOf('austin')), { code: 'FORBIDDEN' });
  await assert.rejects(meetings.add({ kind: 'interview', id: hire.id, guestEmail: 'a@b.co, c@d.co' }, me), /valid email/);
  await meetings.add({ kind: 'interview', id: hire.id }, me);
  await assert.rejects(meetings.add({ kind: 'interview', id: hire.id }, headOffice), { code: 'CONFLICT' });
});

test('closing a candidate removes the event, and a Google error does not matter', async () => {
  const { meetings, plan, hire, calls, google } = await setup();
  await plan(hire.id, 2);
  await meetings.add({ kind: 'interview', id: hire.id }, me);
  google.removeEvent = async () => { throw new Error('down'); };
  assert.equal(await meetings.cancel('interview', hire.id, me), false);
  google.removeEvent = async (id) => void calls.push(['remove', id]);
  assert.equal(await meetings.cancel('interview', hire.id, me), true);
  assert.deepEqual(calls.at(-1), ['remove', 'g1']);
});

test('a service visit has a place and no Meet link', async () => {
  const { meetings, ctx, calls } = await setup();
  const visit = await createMaintenance(ctx).book({ storeId: 'bridgeport', machine: 'fryer', startsAt: ctx.now() + HOUR, technician: 'Lakeside' }, me);
  assert.equal((await meetings.add({ kind: 'service', id: visit.id }, me)).meetUrl, null);
  assert.deepEqual([calls[0][1].where, calls[0][1].meetId], ['bridgeport', undefined]);
});
