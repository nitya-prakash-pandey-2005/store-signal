// JQL: every Store Signal ticket carries its facts as an indexed issue property (jira:entityProperty).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'yaml';
import { createIncidents } from '../src/services/incidents.js';
import { createTransfers } from '../src/services/transfers.js';
import { SEARCH_FIELDS, searchFacts } from '../src/domain/search.js';
import { headOffice, testNetwork } from './support/network.js';

const sour = (storeId) => ({ storeId, category: 'food-safety', itemKey: 'beef', batch: 'PN-1', note: 'Smells sour' });
const indexed = (jira) => Object.fromEntries(jira.calls.filter(([n]) => n === 'index').map(([, key, facts]) => [key, facts]));

test('the manifest indexes exactly the facts the app saves, all as strings', () => {
  const m = yaml.parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8'));
  const [prop] = m.modules['jira:entityProperty'];
  assert.equal(prop.propertyKey, 'store-signal');
  assert.deepEqual(Object.fromEntries(prop.values.map((v) => [v.path, v.searchAlias])), SEARCH_FIELDS);
  assert.ok(prop.values.every((v) => v.type === 'string'));
  assert.deepEqual(Object.keys(searchFacts({ kind: 'problem' })), Object.keys(SEARCH_FIELDS));
});

test('a report, its incident and a request can all be found by JQL', async () => {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const first = await incidents.reportProblem(sour('bridgeport'), headOffice);
  const second = await incidents.reportProblem(sour('kenwood'), headOffice);
  const incident = await net.repository.get('incident', second.incidentId);
  const request = await transfers.report({ storeId: 'austin', itemKey: 'buns', quantity: 4 }, headOffice);
  const facts = indexed(net.jira);

  assert.equal(facts[incident.issueKey].kind, 'incident');
  assert.equal(facts[incident.issueKey].batch, 'PN-1');
  for (const r of [first, second]) {
    assert.equal(facts[r.issueKey].kind, 'problem');
    assert.equal(facts[r.issueKey].type, 'food-safety');
    assert.equal(facts[r.issueKey].incident, incident.issueKey, 'a report points to its incident');
  }
  assert.equal(facts[first.issueKey].storeId, 'bridgeport');
  assert.ok(facts[first.issueKey].store.length > 0);
  assert.deepEqual([facts[request.issueKey].kind, facts[request.issueKey].type, facts[request.issueKey].item], ['request', 'shortage', 'buns']);
});
