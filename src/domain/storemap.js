import { KINDS, describeAmount, findItem } from './catalogue.js';
import { CATEGORIES } from './problems.js';
import { SEVERITY } from './severity.js';

/** The drawn map covers the main part of the USA. Chicago is at its starting corner. */
const COUNTRY = { west: -125, east: -66, south: 24, north: 49.5 };
const ORIGIN = { lat: 42.48, lon: -88.95 };
const UNITS_PER_DEGREE = 1000;
const mercator = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

/** Puts a store on the map. This is the same projection that online maps use. */
export const project = ({ lat, lon }) => ({
  x: (lon - ORIGIN.lon) * UNITS_PER_DEGREE,
  y: (mercator(ORIGIN.lat) - mercator(lat)) * UNITS_PER_DEGREE,
});

/** Stores in other countries get plain ground. */
export const isCovered = ({ lat, lon }) => lat > COUNTRY.south && lat < COUNTRY.north && lon > COUNTRY.west && lon < COUNTRY.east;

const KIND_TYPES = { [KINDS.STOCK]: 'stock', [KINDS.EQUIPMENT]: 'equipment', [KINDS.STAFF]: 'staff', [KINDS.ORDERS]: 'orders' };
const CATEGORY_TYPES = { 'food-safety': 'food', 'pos-it': 'it', equipment: 'equipment', supply: 'stock', payment: 'payment', 'online-orders': 'orders', complaint: 'complaint', building: 'building' };

/** What kind of problem it is. The map has one icon for each type. */
export const workType = ({ kind, doc }) => (kind === 'request' ? KIND_TYPES[findItem(doc.itemKey).kind] : CATEGORY_TYPES[doc.category]);

/** A few words that say what is wrong. */
export function workTitle({ kind, doc }) {
  if (kind === 'request') return `Needs ${describeAmount(doc.itemKey, doc.quantity)}`;
  const thing = doc.itemKey ? `: ${findItem(doc.itemKey).name.toLowerCase()}` : '';
  return `${CATEGORIES[doc.category].name}${thing || ' problem'}${doc.batch ? `, batch ${doc.batch}` : ''}`;
}

/** All open work for each store, most serious first, as in the queue. */
export function workByStore(queue) {
  const work = new Map();
  for (const item of queue) {
    for (const id of item.doc.storeIds ?? [item.doc.storeId]) work.set(id, [...(work.get(id) ?? []), item]);
  }
  return work;
}

/** Joins pins that would cover each other. The most serious one leads its group. */
export function groupPins(pins, distance) {
  const groups = [];
  const serious = [...pins].sort((a, b) => SEVERITY[a.severity].rank - SEVERITY[b.severity].rank);
  for (const pin of serious) {
    const near = groups.find((g) => Math.hypot(g.x - pin.x, g.y - pin.y) < distance);
    if (near) near.ids.push(pin.id);
    else groups.push({ x: pin.x, y: pin.y, severity: pin.severity, ids: [pin.id] });
  }
  return groups;
}
