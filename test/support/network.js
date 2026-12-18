import { createContext } from '../../src/services/network.js';
import { fakeJira, memoryRepository } from './memory.js';

export const headOffice = { accountId: 'hq', isHeadOffice: true };
export const managerOf = (id) => ({ accountId: `m-${id}` });

const shelf = (quantity, batch) => ({
  beef: { quantity, minimum: 3, reserved: 0, batch },
  fryer: { quantity: quantity > 1 ? 2 : 1, minimum: 1, reserved: 0, batch: null },
  'order-capacity': { quantity, minimum: 3, reserved: 0, batch: null },
});

/** Four stores on a line: kenwood is short, bridgeport is nearest, then austin, then pilsen. */
export async function testNetwork() {
  const repository = memoryRepository();
  const jira = fakeJira();
  let time = 1_000_000;
  let id = 0;
  const ctx = createContext({ repository, jira, now: () => time, newId: () => `id${++id}` });
  const rows = [
    ['kenwood', 41.5, 1, 'PN-1'],
    ['bridgeport', 41.52, 20, 'PN-1'],
    ['austin', 41.54, 20, 'PN-2'],
    ['pilsen', 41.6, 20, 'PN-2'],
  ];
  for (const [store, lat, quantity, batch] of rows) {
    await repository.create('store', store, {
      id: store, name: store, area: store, lat, lon: -87.6, open: true, managerAccountId: `m-${store}`,
    });
    await repository.create('stock', store, { storeId: store, items: shelf(quantity, batch) });
  }
  return { ctx, repository, jira, advance: (ms) => (time += ms) };
}
