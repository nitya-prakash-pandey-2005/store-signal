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
