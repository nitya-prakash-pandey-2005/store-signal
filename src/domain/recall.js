import { findItem } from './catalogue.js';
import { batchesOf } from './inventory.js';
import { traceLot } from './trace.js';

/**
 * Regulator recall pack for one lot.
 *
 * Under FSMA 204 a move between two stores of the same company is a shipping
 * event for one store and a receiving event for the other (21 CFR 1.1310). If
 * FDA asks during an outbreak or recall, the records must reach it within 24
 * hours as an electronic sortable spreadsheet (21 CFR 1.1455(c)(3)(ii)).
 *
 * The columns follow the shipping and receiving Key Data Elements
 * (21 CFR 1.1340 and 1.1345) and FDA's sortable spreadsheet template. This is
 * a demo aid, not a compliance certification or legal advice.
 */

export const DISCLAIMER =
  'Columns follow the FSMA 204 shipping and receiving Key Data Elements (21 CFR 1.1340, 1.1345). Demo aid, not a compliance certification or legal advice.';

export const COLUMNS = Object.freeze([
  'CTE',
  'Traceability Lot Code',
  'Quantity',
  'Unit of Measure',
  'Product Description',
  'Food Traceability List',
  'From Location',
  'From Coordinates',
  'To Location',
  'To Coordinates',
  'Date (mm/dd/yyyy, UTC)',
  'Traceability Lot Code Source Reference',
  'Reference Document Type',
  'Reference Document Number',
]);

export const HOLDER_COLUMNS = Object.freeze([
  'Store',
  'Area',
  'Coordinates',
  'Traceability Lot Code',
  'Product Description',
  'Quantity On Hand',
  'Unit of Measure',
]);

/**
 * Items on FDA's Food Traceability List. Beef and chicken are regulated by
 * USDA and are not on the list; cheddar is a hard cheese and is not either.
 */
const FTL = Object.freeze({ lettuce: 'Leafy greens', tomato: 'Tomatoes' });
const USDA = new Set(['beef', 'chicken']);

export function ftlCategory(itemKey) {
  if (Object.hasOwn(FTL, itemKey)) return FTL[itemKey];
  if (USDA.has(itemKey)) return 'Not on FTL (USDA-regulated)';
  return 'Not on FTL';
}

/** mm/dd/yyyy in UTC, the date format of FDA's template. */
export function fdaDate(at) {
  if (at == null || !Number.isFinite(at)) return '';
  const d = new Date(at);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${d.getUTCFullYear()}`;
}

/** Marks a value the app built from numbers (coordinates), so it is not treated as a formula. */
export const raw = (text) => ({ raw: String(text) });

/**
 * One CSV field. Every field is quoted, quotes are doubled, and a value that
 * a spreadsheet would run as a formula gets a leading apostrophe.
 */
export function csvField(value) {
  const trusted = value !== null && typeof value === 'object' && typeof value.raw === 'string';
  let text = trusted ? value.raw : value == null ? '' : String(value);
  if (!trusted && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export const csvRow = (values) => values.map(csvField).join(',');

export const toCsv = (columns, rows) => [csvRow(columns), ...rows.map(csvRow)].join('\r\n');

const coordinates = (store) =>
  store && Number.isFinite(store.lat) && Number.isFinite(store.lon) ? raw(`${store.lat}, ${store.lon}`) : '';

/**
 * Builds the recall pack for one lot from stock and finished transfers.
 * Returns the event rows, the stores that hold the lot, both as CSV, and the
 * gaps that would slow a 24-hour answer to the regulator.
 */
export function recallPack({ itemKey, batch, stock, requests = [], stores = [], chain = '' }) {
  const item = findItem(itemKey);
  const product = item?.name ?? itemKey;
  const unit = item?.unit ?? '';
  const byId = new Map(stores.map((s) => [s.id, s]));
  const place = (id) => {
    const store = byId.get(id);
    return store ? [chain, store.name].filter(Boolean).join(' - ') : id ?? '';
  };
  const trace = traceLot({ itemKey, batch, stock, requests });
  const ftl = ftlCategory(itemKey);

  const rows = trace.moves.flatMap((move) => {
    const shared = [batch, String(move.quantity ?? ''), unit, product, ftl];
    const route = [place(move.from), coordinates(byId.get(move.from)), place(move.to), coordinates(byId.get(move.to))];
    const tail = (at) => [fdaDate(at), '', 'Store Signal transfer', move.transfer ?? ''];
    const shipping = ['Shipping', ...shared, ...route, ...tail(move.sentAt ?? move.at)];
    // A lot still on the road has been shipped but not received yet.
    return move.inTransit ? [shipping] : [shipping, ['Receiving', ...shared, ...route, ...tail(move.at)]];
  });

  const onShelf = (id) => {
    const entry = stock.find((s) => s.storeId === id)?.items?.[itemKey];
    const batches = entry?.quantity > 0 ? batchesOf(entry) : [];
    if (batches.length === 1 && batches[0] === batch) return entry.quantity;
    if (batches.includes(batch)) return 'Mixed with other batches';
    if (trace.moves.some((m) => m.inTransit && m.to === id)) return 'In transit';
    return 'Not on shelf now';
  };

  const holders = trace.stores.map((id) => {
    const store = byId.get(id);
    return [place(id), store?.area ?? '', coordinates(store), batch, product, onShelf(id), unit];
  });

  const gaps = [];
  gaps.push('Supplier (traceability lot code source) is not recorded. Add it from the delivery invoice.');
  if (!trace.moves.length) gaps.push('No transfers moved this lot between stores.');
  const unknown = trace.stores.filter((id) => !byId.has(id));
  if (unknown.length) gaps.push(`${unknown.length} store${unknown.length === 1 ? ' has' : 's have'} no location description.`);

  return {
    lot: trace.lot,
    itemKey,
    batch,
    product,
    ftl,
    onFoodTraceabilityList: Object.hasOwn(FTL, itemKey),
    stores: trace.stores,
    moves: trace.moves,
    rows,
    holders,
    gaps,
    csv: toCsv(COLUMNS, rows),
    holdersCsv: toCsv(HOLDER_COLUMNS, holders),
    disclaimer: DISCLAIMER,
  };
}
