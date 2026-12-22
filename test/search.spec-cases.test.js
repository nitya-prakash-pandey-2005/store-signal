import test from 'node:test';
import assert from 'node:assert/strict';
import { searchFacts, SEARCH_FIELDS } from '../src/domain/search.js';

const FIELDS = ['kind', 'severity', 'type', 'store', 'storeId', 'item', 'batch', 'incident'];
const CATEGORIES = ['food-safety', 'pos-it', 'payment', 'online-orders', 'equipment', 'supply', 'building', 'complaint'];
const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const STORES = [{ id: 'austin', name: 'Austin' }, { id: 'dallas', name: 'Dallas' }, { id: 'waco', name: 'Waco' }];

let n = 0;
for (const category of CATEGORIES) {
  for (const severity of SEVERITIES) {
    n += 1;
    const store = STORES[n % STORES.length];
    const batch = n % 2 ? `BE-${200 + n}` : undefined;
    const incidentKey = n % 3 ? `SIG-${n}` : undefined;
    test(`report facts for a ${severity} ${category} problem at ${store.name}${batch ? ` batch ${batch}` : ''}`, () => {
      const facts = searchFacts({ kind: 'report', severity, category, store, itemKey: 'beef', batch, incidentKey, note: 'private', reporter: 'u-1' });
      assert.deepEqual(facts, {
        kind: 'report',
        severity,
        type: category,
        store: store.name,
        storeId: store.id,
        item: 'beef',
        batch: batch ?? '',
        incident: incidentKey ?? '',
      });
      assert.deepEqual(Object.keys(facts), FIELDS);
    });
  }
}

for (const severity of SEVERITIES) {
  test(`a ${severity} request without a category is typed as a shortage`, () => {
    const facts = searchFacts({ kind: 'request', severity, store: STORES[0], itemKey: 'milk' });
    assert.equal(facts.type, 'shortage');
    assert.equal(facts.severity, severity);
    assert.equal(facts.item, 'milk');
  });
}

for (const kind of ['incident', 'report', '']) {
  test(`kind ${JSON.stringify(kind)} without a category has an empty type`, () => {
    assert.equal(searchFacts({ kind, severity: 'high' }).type, '');
  });
}

test('a request with a category keeps that category', () => {
  assert.equal(searchFacts({ kind: 'request', category: 'equipment' }).type, 'equipment');
});

test('an incident keeps its incident key and batch', () => {
  const facts = searchFacts({ kind: 'incident', severity: 'critical', category: 'food-safety', itemKey: 'chicken', batch: 'CH-12', incidentKey: 'SIG-12' });
  assert.deepEqual([facts.batch, facts.incident, facts.store, facts.storeId], ['CH-12', 'SIG-12', '', '']);
});

const EMPTY_CASES = [
  ['nothing at all', {}],
  ['null values', { kind: null, severity: null, category: null, store: null, itemKey: null, batch: null, incidentKey: null }],
  ['undefined values', { kind: undefined, severity: undefined, store: undefined }],
];
for (const [label, input] of EMPTY_CASES) {
  test(`${label} gives eight empty strings`, () => {
    assert.deepEqual(searchFacts(input), Object.fromEntries(FIELDS.map((f) => [f, ''])));
  });
}

test('a store with no name or id gives empty strings, not "undefined"', () => {
  const facts = searchFacts({ kind: 'report', store: {} });
  assert.deepEqual([facts.store, facts.storeId], ['', '']);
});

test('numbers are turned into strings so JQL = works', () => {
  const facts = searchFacts({ kind: 'report', store: { id: 7, name: 'Store 7' }, batch: 77, incidentKey: 12 });
  assert.deepEqual([facts.storeId, facts.batch, facts.incident], ['7', '77', '12']);
});

test('every value is a string', () => {
  const facts = searchFacts({ kind: 'report', severity: 'low', category: 'supply', store: STORES[1], itemKey: 'buns', batch: 'B-1', incidentKey: 'SIG-1' });
  for (const value of Object.values(facts)) assert.equal(typeof value, 'string');
});

test('unknown input fields never reach the search property', () => {
  const facts = searchFacts({ kind: 'report', description: 'secret', accountId: 'abc', email: 'x@y.z', photo: 'data:' });
  assert.deepEqual(Object.keys(facts), FIELDS);
});

test('SEARCH_FIELDS names every fact searchFacts writes', () => {
  assert.deepEqual(Object.keys(SEARCH_FIELDS), FIELDS);
});

for (const [field, jql] of Object.entries(SEARCH_FIELDS)) {
  test(`JQL name for ${field} is ${jql}`, () => {
    assert.equal(jql, `storeSignal${field[0].toUpperCase()}${field.slice(1)}`);
  });
}

test('JQL names are unique', () => {
  assert.equal(new Set(Object.values(SEARCH_FIELDS)).size, FIELDS.length);
});
