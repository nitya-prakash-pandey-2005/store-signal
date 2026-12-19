import api from '@forge/api';
import { conflict, invalid } from '../domain/errors.js';

const EVENTS = '/calendar/v3/calendars/primary/events';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const meetLink = (event) => event.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ?? event.hangoutLink ?? null;

/** Google Calendar of the person who clicks. Forge keeps the sign-in, so this app never sees it. */
export function createGoogle() {
  const client = () => api.asUser().withProvider('google', 'google-apis');

  const isConnected = () => client().hasCredentials();

  async function request(path, { method = 'GET', body } = {}) {
    const google = client();
    // Forge shows the Google sign-in and then runs the same step again.
    if (!(await google.hasCredentials())) await google.requestCredentials();
    const response = await google.fetch(path, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (response.ok) return response.status === 204 ? null : response.json();
    const reason = await response.text().catch(() => '');
    console.error(`Google returned ${response.status}: ${reason.slice(0, 300)}`);
    if (response.status === 401) await google.requestCredentials();
    if ([404, 410].includes(response.status)) throw conflict('This event was deleted in Google Calendar.');
    throw invalid('Google Calendar did not accept the event. Please try again.');
  }

  /** Adds an event, or moves it when it exists. `meetId` asks for a Meet link. */
  async function saveEvent({ eventId, title, details, where, startsAt, endsAt, guests = [], meetId }) {
    const query = new URLSearchParams({ sendUpdates: guests.length || eventId ? 'all' : 'none', conferenceDataVersion: '1' });
    const body = {
      summary: title,
      description: details,
      location: where,
      start: { dateTime: new Date(startsAt).toISOString() },
      end: { dateTime: new Date(endsAt).toISOString() },
      ...(guests.length ? { attendees: guests.map((email) => ({ email })) } : {}),
      ...(meetId ? { conferenceData: { createRequest: { requestId: meetId, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
    };
    let event = await request(eventId ? `${EVENTS}/${encodeURIComponent(eventId)}?${query}` : `${EVENTS}?${query}`, { method: eventId ? 'PATCH' : 'POST', body });
    // Google sometimes needs a moment to make the Meet link.
    for (let i = 0; meetId && !meetLink(event) && i < 3; i += 1) {
      await wait(800);
      event = await request(`${EVENTS}/${encodeURIComponent(event.id)}`);
    }
    return { eventId: event.id, url: event.htmlLink ?? null, meetUrl: meetLink(event) };
  }

  const removeEvent = (eventId) => request(`${EVENTS}/${encodeURIComponent(eventId)}?sendUpdates=all`, { method: 'DELETE' });

  return { isConnected, saveEvent, removeEvent };
}
