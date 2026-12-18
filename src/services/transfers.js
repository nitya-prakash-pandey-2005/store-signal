import { findItem } from '../domain/catalogue.js';
import { invalid } from '../domain/errors.js';
import { rankDonors } from '../domain/matching.js';
import { requireStoreAccess } from '../domain/policy.js';
import { STATUS, askNextStore } from '../domain/requests.js';

export function createTransfers(ctx) {
  const { repository, jira, now } = ctx;

  const candidatesFor = async (request) =>
    rankDonors({
      request,
      stores: await repository.list('store'),
      stockByStore: await ctx.stockByStore(),
      holds: await ctx.holds(),
    });

  /** Finds the next store to ask and tells the ticket about it. */
  async function route(request) {
    const { candidates } = await candidatesFor(request);
    const next = await repository.update('request', request.id, (r) => askNextStore(r, candidates, now()));
    const item = findItem(next.itemKey);
    await jira.comment(
      next.issueKey,
      next.status === STATUS.WAITING
        ? `Asked ${(await ctx.store(next.donorId)).name} (${next.distanceKm} km away) for ${next.quantity} ${item.unit} of ${item.name}. They have 15 minutes to reply.`
        : 'No single store can cover this request. Head office needs to decide.',
    );
    return next;
  }

  async function report({ storeId, itemKey, quantity, neededBy, note, issueKey }, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    const item = findItem(itemKey);
    if (!item) throw invalid('That item is not in the catalogue.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw invalid('Quantity must be more than zero.');

    const id = ctx.newId();
    const key =
      issueKey ??
      (await jira.createIssue({
        summary: `${store.name} needs ${quantity} ${item.unit} of ${item.name}`,
        details: { Store: store.name, Item: item.name, Quantity: `${quantity} ${item.unit}`, 'Needed by': neededBy, Note: note },
        labels: ['store-signal', `op-${item.kind}`, `store-${store.id}`],
      }));
    const request = {
      id, issueKey: key, kind: item.kind, storeId, itemKey, quantity,
      neededBy: neededBy ?? null, note: note ?? null,
      status: STATUS.OPEN, donorId: null, declinedBy: [],
      createdBy: actor.accountId ?? 'system', createdAt: now(), updatedAt: now(),
      history: [{ status: STATUS.OPEN, at: now(), by: actor.accountId ?? 'system' }],
    };
    await repository.create('request', id, request);
    return route(request);
  }

  return { report, route, candidatesFor };
}
