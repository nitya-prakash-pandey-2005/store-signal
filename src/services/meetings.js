import { agenda } from '../domain/calendar.js';
import { conflict, invalid, notFound } from '../domain/errors.js';
import { requireStoreAccess } from '../domain/policy.js';

const DOCS = { interview: 'hire', service: 'service' };
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** Puts interviews and service visits into the Google Calendar of the person who plans them. */
export function createMeetings(ctx, google) {
  const { repository, jira } = ctx;

  async function load(kind, id, actor) {
    if (!Object.hasOwn(DOCS, kind)) throw invalid('Choose an interview or a service visit.');
    const doc = await ctx.load(DOCS[kind], id);
    const store = await ctx.store(doc.storeId);
    requireStoreAccess(actor, store);
    const [event] = agenda({ hires: kind === 'interview' ? [doc] : [], services: kind === 'service' ? [doc] : [], stores: [store] });
    return { doc, event };
  }

  /** The candidate's email goes to Google only. This app does not save it. */
  async function add({ kind, id, guestEmail }, actor) {
    const { doc, event } = await load(kind, id, actor);
    if (!event) throw notFound('Plan a date first.');
    const email = String(guestEmail ?? '').trim();
    if (email && (kind !== 'interview' || !EMAIL.test(email))) throw invalid('Enter a valid email address for the candidate.');
    const old = doc.google;
    if (old && old.owner !== actor.accountId) throw conflict('Someone else added this event to their calendar. Ask them to update it.');
    const online = kind === 'interview';
    const saved = await google.saveEvent({
      eventId: old?.eventId,
      title: `${event.title}, ${event.where}`,
      details: `${event.about}. Jira ticket ${event.issueKey}.`,
      where: online ? undefined : event.where,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      guests: email ? [email] : [],
      meetId: online && !old?.meetUrl ? `${id}-${event.startsAt}` : undefined,
    });
    const link = { ...saved, meetUrl: saved.meetUrl ?? old?.meetUrl ?? null, owner: actor.accountId, startsAt: event.startsAt };
    await repository.update(DOCS[kind], id, (d) => ({ ...d, google: link }));
    if (online && link.meetUrl && !old?.meetUrl) await jira.note(doc.issueKey, [{ title: 'Online interview', lines: [{ text: 'Join with Google Meet', url: link.meetUrl }] }]);
    return { issueKey: doc.issueKey, url: link.url, meetUrl: link.meetUrl, invited: Boolean(email) };
  }

  /** Removes the event after a candidate is closed. A calendar problem must not stop that. */
  async function cancel(kind, id, actor) {
    const doc = await repository.get(DOCS[kind], id);
    if (!doc?.google || doc.google.owner !== actor.accountId || doc.google.startsAt < ctx.now()) return false;
    try {
      if (!(await google.isConnected())) return false;
      await google.removeEvent(doc.google.eventId);
      await repository.update(DOCS[kind], id, (d) => ({ ...d, google: null }));
      return true;
    } catch (error) {
      console.error('Removing the Google event failed', error.message);
      return false;
    }
  }

  return { add, cancel, isConnected: () => google.isConnected() };
}
