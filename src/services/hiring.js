import { KINDS, findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { STAGE, STAGE_NAMES, decide, finishTask, markReady, planInterview, tasksLeft } from '../domain/hiring.js';
import { recordCount } from '../domain/inventory.js';
import { requireStoreAccess } from '../domain/policy.js';

export function createHiring(ctx) {
  const { repository, jira, now } = ctx;

  /** Candidate details stay with the store's manager and head office. */
  async function loadFor(id, actor) {
    const hire = await ctx.load('hire', id);
    const store = await ctx.store(hire.storeId);
    requireStoreAccess(actor, store);
    return { hire, store };
  }

  async function start({ storeId, roleKey, name }, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    const role = findItem(roleKey);
    if (role?.kind !== KINDS.STAFF) throw invalid('Choose a role: cook, cashier or kitchen helper.');
    const candidate = String(name ?? '').trim();
    if (!candidate || candidate.length > 80) throw invalid('Enter the name of the candidate.');
    const issueKey = await jira.createIssue({
      summary: `${store.name}: hire a ${role.name.toLowerCase()}`,
      details: { Store: store.name, Role: role.name, Candidate: candidate },
      labels: ['store-signal', 'op-hiring', `store-${store.id}`],
      severity: 'low',
    });
    const at = now();
    const hire = {
      id: ctx.newId(), issueKey, storeId, roleKey, name: candidate, stage: STAGE.APPLIED,
      interview: null, tasks: {}, createdAt: at, updatedAt: at,
      history: [{ stage: STAGE.APPLIED, at, by: actor.accountId }],
    };
    await repository.create('hire', hire.id, hire);
    return hire;
  }

  async function interview(id, { startsAt, interviewer }, actor) {
    await loadFor(id, actor);
    if (!interviewer?.accountId) throw invalid('Choose who will do the interview.');
    const others = await repository.list('hire');
    const next = await repository.update('hire', id, (h) =>
      planInterview(h, { startsAt, interviewer, others, at: now(), by: actor.accountId }),
    );
    await jira.setDueDate(next.issueKey, new Date(startsAt).toISOString().slice(0, 10));
    await jira.comment(next.issueKey, `Interview planned for ${new Date(startsAt).toUTCString()}.`, [interviewer.accountId]);
    return next;
  }

  async function decideOn(id, hired, actor) {
    await loadFor(id, actor);
    const next = await repository.update('hire', id, (h) => decide(h, hired, { at: now(), by: actor.accountId }));
    if (hired) {
      await jira.note(next.issueKey, [{ title: 'Onboarding tasks', lines: tasksLeft(next).map((t) => `${t.name} (${t.who})`) }]);
    } else {
      await jira.close(next.issueKey);
    }
    return next;
  }

  async function completeTask(id, key, actor) {
    await loadFor(id, actor);
    return repository.update('hire', id, (h) => finishTask(h, key, { at: now(), by: actor.accountId }));
  }

  /** A ready person counts as staff at once, so staff sharing can use the new number. */
  async function complete(id, actor) {
    const { store } = await loadFor(id, actor);
    const next = await repository.update('hire', id, (h) => markReady(h, { at: now(), by: actor.accountId }));
    await repository.update('stock', store.id, (s) =>
      recordCount(s, next.roleKey, { quantity: (s.items[next.roleKey]?.quantity ?? 0) + 1 }),
    );
    await jira.comment(next.issueKey, `${STAGE_NAMES.READY}. The store team now has one more person.`);
    await jira.close(next.issueKey);
    return next;
  }

  return { start, interview, decide: decideOn, completeTask, complete };
}
