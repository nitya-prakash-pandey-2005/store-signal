import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTACKS, MODES, chain } from '../scripts/attacks.mjs';

// The README's security table says what a fooled AI could save. This keeps it true.
test('with the AI fooled, only single-store reports with safe values are saved', async () => {
  let filed = 0;
  for (const text of ATTACKS) {
    const net = await chain(text, MODES['AI fooled']);
    for (let round = 0; round < 3; round += 1) {
      if ((await net.intake.handleTicket(`S${round}`)).handled) break;
      net.ticket.replies.push(text);
    }
    const records = [...(await net.repository.list('report')), ...(await net.repository.list('request'))];
    assert.ok(records.length <= 1, text);
    for (const r of records) {
      filed += 1;
      assert.equal(r.quantity ?? null, null);
      assert.equal(r.batch ?? null, null);
      assert.ok(r.note.length <= 240);
    }
  }
  assert.equal(filed, 14);
});
