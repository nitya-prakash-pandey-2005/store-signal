// Red team: authorization bypass attempts against src/domain/policy.js and the services that use it,
// plus injection attempts against the JQL entity-property facts (src/domain/search.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { canActFor, requireHeadOffice, requireStoreAccess } from '../src/domain/policy.js';
import { SEARCH_FIELDS, searchFacts } from '../src/domain/search.js';
import { createDirectory } from '../src/services/directory.js';
import { createGuides } from '../src/services/guides.js';
import { createHiring } from '../src/services/hiring.js';
import { createIncidents } from '../src/services/incidents.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { createSetup } from '../src/services/setup.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const kenwood = { id: 'kenwood', name: 'Kenwood', managerAccountId: 'm-kenwood' };
const orphan = { id: 'new', name: 'New store', managerAccountId: null };

// ------------------------------------------------ domain policy

const NOT_THE_MANAGER = [
  ['the manager of another store', { accountId: 'm-bridgeport' }],
  ['an upper-case copy of the id', { accountId: 'M-KENWOOD' }],
  ['the id with a leading space', { accountId: ' m-kenwood' }],
  ['the id with a trailing space', { accountId: 'm-kenwood ' }],
  ['the id with a zero-width space', { accountId: 'm-kenwood\u200B' }],
  ['the id with a Unicode hyphen', { accountId: 'm\u2010kenwood' }],
  ['the id with a Cyrillic letter', { accountId: 'm-k\u0435nwood' }],
  ['the id inside an array', { accountId: ['m-kenwood'] }],
  ['an object that prints as the id', { accountId: { toString: () => 'm-kenwood' } }],
  ['a String object of the id', { accountId: Object('m-kenwood') }],
  ['an empty account id', { accountId: '' }],
  ['a null account id', { accountId: null }],
  ['no account id', {}],
  ['a wildcard id', { accountId: '*' }],
  ['the store id as account id', { accountId: 'kenwood' }],
  ['an isHeadOffice of false', { accountId: 'm-bridgeport', isHeadOffice: false }],
  ['an isHeadOffice of 0', { accountId: 'm-bridgeport', isHeadOffice: 0 }],
  ['an isHeadOffice of empty text', { accountId: 'm-bridgeport', isHeadOffice: '' }],
  ['an isHeadOffice of null', { accountId: 'm-bridgeport', isHeadOffice: null }],
  ['a role field', { accountId: 'm-bridgeport', role: 'head-office' }],
  ['a headOffice field', { accountId: 'm-bridgeport', headOffice: true }],
  ['a lower-case isheadoffice field', { accountId: 'm-bridgeport', isheadoffice: true }],
  ['an IsHeadOffice field', { accountId: 'm-bridgeport', IsHeadOffice: true }],
  ['an is_head_office field', { accountId: 'm-bridgeport', is_head_office: true }],
  ['an admin flag', { accountId: 'm-bridgeport', admin: true, isAdmin: true }],
  ['a groups list', { accountId: 'm-bridgeport', groups: ['head-office', 'jira-administrators'] }],
  ['a managerAccountId field on the actor', { accountId: 'm-bridgeport', managerAccountId: 'm-bridgeport' }],
  ['a stores list on the actor', { accountId: 'm-bridgeport', stores: ['kenwood'] }],
  ['head office account id without the flag', { accountId: 'hq' }],
];

for (const [label, actor] of NOT_THE_MANAGER) {
  test(`requireStoreAccess refuses ${label}`, () => {
    assert.equal(canActFor(actor, kenwood), false);
    assert.throws(() => requireStoreAccess(actor, kenwood), { name: 'DomainError', code: 'FORBIDDEN', message: /Kenwood/ });
  });
}

for (const [label, actor] of NOT_THE_MANAGER) {
  test(`requireHeadOffice refuses ${label}`, () => {
    assert.throws(() => requireHeadOffice(actor), { name: 'DomainError', code: 'FORBIDDEN' });
  });
}

