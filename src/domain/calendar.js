import { findItem } from './catalogue.js';
import { STAGE } from './hiring.js';
import { MACHINES } from './maintenance.js';

const MINUTE = 60 * 1000;

/** Interviews and service visits in one list, soonest first. */
export function agenda({ hires, services, stores }) {
  const area = new Map(stores.map((s) => [s.id, s.area]));
  return [
    ...hires.filter((h) => h.stage === STAGE.INTERVIEW).map((h) => ({
      kind: 'interview', id: h.id, storeId: h.storeId, startsAt: h.interview.startsAt, endsAt: h.interview.startsAt + 30 * MINUTE,
      title: `Interview: ${h.name}`, about: `${findItem(h.roleKey).name}, with ${h.interview.interviewer.name}`, issueKey: h.issueKey, google: h.google ?? null,
    })),
    ...services.filter((s) => s.booking).map((s) => ({
      kind: 'service', id: s.id, storeId: s.storeId, startsAt: s.booking.startsAt, endsAt: s.booking.startsAt + 60 * MINUTE,
      title: `${MACHINES[s.machine].name} service`, about: `By ${s.booking.technician}`, issueKey: s.issueKey, google: s.google ?? null,
    })),
  ]
    .map((e) => ({ ...e, where: area.get(e.storeId) ?? e.storeId }))
    .sort((a, b) => a.startsAt - b.startsAt);
}

const stamp = (time) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');

/** True when the event was moved after it was added to Google Calendar. */
export const isOutdated = (event) => Boolean(event.google && event.google.startsAt !== event.startsAt);

/** Opens Google Calendar with the event filled in. Needs no sign-in to our app. */
export const googleLink = (event) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE',
    text: `${event.title}, ${event.where}`,
    dates: `${stamp(event.startsAt)}/${stamp(event.endsAt)}`,
    details: [event.about, event.issueKey && `Jira ticket ${event.issueKey}`].filter(Boolean).join('. '),
    location: event.where,
  })}`;
