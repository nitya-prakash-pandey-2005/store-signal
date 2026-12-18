const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Most serious first. `target` is how soon someone should solve it. */
export const SEVERITY = Object.freeze({
  critical: { rank: 0, name: 'Critical', meaning: 'Unsafe, or the store cannot serve', target: HOUR, targetText: '1 hour', replyMinutes: 5 },
  high: { rank: 1, name: 'High', meaning: 'Sales are being lost', target: 4 * HOUR, targetText: '4 hours', replyMinutes: 10 },
  medium: { rank: 2, name: 'Medium', meaning: 'Will become a problem today', target: 12 * HOUR, targetText: '12 hours', replyMinutes: 15 },
  low: { rank: 3, name: 'Low', meaning: 'Can be planned', target: 72 * HOUR, targetText: '3 days', replyMinutes: 15 },
});

export const LEVELS = Object.freeze(Object.keys(SEVERITY));

/** One level more serious. Critical stays critical. */
export const raise = (level) => LEVELS[Math.max(0, SEVERITY[level].rank - 1)];

export const dueAt = (level, createdAt) => createdAt + SEVERITY[level].target;

/** Rates a shortage by what the store has left, not by how loudly it asks. */
export function shortageSeverity(entry, blocking = false) {
  if (blocking) return 'critical';
  const left = entry?.quantity ?? 0;
  if (left <= 0) return 'high';
  return left < (entry.minimum ?? 0) ? 'medium' : 'low';
}

/** An escalated request is more serious, because no store could help. */
export const currentSeverity = (doc) =>
  doc.status === 'ESCALATED' ? raise(doc.severity ?? 'medium') : (doc.severity ?? 'medium');