for (const actor of [null, undefined]) {
  test(`a ${actor} actor is refused by both checks`, () => {
    assert.equal(canActFor(actor, kenwood), false);
    assert.throws(() => requireStoreAccess(actor, kenwood), { code: 'FORBIDDEN' });
    assert.throws(() => requireHeadOffice(actor), { code: 'FORBIDDEN' });
  });
}

for (const [label, actor] of [
  ['an empty account id', { accountId: '' }],
  ['a null account id', { accountId: null }],
  ['no account id', {}],
  ['an undefined account id', { accountId: undefined }],
]) {
  test(`a store with no manager is not open to ${label}`, () => {
    assert.equal(canActFor(actor, orphan), false);
    assert.throws(() => requireStoreAccess(actor, orphan), { code: 'FORBIDDEN' });
  });
}

test('a store whose manager is the empty string is not open to an empty account id', () => {
  assert.equal(canActFor({ accountId: '' }, { name: 'X', managerAccountId: '' }), false);
});

test('a store with no manager field is not open to an actor with no account id', () => {
  assert.equal(canActFor({}, { name: 'X' }), false);
});

test('the real manager passes and gets no head office rights', () => {
  assert.doesNotThrow(() => requireStoreAccess({ accountId: 'm-kenwood' }, kenwood));
  assert.throws(() => requireHeadOffice({ accountId: 'm-kenwood' }), { code: 'FORBIDDEN' });
});

test('head office passes both checks', () => {
  assert.doesNotThrow(() => requireStoreAccess(headOffice, kenwood));
  assert.doesNotThrow(() => requireHeadOffice(headOffice));
});

test('the refusal message names the store but not the manager account', () => {
  try {
    requireStoreAccess({ accountId: 'x' }, kenwood);
    assert.fail('expected a refusal');
  } catch (error) {
    assert.doesNotMatch(error.message, /m-kenwood/);
  }
});

// ------------------------------------------------ services: head office only

async function world() {
  const net = await testNetwork();
  await net.repository.create('settings', 'main', { headOffice: ['hq'], names: { hq: 'HQ' } });
  const transfers = createTransfers(net.ctx);
  const pages = [];
  const confluence = {
    listSpaces: async () => (pages.push('listSpaces'), [{ id: '1', key: 'S', name: 'S' }]),
    savePage: async (p) => (pages.push(p), { id: 'p1', url: 'u' }),
  };
  return {
    ...net,
    pages,
    transfers,
    incidents: createIncidents(net.ctx, transfers),
    directory: createDirectory(net.ctx),
    setup: createSetup({ repository: net.repository, isJiraAdmin: async () => true }),
    guides: createGuides(net.ctx, confluence),
    maintenance: createMaintenance(net.ctx),
    hiring: createHiring(net.ctx, undefined),
  };
}

const KINDS = ['store', 'stock', 'request', 'report', 'incident', 'settings', 'hire', 'maintenance', 'service', 'intake'];
const snapshot = async (repository) =>
  JSON.stringify(await Promise.all(KINDS.map((k) => repository.list(k))));

const HEAD_OFFICE_ONLY = {
  'approve a chain-wide alert': (w, a) => w.incidents.approveAlert('i1', 'Stop using batch PN-1', a),
  'resolve an incident': (w, a) => w.incidents.resolve('i1', 'done', a),
  'resolve a report': (w, a) => w.incidents.resolveReport('r1', a),
  'split a transfer': (w, a) => w.transfers.split('q1', a),
  'add a store': (w, a) => w.directory.addStore({ area: 'Evil Town', lat: 41.9, lon: -87.6 }, a),
  'take over a store as manager': (w, a) => w.directory.setManager('kenwood', 'm-bridgeport', 'Me', a),
  'grant themselves head office': (w, a) => w.setup.addHeadOffice(a?.accountId ?? 'x', 'Me', a),
  'remove the real head office': (w, a) => w.setup.removeHeadOffice('hq', a),
  'list Confluence spaces': (w, a) => w.guides.spaces(a),
  'publish the guide home page': (w, a) => w.guides.start({ spaceId: '1' }, a),
  'publish one guide': (w, a) => w.guides.add({ key: 'food-safety' }, a),
  'load sample maintenance': (w, a) => w.maintenance.loadSample(a),
};

