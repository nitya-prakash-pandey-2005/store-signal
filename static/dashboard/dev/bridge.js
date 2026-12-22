/**
 * Local stand-in for the Forge bridge. It runs the real services on in-memory
 * storage with sample data. It is never part of the deployed app.
 */
import { createDirectory } from '../../../src/services/directory.js';
import { GUIDES } from '../../../src/domain/guides.js';
import { createGuides } from '../../../src/services/guides.js';
import { createHiring } from '../../../src/services/hiring.js';
import { createIntake } from '../../../src/services/intake.js';
import { createQuickReports } from '../../../src/services/quick.js';
import { createIncidents } from '../../../src/services/incidents.js';
import { createContext } from '../../../src/services/network.js';
import { createMeetings } from '../../../src/services/meetings.js';
import { createMaintenance } from '../../../src/services/maintenance.js';
import { createTransfers } from '../../../src/services/transfers.js';
import { sampleStock, sampleStores } from '../../../src/data/sample.js';
import { fakeJira, memoryRepository } from '../../../test/support/memory.js';

// The services run on Node.js, which has Buffer. A browser does not.
globalThis.Buffer ??= { from: (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)) };

const actor = { accountId: 'local-user', isHeadOffice: true };
const repository = memoryRepository();
let counter = 0;
const ctx = createContext({ repository, jira: fakeJira(), newId: () => `local-${++counter}` });
const transfers = createTransfers(ctx);
/** The preview has no Confluence. It keeps the pages in memory. */
let pageCount = 0;
const guides = createGuides(ctx, {
  listSpaces: async () => [{ id: '1', key: 'OPS', name: 'Store operations (sample)' }],
  savePage: async ({ title }) => ({ id: String(++pageCount), title, url: `https://example.com/${pageCount}` }),
  search: async () => [],
  readPage: async () => null,
});
const maintenance = createMaintenance(ctx);

/** The preview has no Google sign-in, so these links are only samples. */
const meetings = createMeetings(ctx, {
  isConnected: async () => true,
  saveEvent: async ({ eventId, meetId }) => ({ eventId: eventId ?? 'sample', url: 'https://example.com/calendar', meetUrl: meetId ? 'https://example.com/meet' : null }),
  removeEvent: async () => null,
});
const incidents = createIncidents(ctx, transfers, guides);
const directory = createDirectory(ctx);
const hiring = createHiring(ctx, guides);

/** The preview has no AI. Every photo and voice note gets the same sample answer. */
const SAMPLE_PHOTO = { kind: 'food-safety', itemKey: 'lettuce', batch: 'LE-207', storeText: '', description: 'Sample answer, because this preview does not use AI: the lettuce looks brown and wet.' };
const SAMPLE_VOICE = 'We are out of chicken (sample answer, this preview does not use AI)';
const quickFiles = {};
const quickJira = { ...ctx.jira, attach: async (key, file) => void (quickFiles[key] ??= []).push(file.name) };
const quick = createQuickReports({ ...ctx, jira: quickJira }, {
  readLater: async (issueKey) => void setTimeout(() => intake.handleTicket(issueKey), 1200),
});
const intake = createIntake(ctx, {
  transfers,
  incidents,
  guides,
  reader: { read: async ({ photos }) => (photos.length ? SAMPLE_PHOTO : { kind: 'unclear' }), transcribe: async () => SAMPLE_VOICE },
  tickets: {
    read: async (issueKey) => {
      const names = quickFiles[issueKey] ?? [];
      const { text } = await repository.get('intake', issueKey);
      return {
        summary: '', description: null, descriptionText: text, replies: [], labels: [], reporterId: 'local-user',
        photoIds: names.filter((n) => n.startsWith('photo')), voiceIds: names.filter((n) => n.startsWith('voice')),
      };
    },
    loadPhoto: async (id) => id,
    loadVoice: async (id) => id,
  },
});

