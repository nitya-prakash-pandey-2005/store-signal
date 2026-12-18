import { readTicket } from '../adapters/jira.js';
import { findSettings, intake, repository } from '../container.js';

/** Forge can deliver an event more than once, so each ticket is claimed first. */
async function claim(issueKey) {
  try {
    await repository.create('intake', issueKey, { issueKey });
    return true;
  } catch (error) {
    if (await repository.get('intake', issueKey)) return false;
    throw error;
  }
}

export async function onIssueCreated(event) {
  const settings = await findSettings();
  if (!settings) return;
  const issueKey = event.issue.key;
  const issue = await readTicket(issueKey);
  if (issue.projectId !== settings.projectId || issue.labels.includes('store-signal')) return;
  if (await claim(issueKey)) await intake.handleTicket({ issueKey, summary: issue.summary, description: issue.descriptionText });
}
