// Jira itself refuses to close a food safety incident until every store has confirmed the alert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canCloseInJira, sendAlert, confirmAlert, resolveIncident } from '../src/domain/alerts.js';
import { checkClose } from '../src/handlers/workflow.js';
import { memoryRepository } from './support/memory.js';

const base = { id: 'I1', issueKey: 'SIG-12', category: 'food-safety', status: 'OPEN', reportIds: ['R1', 'R2', 'R3'] };
const sent = sendAlert(base, { message: 'Stop using beef from batch BE-203.', storeIds: ['S1', 'S2', 'S3'], by: 'ho', at: 1 });

test('no alert yet: Jira says no', () => {
  const r = canCloseInJira(base);
  assert.equal(r.result, false);
  assert.match(r.errorMessage, /send the chain-wide alert/);
});

test('stores still silent: Jira says no and names them', () => {
  const one = confirmAlert(sent, { storeId: 'S1', by: 'm1', at: 2 });
  const names = { S2: 'Brightfork Bucktown', S3: 'Brightfork Evanston' };
  const r = canCloseInJira(one, (id) => names[id]);
  assert.equal(r.result, false);
  assert.match(r.errorMessage, /2 store\(s\) have not confirmed/);
  assert.match(r.errorMessage, /Bucktown, Brightfork Evanston/);
});

test('every store confirmed: Jira allows it', () => {
  let i = sent;
  for (const s of ['S1', 'S2', 'S3']) i = confirmAlert(i, { storeId: s, by: s, at: 3 });
  assert.deepEqual(canCloseInJira(i), { result: true });
});

test('the app closes its own resolved incident, and other tickets are never blocked', () => {
  let i = sent;
  for (const s of ['S1', 'S2', 'S3']) i = confirmAlert(i, { storeId: s, by: s, at: 3 });
  assert.equal(canCloseInJira(resolveIncident(i, { by: 'ho', at: 4 })).result, true);
  assert.equal(canCloseInJira({ ...base, category: 'equipment' }).result, true);
  assert.equal(canCloseInJira(null).result, true);
});

test('a store report inside the incident is held too, found by its ticket key', async () => {
  const repo = memoryRepository();
  await repo.create('incident', 'I1', sent);
  await repo.create('report', 'R2', { id: 'R2', issueKey: 'SIG-10', incidentId: 'I1' });
  await repo.create('store', 'S1', { id: 'S1', name: 'Brightfork Lincoln Park' });
  assert.equal((await checkClose(repo, 'SIG-12')).result, false);
  assert.equal((await checkClose(repo, 'SIG-10')).result, false);
  assert.match((await checkClose(repo, 'SIG-10')).errorMessage, /Brightfork Lincoln Park/);
  assert.deepEqual(await checkClose(repo, 'SIG-99'), { result: true });
});

test('the manifest registers the validator with its function', () => {
  const m = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  assert.match(m, /jira:workflowValidator:\n\s+- key: food-safety-close-check[\s\S]*?function: validate-close/);
  assert.match(m, /- key: validate-close\n\s+handler: index\.validateClose/);
  assert.match(readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), /validateClose/);
});
