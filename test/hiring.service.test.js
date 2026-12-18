import test from 'node:test';
import assert from 'node:assert/strict';
import { createHiring } from '../src/services/hiring.js';
import { managerOf, testNetwork } from './support/network.js';

const boss = managerOf('bridgeport');
const interviewer = { accountId: 'sam', name: 'Sam' };

async function setup() {
  const net = await testNetwork();
  await net.repository.update('stock', 'bridgeport', (s) => ({ ...s, items: { ...s.items, cook: { quantity: 2, minimum: 2, reserved: 0, batch: null } } }));
  const hiring = createHiring(net.ctx);
  const hire = await hiring.start({ storeId: 'bridgeport', roleKey: 'cook', name: 'Alex Kim' }, boss);
  return { ...net, hiring, hire };
}

test('a new cook goes from candidate to team member', async () => {
  const { hiring, hire, repository, jira, ctx } = await setup();
  await hiring.interview(hire.id, { startsAt: ctx.now() + 3600_000, interviewer }, boss);
  assert.deepEqual(jira.calls.at(-1)[3], ['sam']);
  await hiring.decide(hire.id, true, boss);
  await assert.rejects(hiring.complete(hire.id, boss), { code: 'CONFLICT' });
  for (const key of ['documents', 'food-card', 'safety']) await hiring.completeTask(hire.id, key, boss);
  await hiring.complete(hire.id, boss);
  assert.equal((await repository.get('stock', 'bridgeport')).items.cook.quantity, 3);
  assert.equal(jira.calls.at(-1)[0], 'close');
});

test('other managers cannot see or change a candidate', async () => {
  const { hiring, hire } = await setup();
  await assert.rejects(hiring.decide(hire.id, false, managerOf('austin')), { code: 'FORBIDDEN' });
});

test('only staff roles can be hired', async () => {
  const { hiring } = await setup();
  await assert.rejects(hiring.start({ storeId: 'bridgeport', roleKey: 'fryer', name: 'A' }, boss), /Choose a role/);
  await assert.rejects(hiring.start({ storeId: 'bridgeport', roleKey: 'cook', name: ' ' }, boss), /name/);
});
