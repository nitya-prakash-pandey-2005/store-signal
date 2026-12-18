export const CATEGORIES = Object.freeze({
  'food-safety': { name: 'Food safety', priority: 'Urgent', threshold: 2 },
  'pos-it': { name: 'POS and IT', priority: 'Urgent', threshold: 3 },
  equipment: { name: 'Equipment', priority: 'Urgent', threshold: 3 },
  supply: { name: 'Supply', priority: 'Same day', threshold: 3 },
  payment: { name: 'Payment', priority: 'Same day', threshold: 3 },
  'online-orders': { name: 'Online orders', priority: 'Same day', threshold: 3 },
  complaint: { name: 'Customer complaint', priority: 'Same day', threshold: 3 },
  building: { name: 'Building and licences', priority: 'Planned', threshold: 3 },
});

export const isCategory = (key) => Object.hasOwn(CATEGORIES, key);
