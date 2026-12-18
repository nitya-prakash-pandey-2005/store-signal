import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { recordCount } from '../domain/inventory.js';
import { requireHeadOffice, requireStoreAccess } from '../domain/policy.js';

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

  return { updateStock, setOpen, setManager };
}
