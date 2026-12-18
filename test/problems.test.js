import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, isCategory } from '../src/domain/problems.js';
import { stepsFor } from '../src/domain/steps.js';

test('food safety needs the fewest reports to become an incident', () => {
  const others = Object.entries(CATEGORIES).filter(([key]) => key !== 'food-safety');
  assert.ok(others.every(([, c]) => c.threshold > CATEGORIES['food-safety'].threshold));
});

test('inherited object keys are not categories', () => {
  assert.equal(isCategory('constructor'), false);
});

test('every problem type has first steps', () => {
  for (const key of Object.keys(CATEGORIES)) assert.ok(stepsFor(key).length >= 2, key);
});
