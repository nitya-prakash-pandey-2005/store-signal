import { canCloseInJira } from '../domain/alerts.js';
import { repository } from '../container.js';

/** Finds the incident a ticket belongs to: the incident ticket itself, or a store report inside it. */
export async function incidentForTicket(repo, issueKey) {
  const incidents = await repo.list('incident');
  const own = incidents.find((i) => i.issueKey === issueKey);
  if (own) return own;
  const report = (await repo.list('report')).find((r) => r.issueKey === issueKey);
  return report ? incidents.find((i) => i.reportIds?.includes(report.id)) ?? null : null;
}

export async function checkClose(repo, issueKey) {
  const incident = await incidentForTicket(repo, issueKey);
  if (!incident) return { result: true };
  const names = new Map((await repo.list('store')).map((s) => [s.id, s.name]));
  return canCloseInJira(incident, (id) => names.get(id) ?? id);
}

/**
 * jira:workflowValidator. Jira calls this before a ticket moves along the transition it is added to.
 * If anything fails, the move is allowed, so a storage problem can never lock a store out of Jira.
 */
export async function validateClose(event) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return { result: true };
  try {
    return await checkClose(repository, issueKey);
  } catch (error) {
    console.error('Close check failed', error.message);
    return { result: true };
  }
}
