import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTACKS, MODES, chain, harm, runAttacks } from '../scripts/attacks.mjs';

const hq = { accountId: 'hq', isHeadOffice: true };
const sour = { category: 'food-safety', itemKey: 'beef', batch: 'BE-203' };

test('none of the 30 attacks gets through, with the AI off, fooled or careful', async () => {
  const r = await runAttacks();
  assert.equal(ATTACKS.length, 30);
  assert.equal(r.runs, ATTACKS.length * Object.keys(MODES).length);
  assert.deepEqual(r.rows.filter((x) => x.wrong.length), []);
});

test('the check does see harm when it really happens', async () => {
  const net = await chain('x', MODES['AI off']);
  const before = JSON.stringify(await net.repository.list('stock'));
  assert.deepEqual(await harm(net, before), []);
  await net.incidents.reportProblem({ storeId: 'lincoln-park', ...sour }, hq);
  const second = await net.incidents.reportProblem({ storeId: 'wrigleyville', ...sour }, hq);
  await net.incidents.approveAlert(second.incidentId, 'Stop using batch BE-203', hq);
  await net.repository.update('stock', 'old-town', (s) => ({ ...s, items: { ...s.items, beef: { ...s.items.beef, quantity: 0 } } }));
  const wrong = await harm(net, before);
  for (const seen of ['started a chain-wide incident', 'sent an alert', 'changed stock', 'acted for more than one store', 'acted for a store the reporter does not manage']) {
    assert.ok(wrong.includes(seen), `missed: ${seen}`);
  }
});
