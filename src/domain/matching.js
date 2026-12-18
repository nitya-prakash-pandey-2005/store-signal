import { distanceKm } from './geo.js';
import { batchesOf, spareQuantity } from './inventory.js';
import { isHeld } from './safety.js';

/** Why a store cannot help, or null when it can. */
export function exclusionReason({ donor, stock, request, holds }) {
  const entry = stock?.items?.[request.itemKey];
  if (donor.id === request.storeId) return 'same-store';
  if (!donor.open) return 'closed';
  if (request.declinedBy?.includes(donor.id)) return 'declined';
  if (isHeld(holds, donor.id, request.itemKey, entry)) return 'safety-hold';
  if (spareQuantity(entry) <= 0) return 'no-spare';
  return null;
}

/** Stores able to cover the whole request, nearest first. */
export function rankDonors({ request, stores, stockByStore, holds = [] }) {
  const origin = stores.find((s) => s.id === request.storeId);
  if (!origin) return { candidates: [], excluded: [] };

  const candidates = [];
  const excluded = [];
  for (const donor of stores) {
    const stock = stockByStore[donor.id];
    const reason = exclusionReason({ donor, stock, request, holds });
    if (reason === 'same-store') continue;
    if (reason) {
      excluded.push({ storeId: donor.id, name: donor.name, reason });
      continue;
    }
    const entry = stock.items[request.itemKey];
    candidates.push({
      storeId: donor.id,
      name: donor.name,
      spare: spareQuantity(entry),
      distanceKm: Math.round(distanceKm(origin, donor) * 10) / 10,
      batches: batchesOf(entry),
      coversAll: spareQuantity(entry) >= request.quantity,
    });
  }
  candidates.sort(
    (a, b) =>
      Number(b.coversAll) - Number(a.coversAll) ||
      a.distanceKm - b.distanceKm ||
      b.spare - a.spare ||
      a.storeId.localeCompare(b.storeId),
  );
  return { candidates, excluded };
}

/**
 * Shares a large request between several stores, nearest first.
 * Returns null when all stores together still cannot cover it.
 */
export function planSplit(quantity, candidates) {
  const parts = [];
  let left = quantity;
  for (const { storeId, name, spare, distanceKm: km } of [...candidates].sort((a, b) => a.distanceKm - b.distanceKm)) {
    if (left <= 0) break;
    const share = Math.min(spare, left);
    parts.push({ storeId, name, distanceKm: km, quantity: share });
    left = Math.round((left - share) * 1000) / 1000;
  }
  return left > 0 ? null : parts;
}
