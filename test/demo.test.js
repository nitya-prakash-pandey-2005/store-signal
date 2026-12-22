// The one-click demo project: a new service project, the Jira close check and the sample stores.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeTransitions, pickDemoKey, pickWorkType } from '../src/domain/demo.js';
import { createSetup } from '../src/services/setup.js';
import { memoryRepository } from './support/memory.js';

test('the demo key never takes one that is used', () => {
  assert.equal(pickDemoKey(['SIG', 'KAN']), 'BRF');
  assert.equal(pickDemoKey(['BRF', 'brf2']), 'BRF3');
});

test('an incident work type is preferred, then a request type', () => {
  assert.equal(pickWorkType([{ id: '1', name: 'Task' }, { id: '2', name: 'Submit a request or incident' }]).id, '2');
  assert.equal(pickWorkType([{ id: '1', name: 'Task' }, { id: '3', name: 'Get IT help request' }]).id, '3');
  assert.equal(pickWorkType([{ id: '1', name: 'Task' }]).id, '1');
});

test('the close check goes on every move into Done, and only there', () => {
  const statuses = [{ statusReference: 'a', statusCategory: 'TODO' }, { statusReference: 'b', statusCategory: 'IN_PROGRESS' }, { statusReference: 'c', statusCategory: 'DONE' }];
  const workflow = { transitions: [
    { id: '1', type: 'INITIAL', toStatusReference: 'a' }, { id: '2', type: 'DIRECTED', toStatusReference: 'b' },
    { id: '3', type: 'DIRECTED', toStatusReference: 'c' }, { id: '4', type: 'GLOBAL', toStatusReference: 'c' },
  ] };
  assert.deepEqual(closeTransitions(workflow, statuses), ['3', '4']);
});

test('one click: project, close check, 120 stores and the admin as head office', async () => {
  const repository = memoryRepository();
  const setup = createSetup({
    repository,
    isJiraAdmin: async () => true,
    createDemoProject: async () => ({ projectId: '100', projectKey: 'BRF', issueTypeId: '7' }),
    addCloseCheck: async (projectId, issueTypeId) => (projectId === '100' && issueTypeId === '7' ? 2 : 0),
  });
  const result = await setup.createDemo('admin-1');
  assert.deepEqual([result.projectKey, result.stores, result.closeCheck], ['BRF', 120, 2]);
  const settings = await repository.get('settings', 'main');
  assert.deepEqual([settings.projectKey, settings.issueTypeId, settings.headOffice], ['BRF', '7', ['admin-1']]);
});

test('a failed close check does not stop the demo, and only an admin can start it', async () => {
  const repository = memoryRepository();
  const setup = createSetup({
    repository, isJiraAdmin: async () => true,
    createDemoProject: async () => ({ projectId: '1', projectKey: 'BRF', issueTypeId: '2' }),
    addCloseCheck: async () => { throw new Error('no rights'); },
  });
  assert.equal((await setup.createDemo('a')).closeCheck, 0);
  const notAdmin = createSetup({ repository, isJiraAdmin: async () => false });
  await assert.rejects(notAdmin.createDemo('b'), /Only a Jira admin/);
});

test('the setup page offers the button and the manifest has the scopes it needs', () => {
  assert.match(readFileSync(new URL('../static/dashboard/src/Setup.jsx', import.meta.url), 'utf8'), /Create demo project/);
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  assert.match(m, /- manage:jira-project/);
  assert.match(m, /- manage:jira-configuration/);
  assert.match(readFileSync(new URL('../src/handlers/resolver.js', import.meta.url), 'utf8'), /define\('createDemo'/);
});
