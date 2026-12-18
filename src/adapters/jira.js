import api, { route } from '@forge/api';
import { commentBody, detailsBody } from './adf.js';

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

export function createJira(getSettings) {
  async function createIssue({ summary, details, labels }) {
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
    return issue.key;
  }

  const comment = bestEffort('comment', (issueKey, message) =>
    post(route`/rest/api/3/issue/${issueKey}/comment`, { body: commentBody(message) }),
  );

  return { createIssue, comment };
}
