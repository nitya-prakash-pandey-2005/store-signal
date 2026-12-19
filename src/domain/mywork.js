import { describeAmount } from './catalogue.js';
import { canActFor } from './policy.js';
import { CATEGORIES } from './problems.js';
import { STATUS, isOnLoan } from './requests.js';

/** What this person has to do now. Each entry names the ticket and the next step. */
export function myWork(view, actor) {
  const stores = new Map(view.stores.map((s) => [s.id, s]));
  // Head office can act for every store, so it only gets the decisions that are its own.
  const own = (id) => canActFor({ ...actor, isHeadOffice: false }, stores.get(id));
  const name = (id) => stores.get(id)?.area ?? id;
  const what = (r) => describeAmount(r.itemKey, r.quantity);
  const tasks = [];
  const add = (doc, step, decision) => tasks.push({ ticket: doc.issueKey, severity: doc.severity, step, ...(decision ? { decision } : {}) });
  for (const r of view.requests) {
    if (r.status === STATUS.WAITING && own(r.donorId)) add(r, `${name(r.storeId)} needs ${what(r)}. Accept or decline.`, 'accept or decline');
    if (r.status === STATUS.APPROVED && own(r.donorId)) add(r, `Send ${what(r)} to ${name(r.storeId)}.`, 'sent');
    if (r.status === STATUS.SENT && own(r.storeId)) add(r, `Confirm that ${what(r)} from ${name(r.donorId)} arrived.`, 'received');
    if (isOnLoan(r) && own(r.donorId)) add(r, `Confirm when ${what(r)} is back from ${name(r.storeId)}.`, 'returned');
    if (r.status === STATUS.ESCALATED && actor.isHeadOffice) add(r, `No store can cover ${what(r)} for ${name(r.storeId)}. Choose a store in the app.`);
  }
  for (const i of view.incidents.filter((x) => x.status !== 'RESOLVED')) {
    const problem = CATEGORIES[i.category].name;
    for (const id of (i.pending ?? []).filter(own)) add(i, `Read the ${problem} alert, act on it, then confirm for ${name(id)}.`, 'confirm alert');
    if (!i.alert && actor.isHeadOffice) add(i, `${i.storeIds.length} stores report a ${problem} problem. Check the draft alert and send it.`);
  }
  return tasks;
}
