import { findItem } from './catalogue.js';
import { MACHINES, serviceState } from './maintenance.js';
import { CATEGORIES } from './problems.js';
import { STATUS } from './requests.js';

const DAY = 24 * 60 * 60 * 1000;

const top = (values, limit = 5) => {
  const counts = new Map();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, limit).map(([name, count]) => ({ name, count }));
};
const median = (numbers) => {
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
};

/** Counts patterns in real work. It reports facts and leaves the conclusions to people. */
export function insights(view, { now, days = 30 }) {
  const since = now - days * DAY;
  const recent = (doc) => doc.createdAt >= since;
  const area = new Map(view.stores.map((s) => [s.id, s.area]));
  const reports = view.reports.filter(recent);
  const requests = view.requests.filter(recent);
  const helped = requests.map((r) => {
    const got = r.history.find((h) => h.status === STATUS.RECEIVED);
    return got ? (got.at - r.createdAt) / 60_000 : null;
  }).filter((m) => m !== null);
  return {
    days,
    problems: reports.length,
    requests: requests.length,
    chainWideIncidents: view.incidents.filter(recent).length,
    problemTypes: top(reports.map((r) => CATEGORIES[r.category]?.name)),
    problemItems: top(reports.map((r) => findItem(r.itemKey)?.name)),
    storesWithMostProblems: top(reports.map((r) => area.get(r.storeId))),
    mostRequested: top(requests.map((r) => findItem(r.itemKey)?.name)),
    storesThatHelpedMost: top(requests.filter((r) => r.history.some((h) => h.status === STATUS.SENT)).map((r) => area.get(r.donorId))),
    medianMinutesUntilHelpArrived: median(helped),
    neededHeadOffice: requests.filter((r) => r.history.some((h) => h.status === STATUS.ESCALATED)).length,
    overdueMaintenance: (view.services ?? []).filter((s) => serviceState(s, now) === 'overdue').map((s) => `${area.get(s.storeId)}: ${MACHINES[s.machine].name}`).slice(0, 10),
  };
}
