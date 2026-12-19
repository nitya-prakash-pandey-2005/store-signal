import React from 'react';

/** One icon and one name for each type of problem. */
export const TYPES = {
  food: { name: 'Food safety', path: 'M4 10a8 6 0 0 1 16 0zM3.5 13.5h17M5 17h14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z' },
  payment: { name: 'Payment', path: 'M3 6h18v12H3zM3 10h18M6 14.5h4' },
  it: { name: 'POS and IT', path: 'M3 5h18v11H3zM8 20h8M12 16v4' },
  orders: { name: 'Orders', path: 'M6 8h12l1 12H5zM9 8V7a3 3 0 0 1 6 0v1' },
  equipment: { name: 'Equipment', path: 'M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9M7 17l-2 2' },
  stock: { name: 'Stock', path: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8' },
  staff: { name: 'Staff', path: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c0-4 3-6 7-6s7 2 7 6' },
  complaint: { name: 'Customer service', path: 'M4 5h16v11H9l-5 4z' },
  building: { name: 'Building and licences', path: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5' },
};

export const TypeIcon = ({ type, size = 17 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TYPES[type].path} /></svg>
);
