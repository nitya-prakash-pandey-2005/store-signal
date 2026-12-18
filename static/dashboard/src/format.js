import { findItem } from '../../../src/domain/catalogue.js';
import { label } from '../../../src/domain/requests.js';

export const amount = ({ itemKey, quantity }) => {
  const item = findItem(itemKey);
  if (!item) return `${quantity} ${itemKey}`;
  const unit = quantity === 1 || ['kg'].includes(item.unit) ? item.unit : plural(item.unit);
  return `${quantity} ${unit} of ${item.name.toLowerCase()}`;
};
const plural = (unit) => ({ person: 'people', 'orders per hour': 'orders per hour' })[unit] ?? `${unit}s`;

export const itemName = (key) => findItem(key)?.name ?? key;
export const statusName = (status) => label(status).replace(/^./, (c) => c.toUpperCase());
export const rupees = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

export function ago(time, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - time) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}
