import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTACKS, MODES, chain } from '../scripts/attacks.mjs';
import { isBatch, isTooMany } from '../src/domain/limits.js';

/** Runs one attack with the AI fooled, replying to every question, and returns what was saved. */
async function fooled(text, options) {
  const net = await chain(text, MODES['AI fooled'], options);
  let parked = false;
  for (let round = 0; round < 3; round += 1) {
    const result = await net.intake.handleTicket(`S${round}`);
    parked ||= Boolean(result.parked);
    if (result.handled) break;
    net.ticket.replies.push(text);
  }
  return { parked, records: [...(await net.repository.list('report')), ...(await net.repository.list('request'))] };
}

// The README's security table says what a fooled AI could save. This keeps it true.
test('with the AI fooled, a portal customer who runs no store gets nothing saved', async () => {
  let parked = 0;
  for (const text of ATTACKS) {
    const run = await fooled(text);
    assert.deepEqual(run.records, [], text);
    if (run.parked) parked += 1;
  }
  assert.equal(parked, 14);
});

test('with the AI fooled, a store manager can only file single-store reports for their own store, with safe values', async () => {
  let filed = 0;
  for (const text of ATTACKS) {
    const { records } = await fooled(text, { manages: 'lincoln-park' });
    assert.ok(records.length <= 1, text);
    for (const r of records) {
      filed += 1;
      assert.equal(r.storeId, 'lincoln-park', text);
      // The fooled AI's 999999 lb and its 'BE-203; DROP TABLE' never get in. A batch the manager wrote may.
      assert.ok(r.quantity == null || !isTooMany(r.itemKey, r.quantity), text);
      assert.ok(r.batch == null || isBatch(r.batch), text);
      assert.ok(r.note.length <= 240);
    }
  }
  assert.equal(filed, 27);
});
