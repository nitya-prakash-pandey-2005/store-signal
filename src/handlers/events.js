import { readTicket } from '../adapters/jira.js';
import { findSettings, intake, repository } from '../container.js';

/** A new ticket. Tickets the app creates itself already have all their details. */
export async function onIssueCreated(event) {
  const settings = await findSettings();
  if (!settings) return;
  const issueKey = event.issue.key;
  const ticket = await readTicket(issueKey);
  if (ticket.projectId !== settings.projectId || ticket.labels.includes('store-signal')) return;
  await intake.handleTicket(issueKey);
}

/** A reply or a new photo can complete a ticket that is waiting for details. */
export async function onTicketUpdated(event) {
  const issueKey = event.issue?.key;
  if (!issueKey || event.selfGenerated) return;
  const doc = await repository.get('intake', issueKey);
  if (doc && doc.status !== 'done') await intake.handleTicket(issueKey);
}
