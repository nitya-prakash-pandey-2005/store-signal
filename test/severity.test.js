import test from 'node:test';
import assert from 'node:assert/strict';
import * as severity from '../src/domain/severity.js';

test('more serious levels have shorter targets', () => {
  const targets = severity.LEVELS.map((level) => severity.SEVERITY[level].target);
  assert.deepEqual(targets, [...targets].sort((a, b) => a - b));
});

test('raising stops at critical', () => {
  assert.equal(severity.raise('low'), 'medium');
  assert.equal(severity.raise('critical'), 'critical');
});

test('an empty shelf is more serious than a low one', () => {
  assert.equal(severity.shortageSeverity({ quantity: 0, minimum: 5 }), 'high');
  assert.equal(severity.shortageSeverity({ quantity: 2, minimum: 5 }), 'medium');
  assert.equal(severity.shortageSeverity({ quantity: 9, minimum: 5 }), 'low');
  assert.equal(severity.shortageSeverity({ quantity: 9, minimum: 5 }, true), 'critical');
  assert.equal(severity.shortageSeverity(undefined), 'high');
});

test('escalation raises the level', () => {
  assert.equal(severity.currentSeverity({ status: 'ESCALATED', severity: 'medium' }), 'high');
  assert.equal(severity.currentSeverity({ status: 'OPEN', severity: 'medium' }), 'medium');
});
