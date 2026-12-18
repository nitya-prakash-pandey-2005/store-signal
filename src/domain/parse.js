import { findItem, matchItem } from './catalogue.js';

const clean = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Finds the store named in free text. "Pimple Saudagar" must beat "Pimple". */
export function matchStore(text, stores) {
  const haystack = ` ${clean(text)} `;
  return stores
    .filter((s) => haystack.includes(` ${clean(s.area)} `))
    .sort((a, b) => b.area.length - a.area.length)[0];
}

/** Reads a quantity such as "5 kg" or "need 2 cooks". Ignores clock times. */
export function matchQuantity(text) {
  const found = String(text ?? '').match(
    /(?:^|\s)(\d+(?:\.\d+)?)(?!\s*(?:am|pm|:|\.\d|minutes?|hours?|stores?))(?=\s|[a-z]|$|[,.])/i,
  );
  return found ? Number(found[1]) : undefined;
}
