// Boundary tests for src/domain/calendar.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agenda, googleLink, isOutdated } from '../src/domain/calendar.js';

const T = Date.UTC(2026, 11, 23, 10, 0, 0);
const stores = [{ id: 'austin', area: 'Austin' }];
const interview = (id, startsAt, stage = 'INTERVIEW', extra = {}) => ({
  id, storeId: 'austin', stage, name: 'Alex Kim', roleKey: 'cook', issueKey: 'BRF-1',
  interview: { startsAt, interviewer: { name: 'Sam' } }, ...extra,
});
const service = (id, startsAt, extra = {}) => ({ id, storeId: 'austin', machine: 'fryer', issueKey: 'BRF-2', booking: startsAt === null ? null : { startsAt, technician: 'Ana' }, ...extra });

test('an interview lasts exactly 30 minutes (1 800 000 ms)', () => {
  const [e] = agenda({ hires: [interview('h1', T)], services: [], stores });
  assert.equal(e.endsAt - e.startsAt, 1_800_000);
  assert.deepEqual([e.kind, e.title, e.about, e.where, e.google], ['interview', 'Interview: Alex Kim', 'Cook, with Sam', 'Austin', null]);
});

test('a service visit lasts exactly 60 minutes (3 600 000 ms)', () => {
  const [e] = agenda({ hires: [], services: [service('s1', T)], stores });
  assert.equal(e.endsAt - e.startsAt, 3_600_000);
  assert.deepEqual([e.kind, e.title, e.about], ['service', 'Fryer service', 'By Ana']);
});

test('only planned interviews and booked services appear, soonest first', () => {
  const list = agenda({
    hires: [interview('late', T + 3), interview('applied', T, 'APPLIED'), interview('early', T + 1)],
    services: [service('mid', T + 2), service('none', null)],
    stores,
  });
  assert.deepEqual(list.map((e) => e.id), ['early', 'mid', 'late']);
});

test('an unknown store shows its id, and saved Google events are kept', () => {
  const [e] = agenda({ hires: [interview('h', T, 'INTERVIEW', { storeId: 'gone', google: { startsAt: T } })], services: [], stores });
  assert.equal(e.where, 'gone');
  assert.deepEqual(e.google, { startsAt: T });
});

test('isOutdated is true only when a saved Google event has another start time', () => {
  assert.equal(isOutdated({ startsAt: T, google: null }), false);
  assert.equal(isOutdated({ startsAt: T }), false);
  assert.equal(isOutdated({ startsAt: T, google: { startsAt: T } }), false);
  assert.equal(isOutdated({ startsAt: T, google: { startsAt: T + 1 } }), true);
});

test('googleLink fills in title, compact UTC dates, details and place', () => {
  const [e] = agenda({ hires: [interview('h', T)], services: [], stores });
  const url = new URL(googleLink(e));
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.equal(url.searchParams.get('text'), 'Interview: Alex Kim, Austin');
  assert.equal(url.searchParams.get('dates'), '20261223T100000Z/20261223T103000Z');
  assert.equal(url.searchParams.get('details'), 'Cook, with Sam. Jira ticket BRF-1');
  assert.equal(url.searchParams.get('location'), 'Austin');
  assert.equal(new URL(googleLink({ ...e, issueKey: null })).searchParams.get('details'), 'Cook, with Sam');
});
