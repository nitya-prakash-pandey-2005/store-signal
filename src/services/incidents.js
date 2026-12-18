import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { requireStoreAccess } from '../domain/policy.js';
import { CATEGORIES, isCategory } from '../domain/problems.js';

export function createIncidents(ctx, transfers) {
  const { repository, jira, now } = ctx;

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
    return report;
  }

  return { reportProblem };
}
