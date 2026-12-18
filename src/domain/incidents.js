import { CATEGORIES } from './problems.js';

export const WINDOW_MS = 2 * 60 * 60 * 1000;

/**
 * Reports with the same signature describe the same problem. A shared batch is
 * the strongest evidence, so it is part of the signature whenever it is known.
 */
export function signature(report) {
  return [report.category, report.itemKey ?? 'any', report.batch ?? 'unknown'].join('|');
}
