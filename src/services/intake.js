import { inMiles } from '../domain/geo.js';
import { describeAmount, findItem, withUnit } from '../domain/catalogue.js';
import { mergeFacts, parseTicket, withMissing } from '../domain/parse.js';
import { CATEGORIES, isCategory } from '../domain/problems.js';
import { NOTE_LENGTH } from '../domain/limits.js';
import { actorFrom, canActFor } from '../domain/policy.js';
import { SEVERITY } from '../domain/severity.js';
import { stepsFor } from '../domain/steps.js';

const ASK = {
  store: 'Which store is this?',
  item: 'Which item is it about?',
  quantity: 'How much do you need?',
  kind: 'What do you need help with?',
};
const MAX_ROUNDS = 6;
// The ticket names a store its sender may not act for. Nothing is done until head office looks.
const PARKED = 'waiting-for-head-office';
// Longer than the time limit of the queue function, so two runs never work on one ticket.
const STALE_MS = 5 * 60 * 1000;

/** Turns a photo, a voice note or a short message into a complete ticket. */
export function createIntake(ctx, { transfers, incidents, guides, tickets, reader }) {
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
      if (['done', 'cancelled', PARKED].includes(d.status) || d.rounds >= MAX_ROUNDS) return d;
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

  /**
   * Who sent the ticket: the person who started a quick report, or the Jira reporter.
   * Head office only if the settings list them, the same rule as every page uses.
   */
  async function senderOf(issueKey, ticket) {
    const doc = await repository.get('intake', issueKey);
    const accountId = (doc?.quick ? doc.by : ticket.reporterId) ?? null;
    return actorFrom(accountId, await repository.get('settings', 'main'));
  }

  /** The simple parser goes first. AI helps when there is a photo or something is unclear. */
  async function understand(issueKey, ticket, actor) {
    const stores = await repository.list('store');
    const spoken = await listen(issueKey, ticket.voiceIds);
    const text = [ticket.summary, ticket.descriptionText, ...spoken, ...ticket.replies].filter(Boolean).join('\n');
    const written = parseTicket(text, stores);
    const photos = await look(ticket.photoIds);
    const reading = photos.length || written.missing.length ? await reader.read({ text, photos }) : null;
    const facts = mergeFacts(written, reading, stores);
    const doc = await repository.get('intake', issueKey);
    const spokenText = spoken.join(' ');
    if (doc.quick) {
      // A store read from the words counts only if the sender may act for it. Otherwise the page asks.
      const mine = new Set(stores.filter((s) => canActFor(actor, s)).map((s) => s.id));
      const read = mine.has(facts.storeId) ? facts.storeId : undefined;
      return { ...(await fillQuick({ ...facts, storeId: read }, doc)), spoken: spokenText };
    }
    const own = stores.filter((s) => s.managerAccountId && s.managerAccountId === ticket.reporterId);
    const storeId = facts.storeId ?? (own.length === 1 ? own[0].id : undefined);
    return { ...withMissing({ ...facts, storeId }), spoken: spokenText };
  }

  /** A quick report knows its store, so the person rarely has to add anything. */
  async function fillQuick(facts, { storeId, answers = {} }) {
    const problem = isCategory(answers.category);
    const all = {
      ...facts,
      ...(problem ? { type: 'problem', category: answers.category } : {}),
      storeId: answers.storeId ?? storeId ?? facts.storeId,
      itemKey: answers.itemKey ?? facts.itemKey,
      quantity: answers.quantity ?? facts.quantity,
      unclear: Boolean(facts.unclear && !answers.category && !answers.itemKey),
    };
    if (all.type === 'shortage' && !all.itemKey) return { ...all, missing: [!all.storeId && 'store', 'kind'].filter(Boolean) };
    if (all.type === 'shortage' && !(all.quantity > 0) && all.storeId) {
      // When nobody said how much, ask for the amount the store always wants to have.
      const minimum = (await repository.get('stock', all.storeId))?.items[all.itemKey]?.minimum;
      if (minimum > 0) Object.assign(all, { quantity: minimum, guessed: true });
    }
    return withMissing(all);
  }

  /** Nothing is saved and no store is asked. One comment says why, then the ticket waits. */
  async function park(issueKey, ticket, store) {
    await repository.update('intake', issueKey, (d) => ({ ...d, status: PARKED, missing: [], parkedFor: store.id }));
    const who = ticket.reporterName || 'The person who sent this ticket';
    await jira.comment(issueKey, `Store Signal did not act: ${who} is not a manager of ${store.name}. Head office or the store manager can report it from the Store Signal page.`);
    return { handled: false, parked: true, storeId: store.id };
  }

  async function act(issueKey, ticket, facts, actor) {
    const doc = await repository.update('intake', issueKey, (d) => ({ ...d, acting: true }));
    const { storeId, itemKey, batch, quantity, category } = facts;
    const input = { storeId, itemKey, batch, quantity, category, blocking: facts.blocking, ranOut: facts.ranOut, issueKey, note: (facts.seen ?? (doc.quick ? facts.spoken || doc.text : ticket.summary))?.slice(0, NOTE_LENGTH) };
    const store = await ctx.store(storeId);
    const item = findItem(itemKey);
    const isProblem = facts.type === 'problem';
    const result = isProblem ? await incidents.reportProblem(input, actor) : await transfers.report(input, actor);

    const summary = isProblem
      ? `${store.name}: ${CATEGORIES[category].name}${item ? ` problem with ${item.name}` : ' problem'}`
      : `${store.name} needs ${describeAmount(itemKey, quantity)}`;
    await jira.describe(issueKey, {
      summary: doc.quick ? summary : undefined,
      rows: {
        Store: store.name,
        Problem: isProblem ? CATEGORIES[category].name : 'Shortage',
        Item: item?.name,
        Quantity: isProblem ? undefined : `${withUnit(quantity, item.unit)}${facts.guessed ? ' (the usual minimum of this store)' : ''}`,
        Batch: batch,
        Severity: `${SEVERITY[result.severity].name}. Solve within ${SEVERITY[result.severity].targetText}.`,
        Summary: facts.seen,
        'They said': facts.spoken?.slice(0, 400),
      },
      original: ticket.description,
      labels: ['store-signal', `severity-${result.severity}`, `store-${storeId}`],
      severity: result.severity,
    });
    const guide = isProblem ? await guides?.forProblem(category) : null;
    let help = [];
    if (isProblem) {
      help = itemKey ? await incidents.nearbyHelp(storeId, itemKey) : [];
      await jira.note(issueKey, [
        { title: 'Next steps', lines: stepsFor(category) },
        ...(guide ? [{ title: 'Company guide', lines: [{ text: guide.title, url: guide.url }] }] : []),
        { title: 'Safe replacement nearby', lines: help.map((h) => `${h.name}: ${h.spare} ${item.unit} spare, ${inMiles(h.distanceKm)} away`) },
      ]);
    }
    const donor = result.donorId ? await ctx.store(result.donorId) : null;
    return {
      handled: true, type: facts.type, id: result.id, summary, severity: result.severity,
      batch: batch ?? null, seen: facts.seen ?? null, spoken: facts.spoken || null, guessed: Boolean(facts.guessed),
      asked: donor && { name: donor.name, distanceKm: result.distanceKm },
      chainWide: Boolean(result.incidentId),
      steps: isProblem ? stepsFor(category) : [],
      guide: guide ?? null,
      help: help.map(({ name, spare, distanceKm }) => ({ name, spare: withUnit(spare, item.unit), distanceKm })),
    };
  }

  async function handleTicket(issueKey) {
    if (!(await claim(issueKey))) return { handled: false };
    for (;;) {
      const ticket = await tickets.read(issueKey);
      const actor = await senderOf(issueKey, ticket);
      const facts = await understand(issueKey, ticket, actor);
      if (!facts.missing.length) {
        const store = await ctx.store(facts.storeId);
        if (!canActFor(actor, store)) return park(issueKey, ticket, store);
        const result = await act(issueKey, ticket, facts, actor);
        await repository.update('intake', issueKey, (d) => ({ ...d, status: 'done', result }));
        return result;
      }
      const doc = await repository.update('intake', issueKey, (d) =>
        d.again && d.rounds < MAX_ROUNDS
          ? { ...d, again: false, rounds: d.rounds + 1, at: now() }
          : { ...d, status: 'waiting', missing: facts.missing, unclear: Boolean(facts.unclear), spoken: facts.spoken || null },
      );
      if (doc.status === 'waiting') {
        const questions = facts.missing.map((field) => ASK[field]).join(' ');
        await jira.comment(issueKey, `Thanks, we got your request. ${questions} Just reply here${ticket.photoIds.length ? '' : ', or add a photo or voice note'}.`);
        return { handled: false, missing: facts.missing };
      }
    }
  }

  /** Lets the page say that reading failed, so nobody waits for nothing. */
  const markFailed = (issueKey) =>
    repository.update('intake', issueKey, (d) => (!d || ['done', 'cancelled'].includes(d.status) ? d : { ...d, status: 'failed' }));

  return { handleTicket, markFailed };
}
