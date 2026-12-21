/** Everything stores can share. One matching engine serves all four kinds. */
export const KINDS = Object.freeze({
  STOCK: 'stock',
  EQUIPMENT: 'equipment',
  STAFF: 'staff',
  ORDERS: 'orders',
});

const item = (key, name, kind, unit, unitCost, aliases = []) =>
  Object.freeze({ key, name, kind, unit, unitCost, aliases });

/** Unit costs are sample values in US dollars, used only to estimate transfer cost. */
export const CATALOGUE = Object.freeze([
  item('beef', 'Beef', KINDS.STOCK, 'lb', 6, ['patties', 'burger meat']),
  item('chicken', 'Chicken', KINDS.STOCK, 'lb', 4, ['wings']),
  item('cheese', 'Cheese', KINDS.STOCK, 'lb', 5, ['cheddar']),
  item('buns', 'Burger buns', KINDS.STOCK, 'pack', 3, ['buns', 'bread']),
  item('fries', 'Fries', KINDS.STOCK, 'lb', 2, ['french fries']),
  item('lettuce', 'Lettuce', KINDS.STOCK, 'lb', 2),
  item('tomato', 'Tomatoes', KINDS.STOCK, 'lb', 2, ['tomatoes']),
  item('onion', 'Onions', KINDS.STOCK, 'lb', 1, ['onions']),
  item('cooking-oil', 'Cooking oil', KINDS.STOCK, 'gallon', 12, ['oil', 'fryer oil']),
  item('milk', 'Milk', KINDS.STOCK, 'gallon', 4),
  item('fryer', 'Fryer', KINDS.EQUIPMENT, 'unit', 0, ['fryer']),
  item('grill', 'Countertop grill', KINDS.EQUIPMENT, 'unit', 0, ['griddle']),
  item('receipt-printer', 'Receipt printer', KINDS.EQUIPMENT, 'unit', 0, ['printer']),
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

const PLURALS = { unit: 'units', gallon: 'gallons', person: 'people' };

export const withUnit = (quantity, unit) =>
  `${quantity} ${quantity === 1 ? unit : (PLURALS[unit] ?? unit)}`;

/** Reads naturally for every kind: "5 lb of beef", "2 cooks", "1 fryer". */
export function describeAmount(itemKey, quantity) {
  const { name, kind, unit } = findItem(itemKey);
  const lower = name.toLowerCase();
  if (kind === KINDS.ORDERS) return `capacity for ${withUnit(quantity, unit)}`;
  if (kind === KINDS.STOCK) return `${withUnit(quantity, unit)} of ${lower}`;
  return `${quantity} ${lower}${quantity === 1 ? '' : 's'}`;
}
