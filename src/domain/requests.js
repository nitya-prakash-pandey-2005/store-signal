import { isLoan } from './catalogue.js';
import { conflict } from './errors.js';
import { SEVERITY } from './severity.js';

export const STATUS = Object.freeze({
  OPEN: 'OPEN',
  WAITING: 'WAITING_FOR_STORE',
  APPROVED: 'APPROVED',
  SENT: 'SENT',
  RECEIVED: 'RECEIVED',
  RETURNED: 'RETURNED',
  ESCALATED: 'ESCALATED',
  CANCELLED: 'CANCELLED',
});

const ALLOWED = {
  OPEN: ['WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  WAITING_FOR_STORE: ['WAITING_FOR_STORE', 'APPROVED', 'ESCALATED', 'CANCELLED'],
  ESCALATED: ['WAITING_FOR_STORE', 'CANCELLED'],
  APPROVED: ['SENT', 'WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  SENT: ['RECEIVED'],
  RECEIVED: ['RETURNED'],
  RETURNED: [],
  CANCELLED: [],
};

/** A loan stays active after receipt, until the giving store has it back. */
export const isOnLoan = (request) => request.status === STATUS.RECEIVED && isLoan(request.kind);

export const isFinished = (request) =>
  [STATUS.RETURNED, STATUS.CANCELLED].includes(request.status) ||
  (request.status === STATUS.RECEIVED && !isLoan(request.kind));

/** Moves a request to a new status and records who did it. */
export function moveTo(request, status, { at, by = 'system', note } = {}) {
  const allowed = !isFinished(request) && ALLOWED[request.status]?.includes(status);
  if (!allowed) {
    throw conflict(`This request is ${label(request.status)} and cannot be ${label(status)}.`);
  }
  return {
    ...request,
    status,
    updatedAt: at,
    history: [...request.history, { status, at, by, ...(note ? { note } : {}) }],
  };
}

/** The status in words. Received equipment and staff are shown as on loan. */
export const describeStatus = (request) =>
  isOnLoan(request) ? 'on loan' : label(request.status);

export const label = (status) => status.toLowerCase().replaceAll('_', ' ');

/** Asks the best candidate, or escalates when nobody can cover the request. */
export function askNextStore(request, candidates, at) {
  const donor = candidates.find((c) => c.coversAll);
  if (!donor) {
    return {
      ...moveTo(request, STATUS.ESCALATED, { at, note: 'No single store can cover this request.' }),
      donorId: null,
      askedAt: null,
    };
  }
  const next = moveTo(request, STATUS.WAITING, { at, note: `Asked ${donor.name}.` });
  return { ...next, donorId: donor.storeId, distanceKm: donor.distanceKm, askedAt: at };
}

/** Marks the asked store as declined so it is not asked again. */
export function decline(request, { at, by, reason = 'Declined' }) {
  if (request.status !== STATUS.WAITING) throw conflict('This request is not waiting for a store.');
  return {
    ...request,
    declinedBy: [...request.declinedBy, request.donorId],
    updatedAt: at,
    history: [...request.history, { status: 'DECLINED', at, by, note: reason }],
  };
}

/** Stores get less time to answer when the request is more serious. */
export const replyMinutes = (request) => SEVERITY[request.severity ?? 'medium'].replyMinutes;

/** True when the asked store has not answered in time. */
export const isOverdue = (request, now) =>
  request.status === STATUS.WAITING && now - request.askedAt >= replyMinutes(request) * 60 * 1000;