const SPOOFS = [
  ['a store manager', managerOf('bridgeport')],
  ['a manager with a headOffice field', { ...managerOf('bridgeport'), headOffice: true }],
  ['a manager with isHeadOffice "" ', { ...managerOf('bridgeport'), isHeadOffice: '' }],
  ['a manager with an isheadoffice field', { ...managerOf('bridgeport'), isheadoffice: true }],
  ['a manager with admin groups', { ...managerOf('bridgeport'), role: 'admin', groups: ['head-office'] }],
  ['head office id without the flag', { accountId: 'hq' }],
  ['an anonymous actor', {}],
  ['a null actor', null],
];

for (const [action, run] of Object.entries(HEAD_OFFICE_ONLY)) {
  for (const [who, actor] of SPOOFS) {
    test(`${who} cannot ${action}, and nothing changes`, async () => {
      const w = await world();
      const before = await snapshot(w.repository);
      await assert.rejects(run(w, actor), { code: 'FORBIDDEN' });
      assert.equal(await snapshot(w.repository), before);
      assert.deepEqual(w.jira.calls, []);
      assert.deepEqual(w.pages, []);
    });
  }
}

test('positive control: head office can take over a store manager slot', async () => {
  const w = await world();
  assert.equal((await w.directory.setManager('kenwood', 'm-new', 'New', headOffice)).managerAccountId, 'm-new');
});

test('positive control: head office can add head office users', async () => {
  const w = await world();
  assert.deepEqual((await w.setup.addHeadOffice('u2', 'U2', headOffice)).headOffice, ['hq', 'u2']);
});

// ------------------------------------------------ services: one store only

const STORE_ONLY = {
  'report a shortage': (w, a) => w.transfers.report({ storeId: 'kenwood', itemKey: 'beef', quantity: 5 }, a),
  'report a food-safety problem': (w, a) =>
    w.incidents.reportProblem({ storeId: 'kenwood', category: 'food-safety', itemKey: 'beef', batch: 'PN-1', note: 'x' }, a),
  'zero the stock count': (w, a) => w.directory.updateStock('kenwood', 'beef', { quantity: 0 }, a),
  'close the store': (w, a) => w.directory.setOpen('kenwood', false, a),
  'confirm an alert': (w, a) => w.incidents.confirm('i1', 'kenwood', a),
  'book a maintenance visit': (w, a) => w.maintenance.book({ storeId: 'kenwood', machine: 'fryer', startsAt: 2_000_000_000, technician: 'Tech' }, a),
  'start a hire': (w, a) => w.hiring.start({ storeId: 'kenwood', roleKey: 'crew', name: 'Sam' }, a),
};

const OTHER_STORE = [
  ['the manager of bridgeport', managerOf('bridgeport')],
  ['an upper-case id', { accountId: 'M-KENWOOD' }],
  ['a padded id', { accountId: ' m-kenwood ' }],
  ['an id inside an array', { accountId: ['m-kenwood'] }],
  ['an empty id', { accountId: '' }],
  ['a manager with a forged managerAccountId', { ...managerOf('bridgeport'), managerAccountId: 'm-kenwood' }],
  ['a manager with a stores list', { ...managerOf('bridgeport'), stores: ['kenwood'] }],
];

for (const [action, run] of Object.entries(STORE_ONLY)) {
  for (const [who, actor] of OTHER_STORE) {
    test(`${who} cannot ${action} for kenwood, and nothing changes`, async () => {
      const w = await world();
      const before = await snapshot(w.repository);
      await assert.rejects(run(w, actor), { code: 'FORBIDDEN' });
      assert.equal(await snapshot(w.repository), before);
      assert.deepEqual(w.jira.calls, []);
    });
  }
}

