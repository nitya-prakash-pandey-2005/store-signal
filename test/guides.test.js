import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDES, pageText, searchWords, toPage } from '../src/domain/guides.js';
import { CATEGORIES } from '../src/domain/problems.js';
import { stepsFor } from '../src/domain/steps.js';
import { createGuides } from '../src/services/guides.js';
import { createIncidents } from '../src/services/incidents.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

function fakeConfluence() {
  const pages = [];
  return {
    pages,
    listSpaces: async () => [{ id: '7', key: 'OPS', name: 'Operations' }],
    savePage: async (page) => {
      const old = pages.find((p) => p.title === page.title);
      if (old) return old;
      const saved = { ...page, id: String(pages.length + 1), url: `https://wiki/${pages.length + 1}` };
      pages.push(saved);
      return saved;
    },
    search: async (space, words) => pages.filter((p) => p.html.toLowerCase().includes(words.toLowerCase())).slice(0, 3),
    readPage: async (id) => pages.find((p) => p.id === id),
  };
}

async function setup() {
  const net = await testNetwork();
  const confluence = fakeConfluence();
  return { ...net, confluence, guides: createGuides(net.ctx, confluence) };
}

test('every problem type has a guide with the same first steps as the app', () => {
  for (const key of Object.keys(CATEGORIES)) {
    const guide = GUIDES.find((g) => g.category === key);
    assert.deepEqual(guide.sections.find((s) => s.title === 'Do this first').steps, stepsFor(key));
  }
  assert.equal(new Set(GUIDES.map((g) => g.title)).size, GUIDES.length);
});

test('pages escape every value and turn back into readable text', () => {
  const html = toPage([{ title: 'A & B', list: ['<script>', 'Two'], table: [['H'], ['"x"']] }]);
  assert.doesNotMatch(html, /<script>/);
  assert.match(pageText(html), /A & B\n- <script>\n- Two/);
});

test('a question cannot change the search', () => {
  assert.equal(searchWords('beef" or space = "HR'), 'beef or space HR');
  assert.equal(searchWords('खराब beef?'), 'खराब beef');
});

test('head office adds the guides once, and tickets can link them', async () => {
  const { guides, confluence } = await setup();
  assert.equal(await guides.forProblem('food-safety'), null);
  await assert.rejects(guides.start({ spaceId: '7' }, managerOf('austin')), { code: 'FORBIDDEN' });
  await assert.rejects(guides.start({ spaceId: '9' }, headOffice), { code: 'INVALID' });
  await guides.start({ spaceId: '7' }, headOffice);
  for (const { key } of GUIDES) await guides.add({ key }, headOffice);
  await guides.add({ key: 'company' }, headOffice);
  assert.equal(confluence.pages.length, GUIDES.length + 1);
  assert.equal((await guides.status()).added.length, GUIDES.length);
  assert.equal((await guides.forProblem('food-safety')).title, 'Unsafe or spoiled food');
});

test('answers come from pages, or say that no page covers it', async () => {
  const { guides } = await setup();
  await assert.rejects(guides.ask('sour'), /no company guides/);
  await guides.start({ spaceId: '7' }, headOffice);
  await guides.add({ key: 'food-safety' }, headOffice);
  const { answerFrom } = await guides.ask('sour');
  assert.match(answerFrom[0].text, /Stop using this food now/);
  assert.match((await guides.ask('parking')).message, /do not guess/);
});

test('a solved incident gets a review page, and a broken Confluence does not stop it', async () => {
  const net = await setup();
  const beef = { category: 'equipment', itemKey: 'fryer' };
  const run = async (guides) => {
    const incidents = createIncidents(net.ctx, createTransfers(net.ctx), guides);
    let last;
    for (const storeId of ['kenwood', 'bridgeport', 'austin']) last = await incidents.reportProblem({ storeId, ...beef }, headOffice);
    return incidents.resolve(last.incidentId, 'Fixed', headOffice);
  };
  await net.guides.start({ spaceId: '7' }, headOffice);
  const { review } = await run(net.guides);
  assert.ok(review);
  assert.match(net.confluence.pages.at(-1).html, /kenwood, bridgeport, austin|Stores that reported it/);
  const broken = await run({ ...net.guides, writeReview: async () => { throw new Error('down'); } });
  assert.deepEqual([broken.status, broken.review], ['RESOLVED', null]);
});
