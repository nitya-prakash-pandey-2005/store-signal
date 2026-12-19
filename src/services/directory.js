import { storesPending } from '../domain/alerts.js';
import { CATALOGUE, findItem } from '../domain/catalogue.js';
import { conflict, invalid } from '../domain/errors.js';
import { recordCount } from '../domain/inventory.js';
import { canActFor, requireHeadOffice, requireStoreAccess } from '../domain/policy.js';
import { holdsFromReports } from '../domain/safety.js';
import { summarise } from '../domain/summary.js';

export function createDirectory(ctx) {
  const { repository } = ctx;

  /** Records a stock count. POS feeds and manual updates both arrive here. */
  async function updateStock(storeId, itemKey, count, actor) {
    requireStoreAccess(actor, await ctx.store(storeId));
    if (!findItem(itemKey)) throw invalid('That item is not in the catalogue.');
    return repository.update('stock', storeId, (stock) => ({
      ...recordCount(stock, itemKey, count),
      countedAt: ctx.now(),
    }));
  }

  /** Adds a store with empty shelves. Its manager then records the first count. */
  async function addStore({ area, lat, lon }, actor) {
    requireHeadOffice(actor);
    const name = String(area ?? '').trim();
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!id || name.length > 60) throw invalid('Enter an area name of up to 60 letters.');
    const inRange = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;
    if (!inRange(lat, 90) || !inRange(lon, 180)) throw invalid('Enter a valid latitude and longitude.');
    if (await repository.get('store', id)) throw conflict(`A store in ${name} already exists.`);
    const store = { id, name, area: name, lat, lon, open: true, managerAccountId: null };
    const empty = { quantity: 0, minimum: 0, reserved: 0, batch: null };
    await repository.create('stock', id, {
      storeId: id,
      items: Object.fromEntries(CATALOGUE.map((item) => [item.key, empty])),
    });
    await repository.create('store', id, store);
    return store;
  }

  async function setOpen(storeId, open, actor) {
    requireStoreAccess(actor, await ctx.store(storeId));
    return repository.update('store', storeId, (store) => ({ ...store, open: Boolean(open) }));
  }

  async function setManager(storeId, accountId, name, actor) {
    requireHeadOffice(actor);
    await ctx.store(storeId);
    return repository.update('store', storeId, (s) => ({ ...s, managerAccountId: accountId || null, managerName: accountId ? (name ?? null) : null }));
  }

  const managesAnyStore = async (actor) =>
    (await repository.list('store')).some((s) => canActFor(actor, s));

  /** Everything the head office page shows, in one call. */
  async function overview(actor) {
    const [stores, stock, requests, reports, incidents, hires, services] = await Promise.all(
      ['store', 'stock', 'request', 'report', 'incident', 'hire', 'service'].map((kind) => repository.list(kind)),
    );
    const mine = new Set(stores.filter((s) => canActFor(actor, s)).map((s) => s.id));
    const newestFirst = (a, b) => b.createdAt - a.createdAt;
    return {
      summary: summarise({ stores, requests, incidents }),
      stores: stores
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({ ...s, canAct: canActFor(actor, s) })),
      stock,
      requests: requests.sort(newestFirst),
      reports: reports.sort(newestFirst),
      incidents: incidents.sort(newestFirst).map((i) => ({ ...i, pending: storesPending(i) })),
      hires: hires.filter((h) => mine.has(h.storeId)).sort(newestFirst),
      services: services.filter((s) => mine.has(s.storeId)),
      holds: holdsFromReports(reports),
      isHeadOffice: Boolean(actor?.isHeadOffice),
    };
  }

  return { updateStock, addStore, setOpen, setManager, managesAnyStore, overview };
}
