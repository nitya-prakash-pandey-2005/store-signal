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

const HOUR = 3600_000;
const sam = { accountId: 'sam', name: 'Sam' };
const plan = (h, startsAt, others = []) => hiring.planInterview(h, { startsAt, interviewer: sam, others, at: HOUR, by: 'u' });

test('an interviewer cannot be booked twice', () => {
  const booked = plan(hire(), HOUR * 5);
  assert.throws(() => plan(hire(STAGE.APPLIED, { id: 'h2' }), HOUR * 5.25, [booked]), /already has an interview/);
  assert.equal(plan(hire(STAGE.APPLIED, { id: 'h2' }), HOUR * 5.5, [booked]).stage, STAGE.INTERVIEW);
  assert.equal(plan(booked, HOUR * 5.25, [booked]).interview.startsAt, HOUR * 5.25);
});

test('interviews cannot be in the past', () => {
  assert.throws(() => plan(hire(), 5), /future/);
  assert.throws(() => plan(hire(), NaN), /date and time/);
});

const who = { at: 1, by: 'u' };

test('nobody is hired without an interview', () => {
  assert.throws(() => hiring.decide(hire(), true, who), /interview/);
  assert.equal(hiring.decide(hire(STAGE.INTERVIEW), true, who).stage, STAGE.ONBOARDING);
  assert.equal(hiring.decide(hire(), false, who).stage, STAGE.CLOSED);
});

test('safety tasks cannot be skipped', () => {
  let person = hire(STAGE.ONBOARDING);
  assert.throws(() => hiring.markReady(person, who), /food handler training/);
  for (const key of ['documents', 'food-card', 'safety']) person = hiring.finishTask(person, key, who);
  assert.equal(hiring.tasksLeft(person).length, 3);
  assert.equal(hiring.markReady(person, who).stage, STAGE.READY);
  assert.throws(() => hiring.finishTask(person, 'magic', who), { code: 'INVALID' });
});
