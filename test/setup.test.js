import test from 'node:test';
import assert from 'node:assert/strict';
import { createSetup } from '../src/services/setup.js';
import { memoryRepository } from './support/memory.js';

const choice = { projectId: '1', projectKey: 'QFS', issueTypeId: '2' };

test('only Jira admins can run setup', async () => {
  const setup = createSetup({ repository: memoryRepository(), isJiraAdmin: async () => false });
  await assert.rejects(setup.save(choice, 'u1'), { code: 'FORBIDDEN' });
  await assert.rejects(setup.loadSample(), { code: 'FORBIDDEN' });
});

test('setup keeps existing head office users', async () => {
  const setup = createSetup({ repository: memoryRepository(), isJiraAdmin: async () => true });
  await setup.save(choice, 'u1');
  assert.deepEqual((await setup.save(choice, 'u2')).headOffice, ['u1', 'u2']);
});

test('loading sample data twice adds nothing new', async () => {
  const repository = memoryRepository();
  const setup = createSetup({ repository, isJiraAdmin: async () => true });
  assert.equal((await setup.loadSample()).added, 120);
  await repository.update('store', 'austin', (s) => ({ ...s, open: false }));
  assert.equal((await setup.loadSample()).added, 0);
  assert.equal((await repository.get('store', 'austin')).open, false);
});

test('head office can be shared but never left empty', async () => {
  const setup = createSetup({ repository: memoryRepository(), isJiraAdmin: async () => true });
  await setup.save(choice, 'u1');
  const boss = { accountId: 'u1', isHeadOffice: true };
  await assert.rejects(setup.addHeadOffice('u2', 'Asha', { accountId: 'u2' }), { code: 'FORBIDDEN' });
  assert.deepEqual((await setup.addHeadOffice('u2', 'Asha', boss)).headOffice, ['u1', 'u2']);
  await setup.removeHeadOffice('u2', boss);
  await assert.rejects(setup.removeHeadOffice('u1', boss), { code: 'CONFLICT' });
});
