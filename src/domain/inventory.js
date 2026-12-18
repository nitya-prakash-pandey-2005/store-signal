/** Quantity a store can give away without going below its own minimum. */
export function spareQuantity(entry) {
  if (!entry) return 0;
  const spare = entry.quantity - entry.minimum - (entry.reserved ?? 0);
  return Math.max(0, spare);
}
