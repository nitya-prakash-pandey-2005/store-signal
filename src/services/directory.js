import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { recordCount } from '../domain/inventory.js';
import { requireStoreAccess } from '../domain/policy.js';

export function createDirectory(ctx) {
  const { repository } = ctx;

  /** Records a stock count. POS feeds and manual updates both arrive here. */
  async function updateStock(storeId, itemKey, count, actor) {
    requireStoreAccess(actor, await ctx.store(storeId));
    if (!findItem(itemKey)) throw invalid('That item is not in the catalogue.');
    return repository.update('stock', storeId, (stock) => recordCount(stock, itemKey, count));
  }

  return { updateStock };
}
