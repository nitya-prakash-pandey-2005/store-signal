import { conflict } from './errors.js';

export const STATUS = Object.freeze({
  OPEN: 'OPEN',
  WAITING: 'WAITING_FOR_STORE',
  APPROVED: 'APPROVED',
  SENT: 'SENT',
  RECEIVED: 'RECEIVED',
  ESCALATED: 'ESCALATED',
  CANCELLED: 'CANCELLED',
});

const ALLOWED = {
  OPEN: ['WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  WAITING_FOR_STORE: ['WAITING_FOR_STORE', 'APPROVED', 'ESCALATED', 'CANCELLED'],
  ESCALATED: ['WAITING_FOR_STORE', 'CANCELLED'],
  APPROVED: ['SENT', 'WAITING_FOR_STORE', 'ESCALATED', 'CANCELLED'],
  SENT: ['RECEIVED'],
  RECEIVED: [],
  CANCELLED: [],
};

export const isFinished = (request) => ALLOWED[request.status].length === 0;

/** Moves a request to a new status and records who did it. */
export function moveTo(request, status, { at, by = 'system', note } = {}) {
  if (!ALLOWED[request.status]?.includes(status)) {
    throw conflict(`This request is ${label(request.status)} and cannot be ${label(status)}.`);
  }
  return {
    ...request,
    status,
    updatedAt: at,
    history: [...request.history, { status, at, by, ...(note ? { note } : {}) }],
  };
}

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

export const REPLY_LIMIT_MS = 15 * 60 * 1000;

/** True when the asked store has not answered in time. */
export const isOverdue = (request, now, limit = REPLY_LIMIT_MS) =>
  request.status === STATUS.WAITING && now - request.askedAt >= limit;
