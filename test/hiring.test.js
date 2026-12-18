import test from 'node:test';
import assert from 'node:assert/strict';
import * as hiring from '../src/domain/hiring.js';

const { STAGE } = hiring;
const hire = (stage = STAGE.APPLIED, over = {}) => ({ id: 'h1', storeId: 'a', stage, history: [], tasks: {}, interview: null, ...over });

test('food work needs documents, food training and safety rules', () => {
  assert.deepEqual(hiring.ONBOARDING.filter((t) => t.required).map((t) => t.key), ['documents', 'food-card', 'safety']);
});

test('hired and rejected candidates are no longer open', () => {
  assert.equal(hiring.isOpen(hire()), true);
  assert.equal(hiring.isOpen(hire(STAGE.READY)), false);
  assert.equal(hiring.isOpen(hire(STAGE.CLOSED)), false);
});
