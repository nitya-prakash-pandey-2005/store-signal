import { batchesOf } from './inventory.js';
import { WINDOW_MS } from './incidents.js';
import { STATUS } from './requests.js';

/**
 * Suspect-lot finder: "two reports, one cause".
 *
 * Grouping by signature only joins reports that name the same item and batch.
 * Staff often do not know the batch, or blame the wrong item. This module
 * crosses the stores that reported a food-safety problem with every lot those
 * stores hold or received by transfer, and ranks the lots that best explain
 * the reports. It also lists the stores that hold a suspect lot but have not
 * reported yet, so head office can warn them first.
 */

export const lotKey = (itemKey, batch) => `${itemKey}|${batch}`;

const eventAt = (request, status) => request.history?.find((h) => h.status === status)?.at ?? null;

const receivedAt = (request) => eventAt(request, STATUS.RECEIVED) ?? request.updatedAt ?? null;

/** Sent but not yet confirmed: the lot is on the road to the receiving store. */
const inTransit = (request) => request.status === STATUS.SENT;

const wasReceived = (request) =>
  request.status === STATUS.RECEIVED || request.status === STATUS.RETURNED;

/**
 * Every lot each store holds now, plus lots that reached it by transfer.
 * Returns Map<storeId, Map<lotKey, { itemKey, batch, via: 'stock' | transfer }>>.
 */
export function lotsByStore(stock, requests = []) {
  const byStore = new Map();
  const add = (storeId, itemKey, batch, via) => {
    if (!batch) return;
    if (!byStore.has(storeId)) byStore.set(storeId, new Map());
    const lots = byStore.get(storeId);
    const key = lotKey(itemKey, batch);
    if (!lots.has(key)) lots.set(key, { itemKey, batch, via: [] });
    lots.get(key).via.push(via);
  };
  for (const { storeId, items } of stock) {
    for (const [itemKey, entry] of Object.entries(items ?? {})) {
      // An empty shelf no longer holds the lot, even if its last batch is remembered.
      if (!(entry?.quantity > 0)) continue;
      for (const batch of batchesOf(entry)) add(storeId, itemKey, batch, 'stock');
    }
  }
  for (const request of requests) {
    if (!wasReceived(request)) continue;
    for (const batch of request.batches ?? []) {
      add(request.storeId, request.itemKey, batch, {
        transfer: request.issueKey ?? request.id,
        from: request.donorId,
        at: receivedAt(request),
      });
    }
  }
  return byStore;
}

/** Food-safety reports that are still open and recent enough to share a cause. */
export function openSafetyReports(reports, now, windowMs = WINDOW_MS) {
  return reports.filter(
    (r) => r.category === 'food-safety' && r.status === 'OPEN' && now - r.createdAt <= windowMs,
  );
}

/**
 * Ranks the lots that best explain a set of food-safety reports.
 *
 * Score, highest first:
 *  1. how many reporting stores hold the lot (more stores explained is better);
 *  2. how many reports name the lot's item (staff hint);
 *  3. how rare the lot is across the chain (a lot at 3 stores explains 3
 *     reports better than one at every store).
 */
export function suspectLots({ reports, stock, requests = [], now, windowMs = WINDOW_MS, limit = 5 }) {
  const open = openSafetyReports(reports, now, windowMs);
  const reportingStores = [...new Set(open.map((r) => r.storeId))];
  if (reportingStores.length < 2) return { reportingStores, suspects: [] };

  const byStore = lotsByStore(stock, requests);
  const holders = new Map();
  for (const [storeId, lots] of byStore) {
    for (const [key, lot] of lots) {
      if (!holders.has(key)) holders.set(key, { ...lot, stores: new Set(), transfers: [] });
      const entry = holders.get(key);
      entry.stores.add(storeId);
      for (const via of lot.via) if (via !== 'stock') entry.transfers.push({ to: storeId, ...via });
    }
  }

  const chainSize = Math.max(byStore.size, 1);
  // Hints count stores, not reports, so one store filing three times is one hint.
  const stores = (list) => new Set(list.map((r) => r.storeId)).size;
  const named = (itemKey) => stores(open.filter((r) => r.itemKey === itemKey));
  // Batch codes repeat across items (chicken and cheese can both be CH-203),
  // so a batch hint only counts when the report also names the same item.
  const namedBatch = (itemKey, batch) =>
    stores(open.filter((r) => r.itemKey === itemKey && r.batch === batch));

  const suspects = [...holders.entries()]
    .map(([key, lot]) => {
      const explains = reportingStores.filter((s) => lot.stores.has(s));
      const exposed = [...lot.stores].filter((s) => !reportingStores.includes(s));
      return {
        lot: key,
        itemKey: lot.itemKey,
        batch: lot.batch,
        explains,
        missing: reportingStores.filter((s) => !lot.stores.has(s)),
        coverage: explains.length / reportingStores.length,
        hints: named(lot.itemKey) + namedBatch(lot.itemKey, lot.batch),
        namedBy: named(lot.itemKey),
        storesHolding: lot.stores.size,
        spread: lot.stores.size / chainSize,
        exposed,
        transfers: lot.transfers,
      };
    })
    .filter((s) => s.explains.length >= 2)
    .sort(
      (a, b) =>
        b.explains.length - a.explains.length ||
        b.hints - a.hints ||
        a.spread - b.spread ||
        a.lot.localeCompare(b.lot),
    )
    .slice(0, limit)
    .map((s) => ({ ...s, why: explain(s, reportingStores.length) }));

  return { reportingStores, suspects };
}

function explain(s, reporting) {
  const parts = [`Held by ${s.explains.length} of ${reporting} reporting stores`];
  if (s.namedBy) parts.push(`named by ${s.namedBy} reporting store${s.namedBy === 1 ? '' : 's'}`);
  parts.push(`at ${s.storesHolding} store${s.storesHolding === 1 ? '' : 's'} in the chain`);
  if (s.transfers.length) parts.push(`moved by ${s.transfers.length} transfer${s.transfers.length === 1 ? '' : 's'}`);
  if (s.exposed.length) parts.push(`${s.exposed.length} more store${s.exposed.length === 1 ? '' : 's'} should check it`);
  return `${parts.join(', ')}.`;
}

/**
 * Forward trace for one lot: every store that holds it and every transfer that
 * moved it, in time order. This is what a recall needs within 24 hours.
 */
export function traceLot({ itemKey, batch, stock, requests = [] }) {
  const key = lotKey(itemKey, batch);
  const byStore = lotsByStore(stock, requests);
  const stores = [...byStore].filter(([, lots]) => lots.has(key)).map(([storeId]) => storeId);
  const moves = requests
    .filter((r) => (wasReceived(r) || inTransit(r)) && r.itemKey === itemKey && (r.batches ?? []).includes(batch))
    .map((r) => ({
      transfer: r.issueKey ?? r.id,
      from: r.donorId,
      to: r.storeId,
      quantity: r.quantity,
      sentAt: eventAt(r, STATUS.SENT),
      at: inTransit(r) ? null : receivedAt(r),
      inTransit: inTransit(r),
    }))
    .sort((a, b) => (a.sentAt ?? a.at ?? 0) - (b.sentAt ?? b.at ?? 0));
  // Stores the lot is on its way to also need the warning.
  const arriving = moves.filter((m) => m.inTransit && !stores.includes(m.to)).map((m) => m.to);
  return { lot: key, itemKey, batch, stores: [...stores, ...new Set(arriving)], moves };
}
