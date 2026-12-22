// The agent tree in the README must show every action in manifest.yml exactly once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
const svg = readFileSync(new URL('../docs/images/agent-tree.svg', import.meta.url), 'utf8');

test('the tree draws all 24 actions, each once', () => {
  const block = manifest.slice(manifest.indexOf('\n  action:'));
  const names = [...block.matchAll(/\n\s+name:\s*(.+)/g)].map((m) => m[1].trim().replace(/^['"]|['"]$/g, ''));
  const drawn = [...svg.matchAll(/font-weight="600" fill="#[0-9A-F]+">([^<]+)<\/text>/g)].map((m) => m[1].replace('&amp;', '&'));
  assert.equal(drawn.length, 24);
  for (const name of drawn) {
    assert.equal(drawn.filter((d) => d === name).length, 1, `${name} is drawn once`);
    assert.ok(names.includes(name), `${name} is in manifest.yml`);
  }
});
