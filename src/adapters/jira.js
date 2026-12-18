import api, { route } from '@forge/api';
import { commentBody, detailsBody, toPlainText } from './adf.js';

const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

async function request(path, options = {}) {
  const response = await api.asApp().requestJira(path, { headers: HEADERS, ...options });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Jira returned ${response.status}: ${body.slice(0, 300)}`);
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });

/** Extra ticket updates must never undo a transfer that already happened. */
const bestEffort = (name, run) => async (...args) => {
  try {
    return await run(...args);
  } catch (error) {
    console.error(`Jira ${name} failed`, error.message);
    return null;
  }
};

/** Jira's default priority names. */
const PRIORITY = { critical: 'Highest', high: 'High', medium: 'Medium', low: 'Low' };

export function createJira(getSettings) {
  /** Not every project shows the priority field, so this never blocks a ticket. */
  const setPriority = bestEffort('priority', (issueKey, name) =>
    request(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      body: JSON.stringify({ fields: { priority: { name } } }),
    }),
  );

  async function createIssue({ summary, details, labels, severity }) {
    const { projectId, issueTypeId } = await getSettings();
    const issue = await post(route`/rest/api/3/issue`, {
      fields: {
        project: { id: projectId },
        issuetype: { id: issueTypeId },
        summary: summary.slice(0, 250),
        description: detailsBody(details),
        labels,
      },
    });
    await setPriority(issue.key, PRIORITY[severity]);
    return issue.key;
  }

  const comment = bestEffort('comment', (issueKey, message, accountIds) =>
    post(route`/rest/api/3/issue/${issueKey}/comment`, { body: commentBody(message, accountIds) }),
  );

  const link = bestEffort('link', (incidentKey, reportKey) =>
    post(route`/rest/api/3/issueLink`, {
      type: { name: 'Relates' },
      inwardIssue: { key: incidentKey },
      outwardIssue: { key: reportKey },
    }),
  );

  /** Uses whichever transition leads to a done status, so any workflow works. */
  const close = bestEffort('close', async (issueKey) => {
    const { transitions } = await request(route`/rest/api/3/issue/${issueKey}/transitions`);
    const done = transitions.find((t) => t.to?.statusCategory?.key === 'done');
    if (!done) return comment(issueKey, 'This work is finished. Please close the ticket.');
    return post(route`/rest/api/3/issue/${issueKey}/transitions`, { transition: { id: done.id } });
  });

  return { createIssue, comment, link, close };
}

export async function listProjects() {
  const page = await request(route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
  return page.values.map((p) => ({ id: p.id, key: p.key, name: p.name, type: p.projectTypeKey }));
}

/** Issue types that can hold a ticket. Sub-tasks need a parent, so they are left out. */
export async function listIssueTypes(projectId) {
  const project = await request(route`/rest/api/3/project/${projectId}`);
  return project.issueTypes.filter((t) => !t.subtask).map((t) => ({ id: t.id, name: t.name }));
}

export async function isJiraAdmin() {
  const response = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!response.ok) return false;
  return Boolean((await response.json()).permissions?.ADMINISTER?.havePermission);
}

export async function readIssue(issueKey) {
  const { fields } = await request(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,project`,
  );
  return {
    summary: fields.summary,
    description: toPlainText(fields.description),
    labels: fields.labels ?? [],
    projectId: fields.project.id,
  };
}

/** People who can be chosen as managers. Apps and closed accounts are left out. */
export async function searchUsers(query) {
  const text = String(query ?? '').trim();
  if (text.length < 2) return [];
  const users = await request(route`/rest/api/3/user/search?query=${text}&maxResults=10`);
  return users
    .filter((u) => u.active && u.accountType === 'atlassian')
    .map((u) => ({ accountId: u.accountId, name: u.displayName }));
}

export const userName = async (accountId) =>
  (await request(route`/rest/api/3/user?accountId=${accountId}`)).displayName;
