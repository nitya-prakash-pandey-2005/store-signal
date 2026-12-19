import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, CATALOGUE } from '../src/domain/catalogue.js';
import { FIRST_READING, FIRST_SHIFTS, GUIDES, toPage } from '../src/domain/guides.js';
import { createAssistant } from '../src/services/assistant.js';
import { createDirectory } from '../src/services/directory.js';
import { createGuides } from '../src/services/guides.js';
import { createHiring } from '../src/services/hiring.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const boss = managerOf('bridgeport');
const interviewer = { accountId: 'sam', name: 'Sam' };
const HOUR = 3600_000;

async function setup({ down = false } = {}) {
  const net = await testNetwork();
  const pages = [];
  const wiki = { down };
  const guides = createGuides(net.ctx, {
    listSpaces: async () => [{ id: '7', key: 'OPS', name: 'Operations' }],
    savePage: async (page) => {
      if (wiki.down && page.title.startsWith('First week plan')) throw new Error('Confluence is down');
      pages.push(page);
      return { id: String(pages.length), url: `https://wiki/${pages.length}`, title: page.title };
    },
  });
  const hiring = createHiring(net.ctx, guides);
  const maintenance = createMaintenance(net.ctx);
  const assistant = createAssistant(net.ctx, { hiring, guides, maintenance, directory: createDirectory(net.ctx) });
  const addGuides = async () => {
    await guides.start({ spaceId: '7' }, headOffice);
    for (const { key } of GUIDES) await guides.add({ key }, headOffice);
  };
  const hired = async (roleKey = 'cook') => {
    const { id } = await hiring.start({ storeId: 'bridgeport', roleKey, name: 'Alex Kim' }, boss);
    await hiring.interview(id, { startsAt: net.ctx.now() + HOUR, interviewer }, boss);
    return hiring.decide(id, true, boss);
  };
  return { ...net, pages, wiki, hiring, maintenance, assistant, addGuides, hired };
}

test('every role has five shifts and guides that exist', () => {
  for (const { key } of CATALOGUE.filter((i) => i.kind === KINDS.STAFF)) {
    assert.equal(FIRST_SHIFTS[key].length, 5);
    for (const guide of FIRST_READING[key]) assert.ok(GUIDES.some((g) => g.key === guide), guide);
  }
});

test('a hired person gets a first week plan, linked on the ticket', async () => {
  const net = await setup();
  await net.addGuides();
  const hire = await net.hired();
  const page = net.pages.at(-1);
  assert.equal(page.title, `First week plan ${hire.issueKey}: Cook at bridgeport`);
  assert.match(page.html, /Watch the grill and fryer/);
  assert.match(page.html, /<a href="https:\/\/wiki\/\d+">Broken kitchen equipment<\/a>/);
  assert.equal(hire.page.title, page.title);
  const parts = net.jira.calls.filter(([name]) => name === 'note').at(-1)[2];
  assert.equal(parts.find((p) => p.title === 'First week plan').lines[0].url, hire.page.url);
  assert.equal((await net.assistant.getTicket({ ticket: hire.issueKey }, boss)).firstWeekPlan.url, hire.page.url);
});

test('the plan never shows the name of the person', async () => {
  const net = await setup();
  await net.addGuides();
  await net.hired();
  assert.doesNotMatch(JSON.stringify(net.pages), /Alex|Kim/);
});

test('hiring goes on without Confluence, and the plan can be made later', async () => {
  const net = await setup({ down: true });
  await net.addGuides();
  const hire = await net.hired();
  assert.deepEqual([hire.stage, hire.page], ['ONBOARDING', undefined]);
  await assert.rejects(net.hiring.makePage(hire.id, managerOf('austin')), { code: 'FORBIDDEN' });
  await assert.rejects(net.hiring.makePage(hire.id, boss), { code: 'INVALID' });
  net.wiki.down = false;
  assert.ok((await net.hiring.makePage(hire.id, boss)).page.url);
  const count = net.pages.length;
  await net.hiring.makePage(hire.id, boss);
  assert.equal(net.pages.length, count);
});

test('without company guides nobody gets an empty plan', async () => {
  const net = await setup();
  assert.equal((await net.hired()).page, undefined);
  assert.equal(net.pages.length, 0);
});

test('links on a page are escaped', () => {
  assert.equal(toPage([{ links: [{ url: 'https://x/"><script>', title: '<b>' }] }]), '<ul><li><p><a href="https://x/&quot;&gt;&lt;script&gt;">&lt;b&gt;</a></p></li></ul>');
});

test('a manager hears about their own store only, and head office about all', async () => {
  const net = await setup();
  await net.hired();
  await net.maintenance.book({ storeId: 'bridgeport', machine: 'fryer', startsAt: net.ctx.now() + 2 * HOUR, technician: 'Ana' }, boss);
  await net.maintenance.book({ storeId: 'austin', machine: 'fryer', startsAt: net.ctx.now() + 48 * HOUR, technician: 'Ana' }, managerOf('austin'));

  const mine = (await net.assistant.getMyWork(boss)).today;
  assert.deepEqual([mine.scope, mine.lowStock, mine.next24Hours.map((e) => e.title)], ['bridgeport', [], ['Fryer service']]);
  assert.deepEqual([mine.newStaff[0].name, mine.newStaff[0].yourTasks.length, mine.newStaff[0].othersStillDo.length], ['Alex Kim', 2, 4]);

  const kenwood = (await net.assistant.getMyWork(managerOf('kenwood'))).today;
  assert.deepEqual([kenwood.lowStock.map((i) => i.item), kenwood.newStaff, kenwood.next24Hours], [['Beef', 'Order capacity'], [], []]);

  const all = (await net.assistant.getMyWork(headOffice)).today;
  assert.deepEqual([all.scope, all.storesBelowMinimum, all.lowestStores[0].store, all.peopleInOnboarding, all.next24Hours.length], ['All stores', 1, 'kenwood', 1, 1]);
});

test('a person without a role learns nothing about any store', async () => {
  const net = await setup();
  await net.hired();
  const { role, tasks, today } = await net.assistant.getMyWork({ accountId: 'guest' });
  assert.deepEqual([role, tasks, today], ['No store is linked to this person', [], { scope: 'No store', lowStock: [], next24Hours: [], lateMachineServices: [], newStaff: [] }]);
});
