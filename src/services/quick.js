import { findItem } from '../domain/catalogue.js';
import { conflict, forbidden, invalid, notFound } from '../domain/errors.js';
import { readDataUrl } from '../domain/media.js';
import { canActFor, requireStoreAccess } from '../domain/policy.js';
import { isCategory } from '../domain/problems.js';

const MAX_FILES = 3;

/** A photo, a voice note or a few words from the page. The app makes the ticket. */
export function createQuickReports(ctx, { readLater }) {
  const { repository, jira, now } = ctx;

  /** Only the person who sent a report, or head office, can see or change it. */
  async function load(issueKey, actor) {
    const doc = await repository.get('intake', issueKey);
    if (!doc?.quick) throw notFound('That report was not found.');
    if (!actor.isHeadOffice && doc.by !== actor.accountId) throw forbidden('Only the person who sent this report can open it.');
    return doc;
  }

  async function start({ storeId, text }, actor) {
    const mine = (await repository.list('store')).filter((s) => canActFor(actor, s));
    if (!mine.length) throw forbidden('Ask head office to make you the manager of your store first.');
    const id = storeId ?? (mine.length === 1 ? mine[0].id : undefined);
    const store = id ? await ctx.store(id) : null;
    if (store) requireStoreAccess(actor, store);
    const message = String(text ?? '').trim().slice(0, 1000);
    const issueKey = await jira.createIssue({
      summary: `Report from ${store?.name ?? 'a store'}`,
      details: { Store: store?.name, Message: message },
      labels: ['store-signal', 'quick-report'],
      severity: 'medium',
    });
    await repository.create('intake', issueKey, {
      issueKey, quick: true, status: 'draft', by: actor.accountId, storeId: id ?? null,
      text: message, files: 0, rounds: 0, at: now(),
    });
    return { issueKey };
  }

  async function addFile({ issueKey, file }, actor) {
    const doc = await load(issueKey, actor);
    if (doc.status !== 'draft') throw conflict('This report was already sent.');
    if (doc.files >= MAX_FILES) throw invalid(`Add up to ${MAX_FILES} files.`);
    await jira.attach(issueKey, readDataUrl(file));
    await repository.update('intake', issueKey, (d) => ({ ...d, files: d.files + 1 }));
    return { issueKey };
  }

  async function send(issueKey, actor) {
    const doc = await load(issueKey, actor);
    if (doc.status !== 'draft') throw conflict('This report was already sent.');
    if (!doc.files && !doc.text) throw invalid('Add a photo, a voice note or a few words.');
    await repository.update('intake', issueKey, (d) => ({ ...d, status: 'queued' }));
    await readLater(issueKey);
    return { issueKey };
  }

  /** Answers from the page. They win over anything read by AI. Also used to try again. */
  async function answer({ issueKey, storeId, itemKey, quantity, category }, actor) {
    const doc = await load(issueKey, actor);
    if (!['waiting', 'failed'].includes(doc.status)) throw conflict('This report does not need an answer.');
    if (doc.acting) throw conflict('Part of this report was saved. Please open the ticket to check it.');
    if (storeId) requireStoreAccess(actor, await ctx.store(storeId));
    if (itemKey && !findItem(itemKey)) throw invalid('That item is not in the catalogue.');
    if (category && !isCategory(category)) throw invalid('Choose a valid problem type.');
    const given = Object.entries({ storeId, itemKey, category, quantity: Number(quantity) > 0 ? Number(quantity) : undefined });
    await repository.update('intake', issueKey, (d) => ({
      ...d, status: 'queued', rounds: 0,
      answers: { ...d.answers, ...Object.fromEntries(given.filter(([, v]) => v)) },
    }));
    await readLater(issueKey);
    return { issueKey };
  }

  /** For a message that was sent by mistake. Nothing was asked from any store yet. */
  async function cancel(issueKey, actor) {
    await load(issueKey, actor);
    const doc = await repository.update('intake', issueKey, (d) => {
      if (!['waiting', 'failed'].includes(d.status) || d.acting) throw conflict('This report cannot be cancelled now. Please open the ticket.');
      return { ...d, status: 'cancelled' };
    });
    await jira.comment(issueKey, 'This report was cancelled by the person who sent it.');
    await jira.close(issueKey);
    return { issueKey, status: doc.status };
  }

  async function status(issueKey, actor) {
    const { status: state, missing = [], result = null, acting = false, unclear = false, spoken = null, text } = await load(issueKey, actor);
    return { issueKey, status: state, missing, result, unclear, said: spoken || text || null, canRetry: state === 'failed' && !acting };
  }

  return { start, addFile, send, answer, cancel, status };
}
