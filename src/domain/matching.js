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
