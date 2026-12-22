import api, { route } from '@forge/api';
import { pickDemoKey, pickWorkType, DEMO_TEMPLATES, closeTransitions } from '../domain/demo.js';

const HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json' };

/** Calls Jira as the admin who clicked the button, so Jira checks their own rights. */
async function asUser(path, options = {}) {
  const response = await api.asUser().requestJira(path, { headers: HEADERS, ...options });
  const text = await response.text();
  if (!response.ok) throw Object.assign(new Error(`Jira returned ${response.status}: ${text.slice(0, 300)}`), { status: response.status });
  return text ? JSON.parse(text) : null;
}

/** Creates a Jira service project for the demo. Tries the service templates this site offers, in order. */
export async function createDemoProject(accountId) {
  const taken = (await asUser(route`/rest/api/3/project/search?maxResults=100`)).values.map((p) => p.key);
  const key = pickDemoKey(taken);
  let lastError;
  for (const projectTemplateKey of DEMO_TEMPLATES) {
    try {
      const created = await asUser(route`/rest/api/3/project`, {
        method: 'POST',
        body: JSON.stringify({
          key, name: `Store Signal demo (${key})`, projectTypeKey: 'service_desk', projectTemplateKey,
          leadAccountId: accountId, assigneeType: 'UNASSIGNED',
          description: 'Created by Store Signal for the Brightfork Burgers sample chain.',
        }),
      });
      const project = await asUser(route`/rest/api/3/project/${created.id}`);
      const types = project.issueTypes.filter((t) => !t.subtask);
      return { projectId: String(created.id), projectKey: key, issueTypeId: pickWorkType(types).id };
    } catch (error) {
      lastError = error;
      if (error.status !== 400) throw error;
    }
  }
  throw lastError;
}

/**
 * Adds the food safety close check to every move into Done in the demo project's workflow,
 * so Jira itself enforces it from the first ticket. Returns how many moves got it.
 */
export async function addCloseCheck(projectId, issueTypeId) {
  const schemes = await asUser(route`/rest/api/3/workflowscheme/project?projectId=${projectId}`);
  const scheme = schemes.values?.[0]?.workflowScheme;
  const name = scheme?.issueTypeMappings?.[issueTypeId] ?? scheme?.defaultWorkflow;
  if (!name) return 0;
  const found = await asUser(route`/rest/api/3/workflows/search?queryString=${name}&maxResults=10`);
  const id = found.values?.find((w) => w.name === name)?.id;
  if (!id) return 0;
  const caps = await asUser(route`/rest/api/3/workflows/capabilities?workflowId=${id}`);
  const rule = caps.forgeRules?.find((r) => /food-safety-close-check$/.test(r.id));
  if (!rule) return 0;
  const read = await asUser(route`/rest/api/3/workflows?expand=values.transitions`, { method: 'POST', body: JSON.stringify({ workflowIds: [id] }) });
  const workflow = read.workflows[0];
  const ids = closeTransitions(workflow, read.statuses);
  for (const t of workflow.transitions) {
    if (ids.includes(t.id) && !t.validators?.some((v) => v.parameters?.key === rule.id)) {
      t.validators = [...(t.validators ?? []), { ruleKey: 'forge:expression-validator', parameters: { key: rule.id, config: '' } }];
    }
  }
  await asUser(route`/rest/api/3/workflows/update`, {
    method: 'POST',
    body: JSON.stringify({
      statuses: read.statuses.map(({ id: sid, name: n, statusCategory, statusReference, description }) => ({ id: sid, name: n, statusCategory, statusReference, description })),
      workflows: [{ id: workflow.id, version: workflow.version, name: workflow.name, description: workflow.description, statuses: workflow.statuses, transitions: workflow.transitions, startPointLayout: workflow.startPointLayout }],
    }),
  });
  return ids.length;
}
