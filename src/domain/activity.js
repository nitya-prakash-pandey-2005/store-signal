import { describeAmount } from './catalogue.js';

const STEPS = {
  OPEN: (r, name) => `${name(r.storeId)} asked for ${describeAmount(r.itemKey, r.quantity)}`,
  APPROVED: (r, name) => `${name(r.donorId)} agreed to help ${name(r.storeId)}`,
  SENT: (r, name) => `${name(r.donorId)} sent ${describeAmount(r.itemKey, r.quantity)} to ${name(r.storeId)}`,
  RECEIVED: (r, name) => `${name(r.storeId)} received ${describeAmount(r.itemKey, r.quantity)}`,
  RETURNED: (r, name) => `${name(r.storeId)} returned ${describeAmount(r.itemKey, r.quantity)} to ${name(r.donorId)}`,
  ESCALATED: (r, name) => `${name(r.storeId)} needs head office to decide`,
};

/** The latest events across all stores, newest first. */
export function recentActivity({ stores, requests, incidents, reports }, limit = 8) {
  const areas = new Map(stores.map((s) => [s.id, s.area]));
  const name = (id) => areas.get(id) ?? 'A store';
  const events = requests.flatMap((r) =>
    r.history
      .filter((h) => STEPS[h.status])
      .map((h, i) => ({ id: `${r.id}-${i}`, at: h.at, issueKey: r.issueKey, text: STEPS[h.status](r, name) })),
  );
  for (const r of reports) {
    events.push({ id: r.id, at: r.createdAt, issueKey: r.issueKey, text: `${name(r.storeId)} reported a problem` });
  }
  for (const i of incidents) {
    events.push({ id: i.id, at: i.createdAt, issueKey: i.issueKey, text: `${i.storeIds.length} stores reported the same problem` });
    if (i.alert) events.push({ id: `${i.id}-alert`, at: i.alert.sentAt, issueKey: i.issueKey, text: `Head office sent an alert to ${i.alert.storeIds.length} stores` });
    if (i.resolvedAt) events.push({ id: `${i.id}-done`, at: i.resolvedAt, issueKey: i.issueKey, text: 'Head office resolved an incident' });
  }
  return events.sort((a, b) => b.at - a.at).slice(0, limit);
}
