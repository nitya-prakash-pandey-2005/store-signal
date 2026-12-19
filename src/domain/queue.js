import { isFinished, isOnLoan } from './requests.js';
import { LEVELS, SEVERITY, currentSeverity, dueAt } from './severity.js';

/** All open work in one list: most serious first, then whatever is due soonest. */
export function buildQueue({ requests, incidents, reports }, now) {
  const entry = (kind, doc) => {
    const severity = currentSeverity(doc);
    // A loan is already helping the store, so it has no deadline.
    const due = kind === 'request' && isOnLoan(doc) ? null : dueAt(severity, doc.createdAt);
    return { kind, doc, severity, due, overdue: due !== null && due <= now };
  };
  return [
    ...incidents.filter((i) => i.status !== 'RESOLVED').map((i) => entry('incident', i)),
    ...reports.filter((r) => r.status === 'OPEN' && !r.incidentId).map((r) => entry('report', r)),
    ...requests.filter((r) => !isFinished(r)).map((r) => entry('request', r)),
  ].sort(
    (a, b) =>
      SEVERITY[a.severity].rank - SEVERITY[b.severity].rank ||
      (a.due ?? Infinity) - (b.due ?? Infinity) ||
      a.doc.id.localeCompare(b.doc.id),
  );
}

/** Open and overdue work for each level. */
export const countByLevel = (queue) =>
  Object.fromEntries(
    LEVELS.map((level) => {
      const items = queue.filter((q) => q.severity === level);
      return [level, { open: items.length, overdue: items.filter((q) => q.overdue).length }];
    }),
  );

/** The worst open issue at each store. */
export function levelsByStore(queue) {
  const levels = new Map();
  for (const { doc, severity } of queue) {
    for (const id of doc.storeIds ?? [doc.storeId]) if (!levels.has(id)) levels.set(id, severity);
  }
  return levels;
}
