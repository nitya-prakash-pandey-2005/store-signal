import { Queue } from '@forge/events';
import { readTicket } from '../adapters/jira.js';
import { findSettings, intake, repository } from '../container.js';

const tickets = new Queue({ key: 'tickets-to-read' });

/** Jira events must finish quickly. Photos and voice notes take longer, so a queue reads them. */
const readLater = (issueKey) => tickets.push({ body: { issueKey } });

/** A new ticket. Tickets the app creates itself already have all their details. */
export async function onIssueCreated(event) {
  const settings = await findSettings();
  if (!settings) return;
  const issueKey = event.issue.key;
  const ticket = await readTicket(issueKey);
  if (ticket.projectId !== settings.projectId || ticket.labels.includes('store-signal')) return;
  await readLater(issueKey);
}

/** A reply or a new photo can complete a ticket that is waiting for details. */
export async function onTicketUpdated(event) {
  const issueKey = event.issue?.key;
  if (!issueKey || event.selfGenerated) return;
  const doc = await repository.get('intake', issueKey);
  if (doc && doc.status !== 'done') await readLater(issueKey);
}

/** Errors are logged and not retried, because a retry could create the same request twice. */
export async function readQueuedTicket({ body }) {
  try {
    await intake.handleTicket(body.issueKey);
  } catch (error) {
    console.error(`Reading ${body.issueKey} failed`, error);
  }
}