async function seed() {
  for (const store of sampleStores()) await repository.create('store', store.id, store);
  for (const stock of sampleStock()) await repository.create('stock', stock.storeId, stock);
  for (const { id } of sampleStores().slice(0, 113)) {
    await repository.update('stock', id, (s) => ({ ...s, countedAt: Date.now() - 3600_000 }));
  }
  await directory.updateStock('oak-lawn', 'fryer', { quantity: 0 }, actor);
  await directory.updateStock('hyde-park', 'milk', { quantity: 2 }, actor);
  const ask = (storeId, itemKey, quantity) => transfers.report({ storeId, itemKey, quantity }, actor);
  const first = await ask('lincoln-park', 'fries', 5);
  await transfers.accept(first.id, actor);
  await transfers.send(first.id, actor);
  await transfers.confirmReceipt(first.id, actor);
  const second = await ask('logan-square', 'cook', 1);
  await transfers.accept(second.id, actor);
  await ask('hyde-park', 'milk', 6);
  await ask('oak-lawn', 'fryer', 1);
  await ask('schaumburg', 'chicken', 45);
  const loan = await ask('west-loop', 'grill', 1);
  for (const step of ['accept', 'send', 'confirmReceipt']) await transfers[step](loan.id, actor);
  const sour = { category: 'food-safety', itemKey: 'beef', batch: 'BE-201' };
  // One finished beef transfer of the suspect lot, so the recall pack has
  // shipping and receiving rows. It runs before the reports: a hold blocks sending.
  await directory.updateStock('humboldt-park', 'beef', { quantity: 20, batch: sour.batch }, actor);
  await directory.updateStock('wicker-park', 'beef', { quantity: 2, batch: sour.batch }, actor);
  const beef = await ask('wicker-park', 'beef', 8);
  if (beef.donorId !== 'humboldt-park') await transfers.assign(beef.id, 'humboldt-park', actor);
  for (const step of ['accept', 'send', 'confirmReceipt']) await transfers[step](beef.id, actor);
  for (const storeId of ['wicker-park', 'bucktown', 'humboldt-park']) {
    await directory.updateStock(storeId, 'beef', { quantity: 9, batch: sour.batch }, actor);
    await incidents.reportProblem({ storeId, ...sour }, actor);
  }
  await incidents.reportProblem({ storeId: 'evanston', category: 'payment', note: 'Card readers stopped working' }, actor);
  await incidents.reportProblem({ storeId: 'naperville', category: 'online-orders', note: 'Store shows as closed in the app' }, actor);
  await incidents.reportProblem({ storeId: 'cicero', category: 'building', note: 'Food license renewal is due next month' }, actor);
  await guides.start({ spaceId: '1' }, actor);
  for (const { key } of GUIDES) await guides.add({ key }, actor);
  const hire = (storeId, roleKey, name) => hiring.start({ storeId, roleKey, name }, actor);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const talk = (id, hour, who) => hiring.interview(id, { startsAt: tomorrow.setHours(hour, 0, 0, 0), interviewer: { accountId: 'demo-0', name: who } }, actor);
  await hire('evanston', 'cashier', 'Jordan Lee');
  await talk((await hire('west-loop', 'cook', 'Sofia Martinez')).id, 10, 'Ashley Carter');
  const newCook = await hire('hyde-park', 'cook', 'Daniel Brooks');
  await talk(newCook.id, 14, 'Ashley Carter');
  await hiring.decide(newCook.id, true, actor);
  for (const key of ['documents', 'food-card']) await hiring.completeTask(newCook.id, key, actor);
  await maintenance.loadSample(actor);
  await maintenance.book({ storeId: 'lincoln-park', machine: 'fryer', startsAt: tomorrow.setHours(8, 0, 0, 0), technician: 'Lakeside Repair' }, actor);
  // Older work, so the preview also shows an overdue item.
  const [milk] = (await repository.list('request')).filter((r) => r.itemKey === 'milk');
  await repository.update('request', milk.id, (r) => ({ ...r, severity: 'medium', createdAt: r.createdAt - 13 * 3600_000 }));
}
const ready = seed();

