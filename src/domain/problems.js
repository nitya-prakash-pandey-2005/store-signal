export const CATEGORIES = Object.freeze({
  'food-safety': { name: 'Food safety', severity: 'critical', threshold: 2 },
  'pos-it': { name: 'POS and IT', severity: 'critical', threshold: 3 },
  equipment: { name: 'Equipment', severity: 'high', threshold: 3 },
  supply: { name: 'Supply', severity: 'medium', threshold: 3 },
  payment: { name: 'Payment', severity: 'critical', threshold: 3 },
  'online-orders': { name: 'Online orders', severity: 'high', threshold: 3 },
  complaint: { name: 'Customer complaint', severity: 'medium', threshold: 3 },
  building: { name: 'Building and licences', severity: 'low', threshold: 3 },
});

export const isCategory = (key) => Object.hasOwn(CATEGORIES, key);
