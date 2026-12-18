import { createContext } from '../../src/services/network.js';
import { fakeJira, memoryRepository } from './memory.js';

export const headOffice = { accountId: 'hq', isHeadOffice: true };
export const managerOf = (id) => ({ accountId: `m-${id}` });

const shelf = (quantity, batch) => ({
  paneer: { quantity, minimum: 3, reserved: 0, batch },
  mixer: { quantity: quantity > 1 ? 2 : 1, minimum: 1, reserved: 0, batch: null },
  'order-capacity': { quantity, minimum: 3, reserved: 0, batch: null },
});

/** Four stores on a line: kothrud is short, baner is nearest, then aundh, then wakad. */
export async function testNetwork() {
  const repository = memoryRepository();
  const jira = fakeJira();
  let time = 1_000_000;
  let id = 0;
  const ctx = createContext({ repository, jira, now: () => time, newId: () => `id${++id}` });
  const rows = [
    ['kothrud', 18.5, 1, 'PN-1'],
    ['baner', 18.52, 20, 'PN-1'],
    ['aundh', 18.54, 20, 'PN-2'],
    ['wakad', 18.6, 20, 'PN-2'],
  ];
  for (const [store, lat, quantity, batch] of rows) {
    await repository.create('store', store, {
      id: store, name: store, area: store, lat, lon: 73.8, open: true, managerAccountId: `m-${store}`,
    });
    await repository.create('stock', store, { storeId: store, items: shelf(quantity, batch) });
  }
  return { ctx, repository, jira, advance: (ms) => (time += ms) };
}
