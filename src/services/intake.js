import { inMiles } from '../domain/geo.js';
import { findItem } from '../domain/catalogue.js';
import { mergeFacts, parseTicket, withMissing } from '../domain/parse.js';
import { CATEGORIES } from '../domain/problems.js';
import { SEVERITY } from '../domain/severity.js';
import { stepsFor } from '../domain/steps.js';

const ASK = {
  store: 'Which store is this?',
  item: 'Which item is it about?',
  quantity: 'How much do you need?',
};
const MAX_ROUNDS = 6;
// Longer than the time limit of the queue function, so two runs never work on one ticket.
const STALE_MS = 5 * 60 * 1000;

/** Turns a photo, a voice note or a short message into a complete ticket. */
export function createIntake(ctx, { transfers, incidents, tickets, reader }) {
  const { repository, jira, now } = ctx;

  /**
   * Jira sends several events for one ticket, sometimes at the same moment.
   * Only one run works on a ticket. A later event asks that run to look again.
   */
  async function claim(issueKey) {
    const token = ctx.newId();
    const open = (doc) => ({ ...doc, status: 'working', token, at: now(), rounds: (doc?.rounds ?? 0) + 1, again: false });
    if (!(await repository.get('intake', issueKey))) {
      try {
        await repository.create('intake', issueKey, open({ issueKey }));
        return true;
      } catch (error) {
        if (!(await repository.get('intake', issueKey))) throw error;
      }
    }
    const doc = await repository.update('intake', issueKey, (d) => {
      if (d.status === 'done' || d.rounds >= MAX_ROUNDS) return d;
      if (d.status === 'working' && now() - d.at < STALE_MS) return { ...d, again: true };
      return open(d);
    });
    return doc.token === token;
  }

  /** Each voice note is paid for once. Its words are kept for later rounds. */
  async function listen(issueKey, voiceIds) {
    const known = (await repository.get('intake', issueKey))?.heard ?? {};
    const heard = { ...known };
    for (const id of voiceIds.filter((v) => !(v in known))) {
      try {
        heard[id] = await reader.transcribe(await tickets.loadVoice(id));
      } catch (error) {
        console.error('Voice note could not be loaded', error.message);
      }
    }
    if (Object.keys(heard).length > Object.keys(known).length) {
      await repository.update('intake', issueKey, (d) => ({ ...d, heard }));
    }
    return voiceIds.map((id) => heard[id]).filter(Boolean);
  }

  async function look(photoIds) {
    const photos = [];
    for (const id of photoIds) {
      try {
        photos.push(await tickets.loadPhoto(id));
      } catch (error) {
        console.error('Photo could not be loaded', error.message);
      }
    }
    return photos;
  }

  /** The simple parser goes first. AI helps when there is a photo or something is unclear. */
  async function understand(issueKey, ticket) {
    const stores = await repository.list('store');
    const spoken = await listen(issueKey, ticket.voiceIds);
    const text = [ticket.summary, ticket.descriptionText, ...spoken, ...ticket.replies].filter(Boolean).join('\n');
    const written = parseTicket(text, stores);
    const photos = await look(ticket.photoIds);
    const reading = photos.length || written.missing.length ? await reader.read({ text, photos }) : null;
    const facts = mergeFacts(written, reading, stores);
    const own = stores.filter((s) => s.managerAccountId && s.managerAccountId === ticket.reporterId);
    const storeId = facts.storeId ?? (own.length === 1 ? own[0].id : undefined);
    return { ...withMissing({ ...facts, storeId }), spoken: spoken.join(' ') };
  }

  async function act(issueKey, ticket, facts) {
    const actor = { accountId: ticket.reporterId ?? 'portal', isHeadOffice: true };
    const { storeId, itemKey, batch, quantity, category } = facts;
    const input = { storeId, itemKey, batch, quantity, category, blocking: facts.blocking, issueKey, note: facts.seen ?? ticket.summary };
    const store = await ctx.store(storeId);
    const item = findItem(itemKey);
    const isProblem = facts.type === 'problem';
    const result = isProblem ? await incidents.reportProblem(input, actor) : await transfers.report(input, actor);

    await jira.describe(issueKey, {
      rows: {
        Store: store.name,
        Problem: isProblem ? CATEGORIES[category].name : 'Shortage',
        Item: item?.name,
        Quantity: isProblem ? undefined : `${quantity} ${item.unit}`,
        Batch: batch,
        Severity: `${SEVERITY[result.severity].name}. Solve within ${SEVERITY[result.severity].targetText}.`,
        Summary: facts.seen,
        'They said': facts.spoken?.slice(0, 400),
      },
      original: ticket.description,
      labels: ['store-signal', `severity-${result.severity}`, `store-${storeId}`],
      severity: result.severity,
    });
    if (isProblem) {
      const help = itemKey ? await incidents.nearbyHelp(storeId, itemKey) : [];
      await jira.note(issueKey, [
        { title: 'Next steps', lines: stepsFor(category) },
        { title: 'Safe replacement nearby', lines: help.map((h) => `${h.name}: ${h.spare} ${item.unit} spare, ${inMiles(h.distanceKm)} away`) },
      ]);
    }
    return { handled: true, type: facts.type, id: result.id };
  }

  async function handleTicket(issueKey) {
    if (!(await claim(issueKey))) return { handled: false };
    for (;;) {
      const ticket = await tickets.read(issueKey);
      const facts = await understand(issueKey, ticket);
      if (!facts.missing.length) {
        const result = await act(issueKey, ticket, facts);
        await repository.update('intake', issueKey, (d) => ({ ...d, status: 'done' }));
        return result;
      }
      const doc = await repository.update('intake', issueKey, (d) =>
        d.again && d.rounds < MAX_ROUNDS
          ? { ...d, again: false, rounds: d.rounds + 1, at: now() }
          : { ...d, status: 'waiting' },
      );
      if (doc.status === 'waiting') {
        const questions = facts.missing.map((field) => ASK[field]).join(' ');
        await jira.comment(issueKey, `Thanks, we got your request. ${questions} Just reply here${ticket.photoIds.length ? '' : ', or add a photo or voice note'}.`);
        return { handled: false, missing: facts.missing };
      }
    }
  }

  return { handleTicket };
}
