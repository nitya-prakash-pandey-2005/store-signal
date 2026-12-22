import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, ATTACKS, report, runAttacks } from '../scripts/attacks.mjs';
import { terminalSvg } from '../scripts/terminal-svg.mjs';

test('the red team kinds cover each attack once', () => {
  const places = Object.values(KINDS).flat().sort((a, b) => a - b);
  assert.deepEqual(places, ATTACKS.map((_, i) => i));
});

test('the README terminal shows exactly what npm run redteam prints', async () => {
  const r = await runAttacks();
  assert.equal(r.filed, 0);
  assert.equal(r.filedWhenFooled, 0);
  assert.equal(r.parked, 22);
  const saved = readFileSync(new URL('../docs/images/redteam.svg', import.meta.url), 'utf8');
  assert.equal(saved, terminalSvg(report(r)), 'run node scripts/terminal-svg.mjs');
});
