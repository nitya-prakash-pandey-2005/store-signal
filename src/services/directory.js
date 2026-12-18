import { storesPending } from '../domain/alerts.js';
import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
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
    return repository.update('stock', storeId, (stock) => recordCount(stock, itemKey, count));
  }

  async function setOpen(storeId, open, actor) {
    requireStoreAccess(actor, await ctx.store(storeId));
    return repository.update('store', storeId, (store) => ({ ...store, open: Boolean(open) }));
  }

  async function setManager(storeId, accountId, actor) {
    requireHeadOffice(actor);
    await ctx.store(storeId);
    return repository.update('store', storeId, (s) => ({ ...s, managerAccountId: accountId || null }));
  }

  /** Everything the head office page shows, in one call. */
  async function overview(actor) {
    const [stores, stock, requests, reports, incidents] = await Promise.all(
      ['store', 'stock', 'request', 'report', 'incident'].map((kind) => repository.list(kind)),
    );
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
      holds: holdsFromReports(reports),
      isHeadOffice: Boolean(actor?.isHeadOffice),
    };
  }

  return { updateStock, setOpen, setManager, overview };
}
