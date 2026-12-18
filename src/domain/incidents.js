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
