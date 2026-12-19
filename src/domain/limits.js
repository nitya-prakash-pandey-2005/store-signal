import { KINDS, findItem, withUnit } from './catalogue.js';
import { invalid } from './errors.js';

/** The most that makes sense for one store. Larger numbers are typing mistakes or misuse. */
const MOST = { [KINDS.STOCK]: 10_000, [KINDS.EQUIPMENT]: 100, [KINDS.STAFF]: 100, [KINDS.ORDERS]: 1_000 };
export const NOTE_LENGTH = 1_000;
const YEAR_MS = 366 * 24 * 60 * 60 * 1000;
const BATCH = /^[A-Z0-9][A-Z0-9 ./#-]{0,39}$/;

/** Stops a quantity that no store could need or hold. */
export const isTooMany = (itemKey, quantity) => quantity > MOST[findItem(itemKey).kind];

export function checkMost(itemKey, quantity) {
  const { kind, name, unit } = findItem(itemKey);
  if (isTooMany(itemKey, quantity)) throw invalid(`${name}: enter ${withUnit(MOST[kind], unit)} or less.`);
}

/** Returns tidy text, or null when it is empty. Text that is too long is refused, not cut. */
export function checkText(value, name, most = NOTE_LENGTH) {
  const text = String(value ?? '').trim();
  if (text.length > most) throw invalid(`The ${name} is too long. Use ${most} characters or less.`);
  return text || null;
}

/** Batch numbers are letters and numbers, as printed on a box. */
export const isBatch = (value) => BATCH.test(value);

export function checkBatch(value) {
  const batch = String(value ?? '').trim().toUpperCase();
  if (batch && !isBatch(batch)) throw invalid('Enter the batch number as it is printed, for example BE-201.');
  return batch || null;
}

/** Visits and interviews are planned for the next 12 months. */
export function checkWhen(startsAt, now, what) {
  if (!Number.isFinite(startsAt)) throw invalid(`Choose a date and time for the ${what}.`);
  if (startsAt <= now) throw invalid('Choose a time in the future.');
  if (startsAt > now + YEAR_MS) throw invalid('Choose a time in the next 12 months.');
}
