import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const manifest = read('manifest.yml');

test('every function in the manifest is exported', () => {
  const index = read('src/index.js');
  const handlers = [...manifest.matchAll(/handler: index\.(\w+)/g)].map((m) => m[1]);
  assert.equal(handlers.length, 13);
  for (const name of handlers) assert.match(index, new RegExp(`\\b${name}\\b`));
});

test('the dashboard only calls endpoints that exist', () => {
  const resolver = read('src/handlers/resolver.js');
  const files = ['App', 'Requests', 'Incidents', 'StorePanel', 'Setup', 'Settings', 'PersonPicker', 'Queue', 'Stores', 'Hiring', 'QuickReport'].map((f) => read(`static/dashboard/src/${f}.jsx`)).join('\n');
  const used = [...files.matchAll(/(?:run|call|act|submit|change)\('(\w+)'/g)].map((m) => m[1]);
  assert.ok(used.length > 10);
  for (const name of new Set(used)) assert.match(resolver, new RegExp(`'${name}'`));
});

test('only queue and timer functions ask for more time', () => {
  const blocks = manifest.split(/\n {2}function:\n/)[1].split(/\n(?=\S)/)[0].split(/\n(?= {4}- key:)/);
  const slow = blocks.filter((b) => b.includes('timeoutSeconds')).map((b) => b.match(/key: ([\w-]+)/)[1]);
  const before = manifest.split(/\n {2}function:\n/)[0];
  const allowed = ['consumer', 'scheduledTrigger'].flatMap((m) =>
    [...before.split(new RegExp(`\\n {2}${m}:\\n`))[1].split(/\n {2}\S/)[0].matchAll(/function: ([\w-]+)/g)].map((x) => x[1]),
  );
  assert.deepEqual(slow.sort(), allowed.sort());
});
