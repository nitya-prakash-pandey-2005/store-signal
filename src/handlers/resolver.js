import Resolver from '@forge/resolver';
import { isJiraAdmin, listIssueTypes, listProjects } from '../adapters/jira.js';
import { actorFor, directory, findSettings, incidents, repository, transfers } from '../container.js';
import { DomainError } from '../domain/errors.js';
import { createSetup } from '../services/setup.js';

const resolver = new Resolver();
const setup = createSetup({ repository, isJiraAdmin });

const define = (name, run) =>
  resolver.define(name, async ({ payload = {}, context }) => {
    try {
      return { ok: true, data: await run(payload, context) };
    } catch (error) {
      if (error instanceof DomainError) return { ok: false, message: error.message };
      console.error(`${name} failed`, error);
      return { ok: false, message: 'Something went wrong. Please try again.' };
    }
  });

define('getSetup', async () => {
  const settings = await findSettings();
  const isAdmin = await isJiraAdmin();
  return { ready: Boolean(settings), projectKey: settings?.projectKey ?? null, isAdmin, projects: isAdmin && !settings ? await listProjects() : [] };
});
define('getIssueTypes', ({ projectId }) => listIssueTypes(projectId));
define('saveSetup', (choice, { accountId }) => setup.save(choice, accountId));
define('loadSample', () => setup.loadSample());

export const handler = resolver.getDefinitions();
