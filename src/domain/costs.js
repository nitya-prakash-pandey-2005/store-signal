import { findItem } from './catalogue.js';
import { STATUS } from './requests.js';

/** Estimated goods value of one transfer. The receiving store pays. */
export const transferCost = (request) =>
  Math.round(request.quantity * (findItem(request.itemKey)?.unitCost ?? 0));

/** Net amount per store: positive is owed to the store, negative is owed by it. */
export function balances(requests) {
  const totals = {};
  for (const request of requests) {
    if (request.status !== STATUS.RECEIVED) continue;
    const cost = transferCost(request);
    if (!cost) continue;
    totals[request.donorId] = (totals[request.donorId] ?? 0) + cost;
    totals[request.storeId] = (totals[request.storeId] ?? 0) - cost;
  }
  return totals;
}
