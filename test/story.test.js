import test from 'node:test';
import assert from 'node:assert/strict';
import { runStory } from '../scripts/story.mjs';

// These are the numbers in the README's "Measured" section. If a rule changes,
// this test fails until the README is updated too.
test('the README beef story matches what the services do on the sample chain', async () => {
  const r = await runStory();
  assert.equal(r.stores, 120);
  assert.equal(r.withBatch, 34);
  assert.deepEqual(r.first, { severity: 'critical', incident: false });
  assert.deepEqual(r.second, { severity: 'critical', incident: true, stores: 2 });
  assert.deepEqual(r.replacement, {
    donor: 'Old Town', quantity: 6, distance: '1.1 miles',
    skipped: { count: 37, reasons: { 'safety-hold': 33, 'no-spare': 4 } },
  });
  assert.deepEqual(r.lateSecond, { incident: false });
  assert.deepEqual(r.payment, [false, false, true]);
});
