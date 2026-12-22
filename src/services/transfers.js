import { searchFacts } from '../domain/search.js';
import { inMiles } from '../domain/geo.js';
import { KINDS, describeAmount, findItem } from '../domain/catalogue.js';
import { conflict, invalid } from '../domain/errors.js';
import { batchesOf, dispatch, giveBack, receive, release, reserve } from '../domain/inventory.js';
import { planSplit, rankDonors } from '../domain/matching.js';
import { requireHeadOffice, requireStoreAccess } from '../domain/policy.js';
import { STATUS, askNextStore, decline, isOnLoan, isOverdue, moveTo, replyMinutes } from '../domain/requests.js';
import { checkMost, checkText } from '../domain/limits.js';
import { isHeld } from '../domain/safety.js';
import { SEVERITY, shortageSeverity } from '../domain/severity.js';
import { managersOf } from './network.js';

export function createTransfers(ctx) {
  const { repository, jira, now } = ctx;

  const candidatesFor = async (request) =>
    rankDonors({
      request,
      stores: await repository.list('store'),
      stockByStore: await ctx.stockByStore(),
      holds: await ctx.holds(),
    });

  /**
   * Finds the next store to ask and tells the ticket about it. After a decline, `stillWaiting` skips
   * the move if the request was accepted or reassigned while the candidates were being ranked.
   */
  async function route(request, { stillWaiting = false } = {}) {
    const { candidates } = await candidatesFor(request);
    let moved = true;
    const next = await repository.update('request', request.id, (r) => {
      if (stillWaiting && (r.status !== STATUS.WAITING || r.donorId !== request.donorId)) {
        moved = false;
        return r;
      }
      return askNextStore(r, candidates, now());
    });
    if (!moved) return next;
    const donor = next.donorId ? await ctx.store(next.donorId) : null;
    await jira.comment(
      next.issueKey,
      donor
        ? `Asked ${donor.name} (${inMiles(next.distanceKm)} away) for ${describeAmount(next.itemKey, next.quantity)}. They have ${replyMinutes(next)} minutes to reply.`
        : 'No single store can cover this request. Head office needs to decide.',
      managersOf([donor]),
    );
    return next;
  }

  /** Head office shares a request that no single store can cover. Each store still accepts its part. */
  async function split(id, actor) {
    requireHeadOffice(actor);
    const request = await ctx.load('request', id);
    if (request.status !== STATUS.ESCALATED) throw conflict('Only an escalated request can be split.');
    const { candidates } = await candidatesFor({ ...request, declinedBy: [] });
    const parts = planSplit(request.quantity, candidates);
    if (!parts) throw conflict('All stores together do not have enough to share.');
    if (parts.length < 2) throw conflict('One store can cover this. Ask that store instead.');

    await repository.update('request', id, (r) =>
      moveTo(r, STATUS.CANCELLED, { at: now(), by: actor.accountId, note: `Split between ${parts.length} stores.` }),
    );
    const requests = [];
    for (const part of parts) {
      const child = await create({ ...request, quantity: part.quantity, note: `Part of ${request.issueKey}`, issueKey: undefined }, actor);
      await jira.link(request.issueKey, child.issueKey);
      requests.push(
        await repository.update('request', child.id, (r) => askNextStore(r, [{ ...part, coversAll: true }], now())),
      );
    }
    await jira.comment(request.issueKey, `Split between ${parts.map((p) => `${p.name} (${p.quantity})`).join(', ')}.`);
    await jira.close(request.issueKey);
    return { issueKey: request.issueKey, requests };
  }

  const report = async ({ severity: _ignored, ...input }, actor) => route(await create(input, actor));

  /** Checks the input, then creates the ticket and the request behind it. */
  async function create({ storeId, itemKey, quantity, neededBy, note, blocking, ranOut, issueKey, ...rest }, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    const item = findItem(itemKey);
    if (!item) throw invalid('That item is not in the catalogue.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw invalid('Quantity must be more than zero.');
    checkMost(itemKey, quantity);
    const words = checkText(note, 'note');
    const deadline = checkText(neededBy, 'time', 80);

    const stock = await repository.get('stock', storeId);
    const severity = rest.severity ?? shortageSeverity(ranOut ? { quantity: 0 } : stock?.items[itemKey], blocking);
    const id = ctx.newId();
    const key =
      issueKey ??
      (await jira.createIssue({
        severity,
        summary: `${store.name} needs ${describeAmount(itemKey, quantity)}`,
        details: { Store: store.name, Item: item.name, Quantity: `${quantity} ${item.unit}`, Severity: SEVERITY[severity].name, 'Solve within': SEVERITY[severity].targetText, 'Needed by': deadline, Note: words },
        labels: ['store-signal', `op-${item.kind}`, `severity-${severity}`, `store-${store.id}`],
      }));
    const request = {
      id, issueKey: key, kind: item.kind, storeId, itemKey, quantity, severity,
      neededBy: deadline, note: words,
      status: STATUS.OPEN, donorId: null, declinedBy: [],
      createdBy: actor.accountId ?? 'system', createdAt: now(), updatedAt: now(),
      history: [{ status: STATUS.OPEN, at: now(), by: actor.accountId ?? 'system' }],
    };
    await repository.create('request', id, request);
    await jira.index(key, searchFacts({ kind: 'request', severity, store, itemKey }));
    return request;
  }

  /** Stops a transfer if the giving store's stock is now under a safety hold. */
  async function assertSafe(request) {
    const stock = await repository.get('stock', request.donorId);
    if (isHeld(await ctx.holds(), request.donorId, request.itemKey, stock?.items[request.itemKey])) {
      throw conflict('This stock is under a food safety hold and cannot be shared.');
    }
  }

  async function accept(id, actor) {
    const request = await ctx.load('request', id);
    if (request.status !== STATUS.WAITING) throw conflict('This request is not waiting for a store.');
    const donor = await ctx.store(request.donorId);
    requireStoreAccess(actor, donor);
    await assertSafe(request);
    await repository.update('stock', donor.id, (s) => reserve(s, request.itemKey, request.quantity));
    let next;
    try {
      next = await repository.update('request', id, (r) => {
        if (r.donorId !== donor.id) throw conflict('Another store was asked in the meantime.');
        return moveTo(r, STATUS.APPROVED, { at: now(), by: actor.accountId });
      });
    } catch (error) {
      await repository.update('stock', donor.id, (s) => release(s, request.itemKey, request.quantity));
      throw error;
    }
    await jira.comment(next.issueKey, `${donor.name} accepted. The stock is now reserved.`);
    return next;
  }

  async function declineRequest(id, actor, why) {
    const reason = checkText(why, 'reason', 200);
    const request = await ctx.load('request', id);
    if (!request.donorId) throw conflict('No store has been asked yet.');
    const donor = await ctx.store(request.donorId);
    requireStoreAccess(actor, donor);
    const next = await repository.update('request', id, (r) => {
      if (r.donorId !== donor.id) throw conflict('Another store was asked in the meantime.');
      return decline(r, { at: now(), by: actor.accountId, reason });
    });
    return route(next, { stillWaiting: true });
  }

  async function send(id, actor) {
    const request = await ctx.load('request', id);
    if (request.status !== STATUS.APPROVED) throw conflict('This transfer is not approved yet.');
    const donor = await ctx.store(request.donorId);
    requireStoreAccess(actor, donor);
    await assertSafe(request);
    const stock = await repository.get('stock', donor.id);
    const batches = batchesOf(stock.items[request.itemKey]);
    // Take the stock first: if there is not enough, the request must stay approved.
    await repository.update('stock', donor.id, (s) => dispatch(s, request.itemKey, request.quantity));
    let next;
    try {
      next = await repository.update('request', id, (r) => ({
        ...moveTo(r, STATUS.SENT, { at: now(), by: actor.accountId }),
        batches,
      }));
    } catch (error) {
      // Cancelled or moved meanwhile: the goods never left. Whoever moved it gives the hold back.
      await repository.update('stock', donor.id, (s) => ({
        ...s,
        items: { ...s.items, [request.itemKey]: { ...s.items[request.itemKey], quantity: s.items[request.itemKey].quantity + request.quantity } },
      }));
      throw error;
    }
    await jira.comment(next.issueKey, `${donor.name} has sent the transfer.`);
    return next;
  }

  async function confirmReceipt(id, actor) {
    const request = await ctx.load('request', id);
    const store = await ctx.store(request.storeId);
    requireStoreAccess(actor, store);
    const next = await repository.update('request', id, (r) =>
      moveTo(r, STATUS.RECEIVED, { at: now(), by: actor.accountId }),
    );
    // Moved orders use up capacity at the other store. They do not add any here.
    if (next.kind !== KINDS.ORDERS) {
      const [first = null, ...others] = next.batches ?? [];
      await repository.update('stock', store.id, (s) =>
        others.reduce(
          (stock, batch) => receive(stock, next.itemKey, 0, batch),
          receive(s, next.itemKey, next.quantity, first),
        ),
      );
    }
    if (isOnLoan(next)) {
      await jira.comment(next.issueKey, `${store.name} confirmed receipt. This stays open until ${(await ctx.store(next.donorId)).name} confirms the return.`);
      return next;
    }
    await jira.comment(next.issueKey, `${store.name} confirmed receipt.`);
    await jira.close(next.issueKey);
    return next;
  }

  /** The giving store confirms that borrowed equipment, staff or capacity is back. */
  async function confirmReturn(id, actor) {
    const request = await ctx.load('request', id);
    if (!isOnLoan(request)) throw conflict('This request is not on loan.');
    const donor = await ctx.store(request.donorId);
    requireStoreAccess(actor, donor);
    const next = await repository.update('request', id, (r) =>
      moveTo(r, STATUS.RETURNED, { at: now(), by: actor.accountId }),
    );
    if (next.kind !== KINDS.ORDERS) {
      await repository.update('stock', next.storeId, (s) => giveBack(s, next.itemKey, next.quantity));
    }
    await repository.update('stock', donor.id, (s) => receive(s, next.itemKey, next.quantity));
    await jira.comment(next.issueKey, `${donor.name} confirmed the return.`);
    await jira.close(next.issueKey);
    return next;
  }

  async function cancel(id, actor, why) {
    const note = checkText(why, 'reason', 200);
    const request = await ctx.load('request', id);
    requireStoreAccess(actor, await ctx.store(request.storeId));
    let before;
    const next = await repository.update('request', id, (r) => {
      before = r;
      return moveTo(r, STATUS.CANCELLED, { at: now(), by: actor.accountId, note });
    });
    if (before.status === STATUS.APPROVED) {
      await repository.update('stock', before.donorId, (s) => release(s, before.itemKey, before.quantity));
    }
    await jira.comment(next.issueKey, 'This request was cancelled.');
    await jira.close(next.issueKey);
    return next;
  }

  /** Moves requests on when the asked store has not replied in time. */
  async function escalateOverdue() {
    const overdue = (await repository.list('request')).filter((r) => isOverdue(r, now()));
    for (const request of overdue) {
      const next = await repository.update('request', request.id, (r) =>
        isOverdue(r, now())
          ? decline(r, { at: now(), by: 'system', reason: `No reply in ${replyMinutes(r)} minutes` })
          : r,
      );
      if (next.declinedBy.length > request.declinedBy.length) await route(next, { stillWaiting: true });
    }
    return overdue.length;
  }

  /** Finds another store for requests whose giving store is now under a safety hold. */
  async function rerouteHeld() {
    const holds = await ctx.holds();
    const stocks = await ctx.stockByStore();
    const affected = (await repository.list('request')).filter(
      (r) =>
        [STATUS.WAITING, STATUS.APPROVED].includes(r.status) &&
        isHeld(holds, r.donorId, r.itemKey, stocks[r.donorId]?.items[r.itemKey]),
    );
    for (const request of affected) {
      if (request.status === STATUS.APPROVED) {
        await repository.update('stock', request.donorId, (s) => release(s, request.itemKey, request.quantity));
      }
      await jira.comment(request.issueKey, 'The chosen stock is under a food safety hold. Looking for another store.');
      await route(request);
    }
    return affected.length;
  }

  /** Head office picks a store for an escalated request. The store must still accept. */
  async function assign(id, donorId, actor) {
    requireHeadOffice(actor);
    const request = await ctx.load('request', id);
    const canAssign = (r) => {
      if (![STATUS.OPEN, STATUS.WAITING, STATUS.ESCALATED].includes(r.status)) {
        throw conflict('A store has already accepted this request, or it is finished. It cannot be reassigned.');
      }
    };
    canAssign(request);
    const donor = await ctx.store(donorId);
    const { candidates, excluded } = await candidatesFor({ ...request, declinedBy: [] });
    const choice = candidates.find((c) => c.storeId === donorId && c.coversAll);
    if (!choice) {
      const reason = excluded.find((e) => e.storeId === donorId)?.reason ?? 'not enough spare';
      throw conflict(`${donor.name} cannot help: ${reason.replaceAll('-', ' ')}.`);
    }
    const next = await repository.update('request', id, (r) => {
      canAssign(r);
      return askNextStore(r, [choice], now());
    });
    await jira.comment(next.issueKey, `Head office asked ${donor.name} to help.`, managersOf([donor]));
    return next;
  }

  return { report, split, route, candidatesFor, accept, decline: declineRequest, send, confirmReceipt, confirmReturn, cancel, escalateOverdue, rerouteHeld, assign };
}
