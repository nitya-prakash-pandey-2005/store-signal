/**
 * Local stand-in for the Forge bridge. It runs the real services on in-memory
 * storage with sample data. It is never part of the deployed app.
 */
import { createDirectory } from '../../../src/services/directory.js';
import { createIncidents } from '../../../src/services/incidents.js';
import { createContext } from '../../../src/services/network.js';
import { createTransfers } from '../../../src/services/transfers.js';
import { sampleStock, sampleStores } from '../../../src/data/sample.js';
import { fakeJira, memoryRepository } from '../../../test/support/memory.js';

const actor = { accountId: 'local-user', isHeadOffice: true };
const repository = memoryRepository();
let counter = 0;
const ctx = createContext({ repository, jira: fakeJira(), newId: () => `local-${++counter}` });
const transfers = createTransfers(ctx);
const incidents = createIncidents(ctx, transfers);
const directory = createDirectory(ctx);

async function seed() {
  for (const store of sampleStores()) await repository.create('store', store.id, store);
  for (const stock of sampleStock()) await repository.create('stock', stock.storeId, stock);
  for (const { id } of sampleStores().slice(0, 34)) {
    await repository.update('stock', id, (s) => ({ ...s, countedAt: Date.now() - 3600_000 }));
  }
  await directory.updateStock('katraj', 'mixer', { quantity: 0 }, actor);
  await directory.updateStock('hadapsar', 'milk', { quantity: 2 }, actor);
  const ask = (storeId, itemKey, quantity) => transfers.report({ storeId, itemKey, quantity }, actor);
  const first = await ask('kothrud', 'rice', 5);
  await transfers.accept(first.id, actor);
  await transfers.send(first.id, actor);
  await transfers.confirmReceipt(first.id, actor);
  const second = await ask('wakad', 'cook', 1);
  await transfers.accept(second.id, actor);
  await ask('hadapsar', 'milk', 6);
  await ask('katraj', 'mixer', 1);
  await ask('nigdi', 'chicken', 60);
  const loan = await ask('deccan', 'induction', 1);
  for (const step of ['accept', 'send', 'confirmReceipt']) await transfers[step](loan.id, actor);
  const sour = { category: 'food-safety', itemKey: 'paneer', batch: 'PA-201' };
  for (const storeId of ['viman-nagar', 'kharadi', 'wagholi']) await incidents.reportProblem({ storeId, ...sour }, actor);
  await incidents.reportProblem({ storeId: 'camp', category: 'payment', note: 'UPI and card payments both fail' }, actor);
  await incidents.reportProblem({ storeId: 'baner', category: 'online-orders', note: 'Store shows as closed in the app' }, actor);
  await incidents.reportProblem({ storeId: 'warje', category: 'building', note: 'Licence renewal due next month' }, actor);
  // Older work, so the preview also shows an overdue item.
  const [milk] = (await repository.list('request')).filter((r) => r.itemKey === 'milk');
  await repository.update('request', milk.id, (r) => ({ ...r, severity: 'medium', createdAt: r.createdAt - 13 * 3600_000 }));
}
const ready = seed();

const people = ['Asha Kulkarni', 'Rohan Patil', 'Meera Joshi'].map((name, i) => ({ accountId: `demo-${i}`, name }));
const nameOf = (id) => people.find((p) => p.accountId === id)?.name ?? 'You';
let headOffice = [{ accountId: 'local-user', name: 'You' }];

const endpoints = {
  getSetup: () => ({ ready: true, projectKey: 'QFS', isAdmin: true, projects: [] }),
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
