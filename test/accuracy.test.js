import test from 'node:test';
import assert from 'node:assert/strict';
import { mistakes, runAccuracy } from '../scripts/accuracy.mjs';

// The README quotes these numbers. If the rules change, update both.
test('text rules on the 50 messages', async () => {
  const r = await runAccuracy();
  assert.deepEqual([r.total, r.right, r.food.caught, r.food.total, r.unclear.held, r.wrongAction], [50, 45, 10, 11, 4, 0]);
});

test('text rules on the 20 fresh messages', async () => {
  const r = await runAccuracy({ set: 'fresh' });
  assert.deepEqual([r.total, r.right, r.food.caught, r.food.total, r.unclear.held, r.wrongAction], [20, 13, 2, 4, 2, 2]);
});

test('acting on a message that is not a store problem counts as a miss', () => {
  const done = { type: 'shortage', missing: [], storeId: 'a', itemKey: 'beef', quantity: 5 };
  assert.equal(mistakes({ type: 'unclear' }, done).length, 1);
  assert.equal(mistakes({ type: 'unclear' }, { ...done, missing: ['item'] }).length, 0);
});
