import { CATEGORIES } from './problems.js';

export const WINDOW_MS = 2 * 60 * 60 * 1000;

/**
 * Reports with the same signature describe the same problem. A shared batch is
 * the strongest evidence, so it is part of the signature whenever it is known.
 */
export function signature(report) {
  return [report.category, report.itemKey ?? 'any', report.batch ?? 'unknown'].join('|');
}

/** Open reports that belong with a new one: same signature, recent, not yet grouped. */
export function relatedReports(report, reports, windowMs = WINDOW_MS) {
  return reports.filter(
    (other) =>
      other.status === 'OPEN' &&
      !other.incidentId &&
      signature(other) === signature(report) &&
      Math.abs(report.createdAt - other.createdAt) <= windowMs,
  );
}

/** True when enough different stores report the same problem. */
export function isChainWide(reports) {
  if (!reports.length) return false;
  const stores = new Set(reports.map((r) => r.storeId));
  return stores.size >= CATEGORIES[reports[0].category].threshold;
}

export function createIncident({ id, reports, at }) {
  const [{ category, itemKey = null, batch = null }] = reports;
  return {
    id,
    category,
    itemKey,
    batch,
    priority: CATEGORIES[category].priority,
    status: 'OPEN',
    reportIds: reports.map((r) => r.id),
    storeIds: [...new Set(reports.map((r) => r.storeId))],
    alert: null,
    createdAt: at,
    updatedAt: at,
  };
}

/** Adds a late report to an incident that is still open. */
export function addReport(incident, report, at) {
  return {
    ...incident,
    reportIds: [...new Set([...incident.reportIds, report.id])],
    storeIds: [...new Set([...incident.storeIds, report.storeId])],
    updatedAt: at,
  };
}

export const belongsTo = (incident, report) =>
  incident.status !== 'RESOLVED' && signature(incident) === signature(report);
