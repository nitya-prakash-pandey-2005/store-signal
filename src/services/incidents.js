import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { addReport, belongsTo, createIncident, isChainWide, relatedReports } from '../domain/incidents.js';
import { requireStoreAccess } from '../domain/policy.js';
import { CATEGORIES, isCategory } from '../domain/problems.js';

export function createIncidents(ctx, transfers) {
  const { repository, jira, now } = ctx;

  /** Adds a report to an open incident, or starts one when enough stores agree. */
  async function group(report) {
    const open = (await repository.list('incident')).find((i) => belongsTo(i, report));
    if (open) {
      const incident = await repository.update('incident', open.id, (i) => addReport(i, report, now()));
      await repository.update('report', report.id, (r) => ({ ...r, incidentId: open.id }));
      await jira.link(incident.issueKey, report.issueKey);
      return incident;
    }
    const related = relatedReports(report, await repository.list('report'));
    if (!isChainWide(related)) return null;

    const draft = createIncident({ id: ctx.newId(), reports: related, at: now() });
    const item = findItem(draft.itemKey);
    const type = CATEGORIES[draft.category];
    const issueKey = await jira.createIssue({
      summary: `Chain-wide: ${type.name} at ${draft.storeIds.length} stores${item ? ` (${item.name})` : ''}`,
      details: { Type: type.name, Priority: type.priority, Item: item?.name, Batch: draft.batch, Stores: draft.storeIds.join(', ') },
      labels: ['store-signal', 'chain-wide', `problem-${draft.category}`],
    });
    const incident = { ...draft, issueKey };
    await repository.create('incident', incident.id, incident);
    for (const r of related) {
      await repository.update('report', r.id, (x) => ({ ...x, incidentId: incident.id }));
      await jira.link(issueKey, r.issueKey);
    }
    return incident;
  }

  async function reportProblem({ storeId, category, itemKey, batch, note, issueKey }, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    if (!isCategory(category)) throw invalid('Choose a valid problem type.');
    const item = itemKey ? findItem(itemKey) : undefined;
    if (itemKey && !item) throw invalid('That item is not in the catalogue.');
    if (category === 'food-safety' && !item) throw invalid('Say which item has the food safety problem.');

    const type = CATEGORIES[category];
    const key =
      issueKey ??
      (await jira.createIssue({
        summary: `${store.name}: ${type.name}${item ? ` problem with ${item.name}` : ' problem'}`,
        details: { Store: store.name, Type: type.name, Priority: type.priority, Item: item?.name, Batch: batch, Note: note },
        labels: ['store-signal', `problem-${category}`, `store-${store.id}`],
      }));
    const report = {
      id: ctx.newId(), issueKey: key, storeId, category,
      itemKey: itemKey ?? null,
      batch: batch?.trim().toUpperCase() || null,
      note: note ?? null, status: 'OPEN', incidentId: null,
      createdBy: actor.accountId ?? 'system', createdAt: now(), updatedAt: now(),
    };
    await repository.create('report', report.id, report);
    if (category === 'food-safety') await transfers.rerouteHeld();
    const incident = await group(report);
    return { ...report, incidentId: incident?.id ?? null };
  }

  return { reportProblem, group };
}
