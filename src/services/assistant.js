import { inMiles } from '../domain/geo.js';
import { storesPending } from '../domain/alerts.js';
import { findItem, matchItem } from '../domain/catalogue.js';
import { invalid, notFound } from '../domain/errors.js';
import { matchStore } from '../domain/parse.js';
import { buildQueue, countByLevel } from '../domain/queue.js';
import { describeStatus, label } from '../domain/requests.js';
import { SEVERITY } from '../domain/severity.js';

/** Translates the names people use in chat into ids, then runs the real flow. */
export function createAssistant(ctx, { transfers, incidents, directory, hiring }) {
  const { repository } = ctx;

  async function resolveStore(name) {
    const store = matchStore(name, await repository.list('store'));
    if (!store) throw notFound(`I could not find a store called "${name}".`);
    return store;
  }

  function resolveItem(name) {
    const item = findItem(name) ?? matchItem(name);
    if (!item) throw invalid(`"${name}" is not in the shared catalogue.`);
    return item;
  }

  async function byTicket(kind, ticket) {
    const key = String(ticket ?? '').trim().toUpperCase();
    const found = (await repository.list(kind)).find((doc) => doc.issueKey === key);
    if (!found) throw notFound(`Ticket ${key || '(missing)'} is not an active ${kind}.`);
    return found;
  }

  async function findHelp({ store, item, quantity }) {
    const origin = await resolveStore(store);
    const { key, name, unit } = resolveItem(item);
    const request = { storeId: origin.id, itemKey: key, quantity: Number(quantity) || 1, declinedBy: [] };
    const { candidates, excluded } = await transfers.candidatesFor(request);
    return {
      item: name,
      unit,
      options: candidates.slice(0, 5).map((c) => ({
        store: c.name, spare: c.spare, distance: inMiles(c.distanceKm), coversAll: c.coversAll,
      })),
      onSafetyHold: excluded.filter((e) => e.reason === 'safety-hold').length,
    };
  }

  async function reportShortage({ store, item, quantity, neededBy, note, blocking }, actor) {
    const request = await transfers.report(
      {
        storeId: (await resolveStore(store)).id,
        itemKey: resolveItem(item).key,
        quantity: Number(quantity),
        neededBy,
        note,
        blocking: blocking === true,
      },
      actor,
    );
    const donor = request.donorId ? await ctx.store(request.donorId) : null;
    return {
      ticket: request.issueKey,
      severity: SEVERITY[request.severity].name,
      status: label(request.status),
      askedStore: donor?.name ?? null,
      distance: donor ? inMiles(request.distanceKm) : null,
    };
  }

  async function reportProblem({ store, category, item, batch, note, blocking }, actor) {
    const report = await incidents.reportProblem(
      {
        storeId: (await resolveStore(store)).id,
        category,
        itemKey: item ? resolveItem(item).key : undefined,
        batch,
        note,
        blocking: blocking === true,
      },
      actor,
    );
    return { ticket: report.issueKey, severity: SEVERITY[report.severity].name, partOfChainWideIncident: Boolean(report.incidentId) };
  }

  /** Moves a transfer forward. Each step checks that this person is allowed to do it. */
  async function replyToRequest({ ticket, decision, reason }, actor) {
    const steps = {
      accept: transfers.accept,
      decline: (id, who) => transfers.decline(id, who, reason),
      sent: transfers.send,
      received: transfers.confirmReceipt,
      returned: transfers.confirmReturn,
      cancel: (id, who) => transfers.cancel(id, who, reason),
    };
    const choice = String(decision ?? '').trim().toLowerCase();
    if (!Object.hasOwn(steps, choice)) {
      throw invalid('The decision must be accept, decline, sent, received, returned or cancel.');
    }
    const request = await byTicket('request', ticket);
    const next = await steps[choice](request.id, actor);
    return { ticket: next.issueKey, status: describeStatus(next) };
  }

  async function confirmAlert({ ticket, store }, actor) {
    const incident = await byTicket('incident', ticket);
    const next = await incidents.confirm(incident.id, (await resolveStore(store)).id, actor);
    return { ticket: next.issueKey, storesStillPending: storesPending(next).length };
  }

  async function updateStock({ store, item, quantity, batch }, actor) {
    const target = await resolveStore(store);
    const { key, name, unit } = resolveItem(item);
    const stock = await directory.updateStock(target.id, key, { quantity: Number(quantity), batch }, actor);
    return { store: target.name, item: name, quantity: stock.items[key].quantity, unit };
  }

  async function startHiring({ store, role, name }, actor) {
    const hire = await hiring.start(
      { storeId: (await resolveStore(store)).id, roleKey: resolveItem(role).key, name },
      actor,
    );
    return { ticket: hire.issueKey, nextStep: 'Plan the interview on the Hiring page.' };
  }

  async function networkStatus(actor) {
    const view = await directory.overview(actor);
    const names = new Map(view.stores.map((s) => [s.id, s.name]));
    const levels = countByLevel(buildQueue(view, ctx.now()));
    return {
      openWorkBySeverity: levels,
      summary: { ...view.summary, balances: undefined },
      escalated: view.requests
        .filter((r) => r.status === 'ESCALATED')
        .slice(0, 10)
        .map((r) => ({ ticket: r.issueKey, store: names.get(r.storeId), item: r.itemKey, quantity: r.quantity })),
      incidents: view.incidents
        .filter((i) => i.status !== 'RESOLVED')
        .slice(0, 10)
        .map((i) => ({ ticket: i.issueKey, type: i.category, stores: i.storeIds.length, waitingForConfirmation: i.pending.length })),
    };
  }

  return { findHelp, reportShortage, reportProblem, replyToRequest, confirmAlert, updateStock, startHiring, networkStatus };
}
