import { confirmAlert, resolveIncident, sendAlert } from '../domain/alerts.js';
import { findItem } from '../domain/catalogue.js';
import { conflict, invalid, notFound } from '../domain/errors.js';
import { addReport, belongsTo, createIncident, isChainWide, relatedReports } from '../domain/incidents.js';
import { checkBatch, checkText } from '../domain/limits.js';
import { requireHeadOffice, requireStoreAccess } from '../domain/policy.js';
import { CATEGORIES, isCategory } from '../domain/problems.js';
import { SEVERITY } from '../domain/severity.js';
import { managersOf } from './network.js';

import { searchFacts } from '../domain/search.js';

export function createIncidents(ctx, transfers, guides) {
  const { repository, jira, now } = ctx;

  /** Keeps the JQL facts of a store report up to date, with the incident it belongs to. */
  async function indexReport(report, incidentKey) {
    await jira.index(report.issueKey, searchFacts({ kind: 'problem', ...report, store: await ctx.store(report.storeId), incidentKey }));
  }

  /** Adds a report to an open incident, or starts one when enough stores agree. */
  async function group(report) {
    const open = (await repository.list('incident')).find((i) => belongsTo(i, report));
    if (open) {
      const incident = await repository.update('incident', open.id, (i) => addReport(i, report, now()));
      await repository.update('report', report.id, (r) => ({ ...r, incidentId: open.id }));
      await jira.link(incident.issueKey, report.issueKey);
      await indexReport(report, incident.issueKey);
      return incident;
    }
    const related = relatedReports(report, await repository.list('report'));
    if (!isChainWide(related)) return null;

    const draft = createIncident({ id: ctx.newId(), reports: related, at: now() });
    const item = findItem(draft.itemKey);
    const type = CATEGORIES[draft.category];
    const issueKey = await jira.createIssue({
      severity: draft.severity,
      summary: `Chain-wide: ${type.name} at ${draft.storeIds.length} stores${item ? ` (${item.name})` : ''}`,
      details: { Type: type.name, Severity: SEVERITY[draft.severity].name, 'Solve within': SEVERITY[draft.severity].targetText, Item: item?.name, Batch: draft.batch, Stores: draft.storeIds.join(', ') },
      labels: ['store-signal', 'chain-wide', `problem-${draft.category}`, `severity-${draft.severity}`],
    });
    const incident = { ...draft, issueKey };
    await repository.create('incident', incident.id, incident);
    await jira.index(issueKey, searchFacts({ kind: 'incident', ...draft, incidentKey: issueKey }));
    for (const r of related) {
      await repository.update('report', r.id, (x) => ({ ...x, incidentId: incident.id }));
      await jira.link(issueKey, r.issueKey);
      await indexReport(r, issueKey);
    }
    return incident;
  }

  /** Catches reports that arrived at the same moment and missed each other. */
  async function regroup() {
    const loose = (await repository.list('report')).filter((r) => r.status === 'OPEN' && !r.incidentId);
    let grouped = 0;
    for (const { id } of loose) {
      const report = await repository.get('report', id);
      if (!report.incidentId && (await group(report))) grouped += 1;
    }
    return grouped;
  }

  async function reportProblem({ storeId, category, itemKey, batch, note, blocking, issueKey }, actor) {
    const store = await ctx.store(storeId);
    requireStoreAccess(actor, store);
    if (!isCategory(category)) throw invalid('Choose a valid problem type.');
    const item = itemKey ? findItem(itemKey) : undefined;
    if (itemKey && !item) throw invalid('That item is not in the catalogue.');
    if (category === 'food-safety' && !item) throw invalid('Say which item has the food safety problem.');
    const words = checkText(note, 'note');
    const printed = checkBatch(batch);

    const type = CATEGORIES[category];
    const severity = blocking ? 'critical' : type.severity;
    const key =
      issueKey ??
      (await jira.createIssue({
        severity,
        summary: `${store.name}: ${type.name}${item ? ` problem with ${item.name}` : ' problem'}`,
        details: { Store: store.name, Type: type.name, Severity: SEVERITY[severity].name, 'Solve within': SEVERITY[severity].targetText, Item: item?.name, Batch: printed, Note: words },
        labels: ['store-signal', `problem-${category}`, `severity-${severity}`, `store-${store.id}`],
      }));
    const report = {
      id: ctx.newId(), issueKey: key, storeId, category, severity,
      itemKey: itemKey ?? null,
      batch: printed,
      note: words, status: 'OPEN', incidentId: null,
      createdBy: actor.accountId ?? 'system', createdAt: now(), updatedAt: now(),
    };
    await repository.create('report', report.id, report);
    await jira.index(key, searchFacts({ kind: 'problem', ...report, store }));
    if (category === 'food-safety') await transfers.rerouteHeld();
    const incident = await group(report);
    return { ...report, incidentId: incident?.id ?? null };
  }

  async function approveAlert(id, message, actor) {
    requireHeadOffice(actor);
    const stores = (await repository.list('store')).filter((s) => s.open);
    const incident = await repository.update('incident', id, (i) => {
      if (!i) throw notFound('That incident was not found.');
      return sendAlert(i, { message, storeIds: stores.map((s) => s.id), by: actor.accountId, at: now() });
    });
    await jira.comment(incident.issueKey, `Alert sent to ${stores.length} stores: ${incident.alert.message}`, managersOf(stores));
    return incident;
  }

  async function confirm(id, storeId, actor) {
    requireStoreAccess(actor, await ctx.store(storeId));
    await ctx.load('incident', id);
    return repository.update('incident', id, (i) =>
      confirmAlert(i, { storeId, by: actor.accountId, at: now() }),
    );
  }

  /** Closes the incident and its tickets, which also lifts any safety hold. */
  async function resolve(id, reason, actor) {
    requireHeadOffice(actor);
    const note = checkText(reason, 'note');
    await ctx.load('incident', id);
    const incident = await repository.update('incident', id, (i) =>
      resolveIncident(i, { by: actor.accountId, at: now(), note }),
    );
    for (const reportId of incident.reportIds) {
      const report = await repository.update('report', reportId, (r) => ({ ...r, status: 'RESOLVED', updatedAt: now() }));
      await jira.close(report.issueKey);
    }
    let review = null;
    try {
      review = await guides?.writeReview(incident);
      if (review?.url) await jira.note(incident.issueKey, [{ title: 'Incident review', lines: [{ text: review.title, url: review.url }] }]);
    } catch (error) {
      // The incident is solved. A missing review page must not open it again.
      console.error('Incident review failed', error.message);
    }
    await jira.close(incident.issueKey);
    return { ...incident, review: review?.url ?? null };
  }

  /** The nearest stores with safe stock of an item. */
  async function nearbyHelp(storeId, itemKey, quantity = 1) {
    const { candidates } = await transfers.candidatesFor({ storeId, itemKey, quantity, declinedBy: [] });
    return candidates.slice(0, 3);
  }

  /** Asks a nearby store to replace unsafe stock, up to the store's usual minimum. */
  async function requestReplacement(reportId, actor) {
    const report = await ctx.load('report', reportId);
    if (!report.itemKey) throw invalid('This report does not name an item.');
    if (report.replacementKey) throw conflict(`A replacement was already requested in ${report.replacementKey}.`);
    const stock = await repository.get('stock', report.storeId);
    const quantity = Math.max(1, stock?.items[report.itemKey]?.minimum ?? 1);
    const request = await transfers.report(
      { storeId: report.storeId, itemKey: report.itemKey, quantity, note: `Replacement for ${report.issueKey}` },
      actor,
    );
    await repository.update('report', reportId, (r) => ({ ...r, replacementKey: request.issueKey }));
    await jira.link(report.issueKey, request.issueKey);
    return request;
  }

  /** Closes a single report that never became chain-wide. */
  async function resolveReport(id, actor) {
    requireHeadOffice(actor);
    const report = await ctx.load('report', id);
    if (report.incidentId) throw conflict('Resolve the chain-wide incident instead.');
    const next = await repository.update('report', id, (r) => ({ ...r, status: 'RESOLVED', updatedAt: now() }));
    await jira.close(next.issueKey);
    return next;
  }

  return { reportProblem, regroup, approveAlert, confirm, resolve, resolveReport, nearbyHelp, requestReplacement };
}
