// Boundary tests for src/domain/demo.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { closeTransitions, pickDemoKey, pickWorkType } from '../src/domain/demo.js';

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `BRF${from + i}`);

test('pickDemoKey tries BRF, then BRF2 (never BRF1), up to BRF99', () => {
  assert.equal(pickDemoKey([]), 'BRF');
  assert.equal(pickDemoKey(['brf']), 'BRF2');
  assert.equal(pickDemoKey(['BRF', 'BRF2']), 'BRF3');
  assert.equal(pickDemoKey(['BRF', ...range(2, 98)]), 'BRF99');
});

test('pickDemoKey gives up after BRF99 instead of trying BRF100', () => {
  assert.throws(() => pickDemoKey(['BRF', ...range(2, 99)]), /No free project key/);
});

test('pickWorkType prefers incident, then request, then the first type', () => {
  assert.equal(pickWorkType([{ name: 'Task' }, { name: 'Service request' }, { name: 'Incident' }]).name, 'Incident');
  assert.equal(pickWorkType([{ name: 'Task' }, { name: 'Service request' }]).name, 'Service request');
  assert.equal(pickWorkType([{ name: 'Task' }, { name: 'Bug' }]).name, 'Task');
});

test('closeTransitions keeps only non-initial moves into a Done status', () => {
  const statuses = [{ statusReference: 's1', statusCategory: 'TODO' }, { statusReference: 's2', statusCategory: 'DONE' }];
  const workflow = { transitions: [
    { id: 'a', type: 'INITIAL', toStatusReference: 's2' },
    { id: 'b', type: 'DIRECTED', toStatusReference: 's2' },
    { id: 'c', type: 'DIRECTED', toStatusReference: 's1' },
    { id: 'd', type: 'GLOBAL', toStatusReference: 's2' },
  ] };
  assert.deepEqual(closeTransitions(workflow, statuses), ['b', 'd']);
});