const people = ['Ashley Carter', 'Marcus Reed', 'Elena Torres'].map((name, i) => ({ accountId: `demo-${i}`, name }));
const nameOf = (id) => people.find((p) => p.accountId === id)?.name ?? 'You';
let headOffice = [{ accountId: 'local-user', name: 'You' }];

const endpoints = {
  getSetup: () => ({ ready: true, projectKey: 'SIG', isAdmin: true, projects: [] }),
  getOverview: () => directory.overview(actor),
  reportShortage: (p) => transfers.report(p, actor),
  acceptRequest: ({ id }) => transfers.accept(id, actor),
  declineRequest: ({ id, reason }) => transfers.decline(id, actor, reason),
  sendTransfer: ({ id }) => transfers.send(id, actor),
  receiveTransfer: ({ id }) => transfers.confirmReceipt(id, actor),
  returnTransfer: ({ id }) => transfers.confirmReturn(id, actor),
  splitRequest: ({ id }) => transfers.split(id, actor),
  cancelRequest: ({ id }) => transfers.cancel(id, actor),
  assignRequest: ({ id, storeId }) => transfers.assign(id, storeId, actor),
  reportProblem: (p) => incidents.reportProblem(p, actor),
  sendAlert: ({ id, message }) => incidents.approveAlert(id, message, actor),
  confirmAlert: ({ id, storeId }) => incidents.confirm(id, storeId, actor),
  resolveIncident: ({ id, note }) => incidents.resolve(id, note, actor),
  resolveReport: ({ id }) => incidents.resolveReport(id, actor),
  updateStock: ({ storeId, itemKey, ...count }) => directory.updateStock(storeId, itemKey, count, actor),
  searchUsers: ({ query }) => people.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())),
  setManager: ({ storeId, accountId }) => directory.setManager(storeId, accountId, nameOf(accountId), actor),
  addStore: (p) => directory.addStore(p, actor),
  getHeadOffice: () => headOffice,
  addHeadOffice: ({ accountId }) => (headOffice = [...headOffice, { accountId, name: nameOf(accountId) }]),
  removeHeadOffice: ({ accountId }) => {
    if (headOffice.length === 1) throw new Error('At least one person must stay in head office.');
    headOffice = headOffice.filter((p) => p.accountId !== accountId);
    return headOffice;
  },
  getGuides: () => guides.status(),
  getSpaces: () => guides.spaces(actor),
  startGuides: (p) => guides.start(p, actor),
  addGuide: (p) => guides.add(p, actor),
  addToGoogle: (p) => meetings.add(p, actor),
  bookService: (p) => maintenance.book(p, actor),
  finishService: (p) => maintenance.finish(p, actor),
  loadSampleServices: () => maintenance.loadSample(actor),
  startQuickReport: (p) => quick.start(p, actor),
  addQuickFile: (p) => quick.addFile(p, actor),
  sendQuickReport: ({ issueKey }) => quick.send(issueKey, actor),
  answerQuickReport: (p) => quick.answer(p, actor),
  cancelQuickReport: ({ issueKey }) => quick.cancel(issueKey, actor),
  getQuickReport: ({ issueKey }) => quick.status(issueKey, actor),
  requestReplacement: ({ id }) => incidents.requestReplacement(id, actor),
  startHiring: (p) => hiring.start(p, actor),
  planInterview: ({ id, startsAt, accountId }) => hiring.interview(id, { startsAt, interviewer: { accountId, name: nameOf(accountId) } }, actor),
  decideHire: ({ id, hired }) => hiring.decide(id, hired, actor),
  finishTask: ({ id, key }) => hiring.completeTask(id, key, actor),
  makeFirstWeekPlan: ({ id }) => hiring.makePage(id, actor),
  completeHire: ({ id }) => hiring.complete(id, actor),
  setStoreOpen: ({ storeId, open }) => directory.setOpen(storeId, open, actor),
};

export async function invoke(name, payload) {
  await ready;
  try {
    return { ok: true, data: await endpoints[name](payload ?? {}) };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

export const router = { open: (path) => console.info('Open', path) };
export const view = { theme: { enable: async () => {} } };
