import api, { route } from '@forge/api';
import { analysisBody, commentBody, detailsBody, noteBody, toPlainText } from './adf.js';
import { soundType } from '../domain/media.js';
import { multipart } from './multipart.js';
import { isVoiceNote } from './reader.js';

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

  /** Adds the analysis, labels and priority without removing what the person wrote. */
  const describe = bestEffort('analysis', async (issueKey, { rows, original, labels, severity, summary }) => {
    await request(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      body: JSON.stringify({
        fields: { description: analysisBody(rows, original), ...(summary ? { summary: summary.slice(0, 250) } : {}) },
        update: { labels: labels.map((label) => ({ add: label })) },
      }),
    });
    await setPriority(issueKey, PRIORITY[severity]);
  });

  /** An internal note, which the person who raised the ticket does not see. */
  const note = bestEffort('note', (issueKey, parts) =>
    post(route`/rest/api/3/issue/${issueKey}/comment`, {
      body: noteBody(parts),
      properties: [{ key: 'sd.public.comment', value: { internal: true } }],
    }),
  );

  const setDueDate = bestEffort('due date', (issueKey, date) =>
    request(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      body: JSON.stringify({ fields: { duedate: date } }),
    }),
  );

  /** Saves the ticket's facts as the issue property store-signal, which Jira indexes for JQL (jira:entityProperty). */
  const index = bestEffort('search facts', (issueKey, facts) =>
    request(route`/rest/api/3/issue/${issueKey}/properties/store-signal`, {
      method: 'PUT',
      body: JSON.stringify(facts),
    }),
  );

  /** Adds a photo or voice note to a ticket. */
  async function attach(issueKey, file) {
    const { type, body } = multipart(file);
    await request(route`/rest/api/3/issue/${issueKey}/attachments`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': type, 'X-Atlassian-Token': 'no-check' },
      body,
    });
  }

  return { createIssue, attach, comment, link, close, describe, note, setDueDate, index };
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

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTOS = 3;
const MAX_VOICE_NOTES = 3;
const MAX_VOICE_BYTES = 5 * 1024 * 1024;

/** Everything people wrote or attached. The app's own comments are left out. */
export async function readTicket(issueKey) {
  const { fields } = await request(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,project,reporter,attachment,comment`,
  );
  return {
    summary: fields.summary,
    description: fields.description,
    descriptionText: toPlainText(fields.description),
    replies: (fields.comment?.comments ?? [])
      .filter((c) => c.author?.accountType !== 'app')
      .map((c) => toPlainText(c.body)),
    labels: fields.labels ?? [],
    projectId: fields.project.id,
    reporterId: fields.reporter?.accountId ?? null,
    reporterName: fields.reporter?.displayName ?? null,
    voiceIds: (fields.attachment ?? [])
      .filter((a) => isVoiceNote(soundType(a.mimeType, a.filename)) && a.size <= MAX_VOICE_BYTES)
      .slice(-MAX_VOICE_NOTES)
      .map((a) => a.id),
    photoIds: (fields.attachment ?? [])
      .filter((a) => PHOTO_TYPES.includes(a.mimeType))
      .slice(-MAX_PHOTOS)
      .map((a) => a.id),
  };
}

export async function loadVoice(id) {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/attachment/content/${id}?redirect=false`);
  if (!response.ok) throw new Error(`Voice note ${id} returned ${response.status}`);
  return {
    type: (response.headers.get('content-type') ?? 'audio/mp4').replace(/^video\//, 'audio/'),
    bytes: Buffer.from(await response.arrayBuffer()),
  };
}

/** A smaller copy is enough to read labels, and is faster to send. */
export async function loadPhoto(id) {
  let response = await api
    .asApp()
    .requestJira(route`/rest/api/3/attachment/thumbnail/${id}?width=1280&height=1280&redirect=false`);
  // Jira needs a moment to make the smaller copy. A photo from the app is already small.
  if (!response.ok) response = await api.asApp().requestJira(route`/rest/api/3/attachment/content/${id}?redirect=false`);
  if (!response.ok) throw new Error(`Photo ${id} returned ${response.status}`);
  const type = response.headers.get('content-type')?.split(';')[0] || 'image/png';
  return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`;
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
