import { findItem, matchItem } from './catalogue.js';
import { isBatch, isTooMany } from './limits.js';

const clean = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Finds the store named in free text. The first one mentioned is the one that
 * needs help. At the same place, the longer name wins.
 */
export function matchStore(text, stores) {
  const haystack = ` ${clean(text)} `;
  return stores
    .map((store) => ({ store, at: haystack.indexOf(` ${clean(store.area)} `) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at || b.store.area.length - a.store.area.length)[0]?.store;
}

/** Reads a quantity such as "5 lb" or "need 2 cooks". Ignores clock times. */
export function matchQuantity(text) {
  const found = String(text ?? '').match(
    /(?:^|\s)(\d+(?:\.\d+)?)(?!\s*(?:am|pm|:|\.\d|minutes?|hours?|stores?))(?=\s|[a-z]|$|[,.])/i,
  );
  return found ? Number(found[1]) : undefined;
}

const CATEGORY_WORDS = [
  ['food-safety', /\b(sour|spoil(?:ed|t)?|rotten|smells?|mouldy?|moldy?|slimy|stale|expired|contaminat\w*|past (?:its|the|their) (?:date|use by date|sell by date))\b/i],
  ['pos-it', /\b(pos|billing|internet|wifi|login|software)\b/i],
  ['payment', /\b(payment|refund|card (?:reader|machine))\b/i],
  ['online-orders', /\b(delivery app|online orders?)\b/i],
  ['equipment', /\b(fridge|freezer|oven|broken|not working|repair)\b/i],
  ['supply', /\b(late delivery|delivery (?:is )?late|not delivered|damaged)\b/i],
  ['building', /\b(electricity|power|water|leak\w*|licen[cs]e|pest\w*)\b/i],
  ['complaint', /\b(complain\w*|customer)\b/i],
];

export const matchCategory = (text) => CATEGORY_WORDS.find(([, words]) => words.test(text))?.[0];

/** "We are out of beef" means nothing is left, whatever the last count says. */
const RAN_OUT = /\b(out of(?! order)|run(?:s|ning)? out|ran out|none left|nothing left|no more|finished|sold out)\b/i;

export const matchBatch = (text) =>
  String(text ?? '').match(/\bbatch\s*(?:no\.?|number|#|:)?\s*([a-z]*-?\d[\w-]*)/i)?.[1].toUpperCase();

/** Turns ticket text into structured fields and lists what is still missing. */
export function parseTicket(text, stores) {
  const store = matchStore(text, stores);
  const item = matchItem(text);
  const category = matchCategory(text);
  const fields = { storeId: store?.id, itemKey: item?.key, batch: matchBatch(text) };
  if (category) {
    const missing = [!store && 'store', category === 'food-safety' && !item && 'item'];
    return { type: 'problem', ...fields, category, missing: missing.filter(Boolean) };
  }
  const quantity = matchQuantity(text);
  const missing = [!store && 'store', !item && 'item', !(quantity > 0) && 'quantity'].filter(Boolean);
  return { type: 'shortage', ...fields, quantity, ranOut: RAN_OUT.test(text), unit: findItem(item?.key)?.unit, missing };
}

/**
 * Joins what the person wrote with what AI understood. Clear written details
 * win, because the person at the store knows best.
 */
export function mergeFacts(written, photo, stores) {
  if (!photo) return written;
  // Nothing in the words and nothing for AI either: this is probably not a store problem.
  if (photo.kind === 'unclear') return written.type === 'shortage' && !written.itemKey ? { ...written, unclear: true } : written;
  const isProblem = written.type === 'problem' || photo.kind !== 'shortage';
  const itemKey = written.itemKey ?? photo.itemKey;
  const facts = {
    storeId: written.storeId ?? matchStore(photo.storeText, stores)?.id,
    itemKey,
    batch: written.batch ?? photo.batch,
    seen: photo.description,
    blocking: photo.blocking,
  };
  if (isProblem) {
    const category = written.category ?? photo.kind;
    return withMissing({ type: 'problem', ...facts, category });
  }
  return withMissing({ type: 'shortage', ...facts, ranOut: Boolean(written.ranOut || photo.ranOut), quantity: written.quantity ?? photo.quantity, unit: findItem(itemKey)?.unit });
}

/** Lists what is still needed before the app can act. An impossible amount or batch is asked for again. */
export function withMissing(found) {
  const facts = {
    ...found,
    quantity: found.itemKey && isTooMany(found.itemKey, found.quantity) ? undefined : found.quantity,
    batch: isBatch(found.batch) ? found.batch : undefined,
  };
  const needsItem = facts.type === 'shortage' || facts.category === 'food-safety';
  const missing = [
    !facts.storeId && 'store',
    needsItem && !facts.itemKey && 'item',
    facts.type === 'shortage' && !(facts.quantity > 0) && 'quantity',
  ];
  return { ...facts, missing: missing.filter(Boolean) };
}
