import { conflict, invalid } from '../domain/errors.js';
import { MACHINES, bookService, finishService, isMachine, serviceId } from '../domain/maintenance.js';
import { sampleServices } from '../data/sample.js';
import { requireHeadOffice, requireStoreAccess } from '../domain/policy.js';

export function createMaintenance(ctx) {
  const { repository, jira, now } = ctx;

  async function open(storeId, machine, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    if (!isMachine(machine)) throw invalid('Choose a fryer, a grill or a receipt printer.');
    return store;
  }

  /** Books a visit and makes a ticket for it. A second booking moves the visit. */
  async function book({ storeId, machine, startsAt, technician }, actor) {
    const store = await open(storeId, machine, actor);
    const id = serviceId(storeId, machine);
    const others = await repository.list('service');
    const change = (s) => bookService(s ?? { id, storeId, machine, lastAt: null, history: [] }, { startsAt, technician, others, at: now(), by: actor.accountId });
    const current = await repository.get('service', id);
    change(current); // A wrong time must fail before a ticket exists.
    const day = new Date(startsAt).toISOString().slice(0, 10);
    const issueKey = current?.booking ? current.issueKey : await jira.createIssue({
      summary: `${store.name}: ${MACHINES[machine].name.toLowerCase()} service`,
      details: { Store: store.name, Machine: MACHINES[machine].name, Technician: technician, Check: MACHINES[machine].check },
      labels: ['store-signal', 'op-maintenance', `store-${store.id}`],
      severity: 'low',
    });
    const next = await repository.update('service', id, (s) => ({ ...change(s), issueKey }));
    await jira.setDueDate(issueKey, day);
    await jira.comment(issueKey, `Service ${current?.booking ? 'moved to' : 'booked for'} ${new Date(startsAt).toUTCString()} with ${next.booking.technician}.`);
    return next;
  }

  async function finish({ storeId, machine }, actor) {
    await open(storeId, machine, actor);
    const next = await repository.update('service', serviceId(storeId, machine), (s) => finishService(s ?? {}, { at: now(), by: actor.accountId }));
    await jira.comment(next.issueKey, `Service done. Next service in ${MACHINES[machine].days} days.`);
    await jira.close(next.issueKey);
    return next;
  }

  /** Adds invented service dates for the demo. Real records are never replaced. */
  async function loadSample(actor) {
    requireHeadOffice(actor);
    if ((await repository.list('service')).length) throw conflict('There are service records already.');
    const stores = new Set((await repository.list('store')).map((s) => s.id));
    const rows = sampleServices(now()).filter((s) => stores.has(s.storeId));
    await repository.createMany('service', rows.map((s) => [s.id, s]));
    return { added: rows.length };
  }

  return { book, finish, loadSample };
}
