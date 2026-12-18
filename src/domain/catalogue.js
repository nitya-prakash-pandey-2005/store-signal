/** Everything stores can share. One matching engine serves all four kinds. */
export const KINDS = Object.freeze({
  STOCK: 'stock',
  EQUIPMENT: 'equipment',
  STAFF: 'staff',
  ORDERS: 'orders',
});

const item = (key, name, kind, unit, unitCost, aliases = []) =>
  Object.freeze({ key, name, kind, unit, unitCost, aliases });

/** Unit costs are sample values in INR, used only to estimate transfer cost. */
export const CATALOGUE = Object.freeze([
  item('paneer', 'Paneer', KINDS.STOCK, 'kg', 360),
  item('chicken', 'Chicken', KINDS.STOCK, 'kg', 240),
  item('rice', 'Rice', KINDS.STOCK, 'kg', 70, ['basmati']),
  item('flour', 'Flour', KINDS.STOCK, 'kg', 45, ['atta', 'maida']),
  item('cooking-oil', 'Cooking oil', KINDS.STOCK, 'litre', 150, ['oil']),
  item('milk', 'Milk', KINDS.STOCK, 'litre', 60, ['doodh']),
  item('tomato', 'Tomato', KINDS.STOCK, 'kg', 40, ['tomatoes', 'tamatar']),
  item('onion', 'Onion', KINDS.STOCK, 'kg', 35, ['onions', 'pyaz']),
  item('mixer', 'Mixer grinder', KINDS.EQUIPMENT, 'unit', 0, ['mixer', 'grinder']),
  item('billing-printer', 'Billing printer', KINDS.EQUIPMENT, 'unit', 0, ['printer']),
  item('induction', 'Induction cooktop', KINDS.EQUIPMENT, 'unit', 0, ['cooktop']),
  item('cook', 'Cook', KINDS.STAFF, 'person', 0, ['cooks', 'chef', 'chefs']),
  item('cashier', 'Cashier', KINDS.STAFF, 'person', 0, ['cashiers']),
  item('helper', 'Kitchen helper', KINDS.STAFF, 'person', 0, ['helper', 'helpers']),
  item('order-capacity', 'Order capacity', KINDS.ORDERS, 'orders per hour', 0, ['orders']),
]);

/** Stock is used up. Everything else is borrowed and goes back. */
export const isLoan = (kind) => Boolean(kind) && kind !== KINDS.STOCK;

const byKey = new Map(CATALOGUE.map((entry) => [entry.key, entry]));

export const findItem = (key) => byKey.get(key);

const normalise = (text) =>
  String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Finds the catalogue item named in free text. The longest matching name wins. */
export function matchItem(text) {
  const haystack = ` ${normalise(text)} `;
  let best;
  for (const entry of CATALOGUE) {
    for (const name of [entry.name, entry.key, ...entry.aliases]) {
      const needle = normalise(name);
      if (haystack.includes(` ${needle} `) && needle.length > (best?.length ?? 0)) {
        best = { entry, length: needle.length };
      }
    }
  }
  return best?.entry;
}

const PLURALS = { unit: 'units', litre: 'litres', person: 'people' };

export const withUnit = (quantity, unit) =>
  `${quantity} ${quantity === 1 ? unit : (PLURALS[unit] ?? unit)}`;

/** Reads naturally for every kind: "5 kg of paneer", "2 cooks", "1 mixer grinder". */
export function describeAmount(itemKey, quantity) {
  const { name, kind, unit } = findItem(itemKey);
  const lower = name.toLowerCase();
  if (kind === KINDS.ORDERS) return `capacity for ${withUnit(quantity, unit)}`;
  if (kind === KINDS.STOCK) return `${withUnit(quantity, unit)} of ${lower}`;
  return `${quantity} ${lower}${quantity === 1 ? '' : 's'}`;
}
