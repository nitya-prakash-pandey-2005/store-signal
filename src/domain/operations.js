import { storesPending } from './alerts.js';
import { STATUS, isOnLoan } from './requests.js';

/**
 * What the app does for a store chain. `matches` finds the open work that
 * belongs to an operation, so one item can appear under more than one.
 */
export const OPERATIONS = Object.freeze([
  { key: 'stock', name: 'Stock sharing', about: 'Get ingredients from a nearby store', matches: ofKind('stock') },
  { key: 'equipment', name: 'Equipment sharing', about: 'Borrow a mixer, printer or cooktop', matches: ofKind('equipment') },
  { key: 'staff', name: 'Staff sharing', about: 'Borrow a cook, cashier or helper', matches: ofKind('staff') },
  { key: 'orders', name: 'Moving orders', about: 'Send orders to a store with free capacity', matches: ofKind('orders') },
  {
    key: 'approvals',
    name: 'Approvals',
    about: 'Requests waiting for a yes or no',
    matches: ({ kind, doc }) => kind === 'request' && [STATUS.WAITING, STATUS.ESCALATED].includes(doc.status),
  },
  {
    key: 'transfers',
    name: 'Transfers',
    about: 'Items approved, on the way or on loan',
    matches: ({ kind, doc }) =>
      kind === 'request' && ([STATUS.APPROVED, STATUS.SENT].includes(doc.status) || isOnLoan(doc)),
  },
  { key: 'problems', name: 'Store problems', about: 'Reports, joined when several stores match', matches: ({ kind }) => kind !== 'request' },
  {
    key: 'alerts',
    name: 'Chain alerts',
    about: 'Warnings that stores still have to confirm',
    matches: ({ kind, doc }) => kind === 'incident' && storesPending(doc).length > 0,
  },
]);

function ofKind(wanted) {
  return ({ kind, doc }) => kind === 'request' && doc.kind === wanted;
}

export const findOperation = (key) => OPERATIONS.find((o) => o.key === key);
