import { describeAmount, findItem } from '../../../src/domain/catalogue.js';

export const amount = ({ itemKey, quantity }) => describeAmount(itemKey, quantity);
export const itemName = (key) => findItem(key)?.name ?? key;
export const sentence = (text) => text.replace(/^./, (c) => c.toUpperCase());
export const dollars = (value) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

export function ago(time, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - time) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

function duration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
}

export const deadline = (due, now = Date.now()) =>
  due <= now ? `Overdue by ${duration(now - due)}` : `Due in ${duration(due - now)}`;

/** How long something has been open. */
export const elapsed = (time, now = Date.now()) => duration(now - time);
