import { conflict, invalid } from './errors.js';
import { checkBatch, checkMost } from './limits.js';

/** Quantity a store can give away without going below its own minimum. */
export function spareQuantity(entry) {
  if (!entry) return 0;
  const spare = entry.quantity - entry.minimum - (entry.reserved ?? 0);
  return Math.max(0, spare);
}

const withEntry = (stock, itemKey, change) => ({
  ...stock,
  items: { ...stock.items, [itemKey]: { ...stock.items[itemKey], ...change } },
});

/** Holds stock for an approved transfer so it cannot be promised twice. */
export function reserve(stock, itemKey, quantity) {
  const entry = stock.items[itemKey];
  if (spareQuantity(entry) < quantity) {
    throw conflict('This store no longer has enough to share.');
  }
  return withEntry(stock, itemKey, { reserved: (entry.reserved ?? 0) + quantity });
}

/** Gives a hold back when a transfer is cancelled before it is sent. */
export function release(stock, itemKey, quantity) {
  const entry = stock.items[itemKey];
  if (!entry) return stock;
  return withEntry(stock, itemKey, { reserved: Math.max(0, (entry.reserved ?? 0) - quantity) });
}

/** Removes sent goods from the giving store and clears their hold. */
export function dispatch(stock, itemKey, quantity) {
  const entry = stock.items[itemKey];
  if (!entry || entry.quantity < quantity) throw conflict('There is not enough stock to send.');
  return withEntry(release(stock, itemKey, quantity), itemKey, {
    quantity: entry.quantity - quantity,
  });
}

/**
 * Adds received goods. Mixing two batches makes the batch unknown, so a later
 * food safety check has to treat the whole shelf with care.
 */
export function receive(stock, itemKey, quantity, batch = null) {
  const entry = stock.items[itemKey] ?? { quantity: 0, minimum: 0, reserved: 0, batch };
  const sameBatch = entry.quantity === 0 || entry.batch === batch;
  return {
    ...stock,
    items: {
      ...stock.items,
      [itemKey]: {
        ...entry,
        quantity: entry.quantity + quantity,
        batch: sameBatch ? batch : null,
        batches: [...new Set([...(entry.quantity ? batchesOf(entry) : []), batch].filter(Boolean))],
      },
    },
  };
}

export const batchesOf = (entry) => entry?.batches ?? (entry?.batch ? [entry.batch] : []);

/** Records a manual count from the store. */
export function recordCount(stock, itemKey, { quantity, minimum, batch }) {
  const entry = stock.items[itemKey] ?? { quantity: 0, minimum: 0, reserved: 0, batch: null };
  if (!Number.isFinite(quantity) || quantity < 0) throw invalid('Quantity must be zero or more.');
  if (minimum !== undefined && (!Number.isFinite(minimum) || minimum < 0)) {
    throw invalid('Minimum must be zero or more.');
  }
  checkMost(itemKey, Math.max(quantity, minimum ?? 0));
  const counted = checkBatch(batch);
  const next = { ...entry, quantity, minimum: minimum ?? entry.minimum };
  if (counted) Object.assign(next, { batch: counted, batches: [counted] });
  return { ...stock, items: { ...stock.items, [itemKey]: next } };
}

/** Takes a loan out of the borrowing store, even if its own count has changed. */
export function giveBack(stock, itemKey, quantity) {
  const entry = stock.items[itemKey];
  if (!entry) return stock;
  return withEntry(stock, itemKey, { quantity: Math.max(0, entry.quantity - quantity) });
}

/** True when anything on the shelf is below the store's own minimum. */
export const isLow = (stock) => Object.values(stock.items).some((i) => i.quantity < i.minimum);

const DAY_MS = 24 * 60 * 60 * 1000;

/** Old counts make matching unreliable, so stores should count every day. */
export const needsCount = (stock, now) => !stock.countedAt || now - stock.countedAt > DAY_MS;