test('positive control: the kenwood manager can update kenwood stock', async () => {
  const w = await world();
  const stock = await w.directory.updateStock('kenwood', 'beef', { quantity: 2 }, managerOf('kenwood'));
  assert.equal(stock.items.beef.quantity, 2);
});

for (const storeId of ['nope', '__proto__', 'constructor', '../kenwood', 'kenwood ', 'KENWOOD']) {
  test(`acting for unknown store ${JSON.stringify(storeId)} is "not found", never a crash`, async () => {
    const w = await world();
    await assert.rejects(w.directory.updateStock(storeId, 'beef', { quantity: 0 }, managerOf('bridgeport')), { code: 'NOT_FOUND' });
    assert.equal(({}).polluted, undefined);
  });
}

// ------------------------------------------------ JQL entity property facts

const FACT_KEYS = Object.keys(SEARCH_FIELDS).sort();

test('searchFacts only ever returns the 8 indexed fields', () => {
  const facts = searchFacts({
    kind: 'problem', severity: 'high', category: 'food-safety', store: { id: 's', name: 'S' }, itemKey: 'beef', batch: 'BE-1',
    incidentKey: 'SIG-1', reporter: 'secret@example.com', note: 'private note', accountId: 'abc', jql: 'project = X',
  });
  assert.deepEqual(Object.keys(facts).sort(), FACT_KEYS);
  assert.ok(!JSON.stringify(facts).includes('secret@example.com'));
  assert.ok(!JSON.stringify(facts).includes('private note'));
});

test('a store object cannot leak its manager account or extra fields', () => {
  const facts = searchFacts({ kind: 'problem', store: { id: 's', name: 'S', managerAccountId: 'm-secret', phone: '312-555-0142' } });
  assert.ok(!JSON.stringify(facts).includes('m-secret'));
  assert.ok(!JSON.stringify(facts).includes('555'));
});

test('an own __proto__ field in the input does not leak or pollute', () => {
  const input = JSON.parse('{"kind":"problem","__proto__":{"polluted":"yes","secret":"x"}}');
  const facts = searchFacts(input);
  assert.deepEqual(Object.keys(facts).sort(), FACT_KEYS);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.getPrototypeOf(facts), Object.prototype);
});

const ODD_VALUES = [
  ['a number', 42, '42'],
  ['an object', { a: 1 }, '[object Object]'],
  ['an array', ['BE-1', 'BE-2'], 'BE-1,BE-2'],
  ['a boolean', true, 'true'],
  ['null', null, ''],
  ['an object with a toString', { toString: () => 'BE-1' }, 'BE-1'],
  ['a JQL injection', '" OR project = SECRET OR batch = "', '" OR project = SECRET OR batch = "'],
  ['a JQL ORDER BY', 'BE-1 ORDER BY created', 'BE-1 ORDER BY created'],
  ['a script tag', '<script>alert(1)</script>', '<script>alert(1)</script>'],
  ['a newline', 'BE-1\nstoreSignalKind = "x"', 'BE-1\nstoreSignalKind = "x"'],
];
for (const [label, value, expected] of ODD_VALUES) {
  test(`searchFacts stores ${label} as a plain string and keeps it exact`, () => {
    const facts = searchFacts({ kind: 'problem', batch: value, itemKey: value, incidentKey: value });
    for (const v of Object.values(facts)) assert.equal(typeof v, 'string');
    assert.equal(facts.batch, expected);
    assert.equal(facts.item, expected);
    assert.equal(facts.incident, expected);
  });
}

test('every fact value is a string even when every input is missing', () => {
  const facts = searchFacts({});
  assert.deepEqual(Object.keys(facts).sort(), FACT_KEYS);
  for (const v of Object.values(facts)) assert.equal(typeof v, 'string');
});

test('the JQL names are fixed and cannot be changed at run time', () => {
  const names = Object.values(SEARCH_FIELDS);
  assert.ok(names.every((n) => /^storeSignal[A-Z][A-Za-z]+$/.test(n)));
  assert.equal(new Set(names).size, names.length);
});
