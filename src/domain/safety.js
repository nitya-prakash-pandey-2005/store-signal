import { batchesOf } from './inventory.js';

/**
 * Food safety holds. Each hold names an item and, when known, the batch.
 * Without a batch, only shelves at the reporting stores are held.
 */
export function holdsFromReports(reports) {
  return reports
    .filter((r) => r.category === 'food-safety' && r.itemKey && r.status !== 'RESOLVED')
    .map((r) => ({ itemKey: r.itemKey, batch: r.batch ?? null, storeIds: [r.storeId] }));
}

export function isHeld(holds, storeId, itemKey, entry) {
  const batches = batchesOf(entry);
  return holds.some(
    (hold) =>
      hold.itemKey === itemKey &&
      (hold.storeIds.includes(storeId) || (hold.batch && batches.includes(hold.batch))),
  );
}
