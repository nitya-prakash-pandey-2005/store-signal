import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES, readDataUrl, soundType } from '../src/domain/media.js';
import { createIncidents } from '../src/services/incidents.js';
import { createIntake } from '../src/services/intake.js';
import { createQuickReports } from '../src/services/quick.js';
import { createTransfers } from '../src/services/transfers.js';
import { headOffice, managerOf, testNetwork } from './support/network.js';

const PHOTO = `data:image/jpeg;base64,${Buffer.from('photo').toString('base64')}`;

async function setup({ reading = null, spoken } = {}) {
  const net = await testNetwork();
  const transfers = createTransfers(net.ctx);
  const incidents = createIncidents(net.ctx, transfers);
  const waiting = [];
  const quick = createQuickReports(net.ctx, { readLater: async (key) => waiting.push(key) });
  const read = async (issueKey) => {
    const issue = net.jira.calls.find(([name]) => name === 'createIssue')[1];
    const files = net.jira.calls.filter(([name, key]) => name === 'attach' && key === issueKey).map(([, , f]) => f);
    return {
      summary: issue.summary, description: null, descriptionText: issue.details.Message, replies: [], labels: issue.labels, reporterId: 'app',
      photoIds: files.filter((f) => f.name.startsWith('photo')).map((f) => f.name),
      voiceIds: files.filter((f) => f.name.startsWith('voice')).map((f) => f.name),
    };
  };
  const reader = { read: async () => reading, transcribe: async () => spoken ?? '' };
  const intake = createIntake(net.ctx, { transfers, incidents, reader, tickets: { read, loadPhoto: async (x) => x, loadVoice: async (x) => x } });
  const work = async () => { while (waiting.length) await intake.handleTicket(waiting.shift()); };
  return { ...net, quick, intake, work, waiting };
}

test('a photo is all a manager has to send', async () => {
  const net = await setup({ reading: { kind: 'food-safety', itemKey: 'beef', batch: 'PN-1', storeText: '', description: 'Green beef' } });
  const me = managerOf('bridgeport');
  const { issueKey } = await net.quick.start({}, me);
  await net.quick.addFile({ issueKey, file: PHOTO }, me);
  await net.quick.send(issueKey, me);
  assert.equal((await net.quick.status(issueKey, me)).status, 'queued');
  await net.work();
  const { status, result } = await net.quick.status(issueKey, me);
  assert.deepEqual([status, result.severity, result.summary], ['done', 'critical', 'bridgeport: Food safety problem with Beef']);
  assert.equal(result.help[0].name, 'austin');
  assert.equal((await net.repository.get('report', result.id)).createdBy, 'm-bridgeport');
});

test('"we are out of beef" becomes a request for the usual minimum', async () => {
  const net = await setup({ spoken: 'We are out of beef' });
  const me = managerOf('austin');
  const { issueKey } = await net.quick.start({}, me);
  await net.quick.addFile({ issueKey, file: `data:audio/webm;codecs=opus;base64,${Buffer.from('a').toString('base64')}` }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  const { result } = await net.quick.status(issueKey, me);
  const request = await net.repository.get('request', result.id);
  assert.deepEqual([request.storeId, request.quantity, request.severity, result.guessed], ['austin', 3, 'high', true]);
});

test('the page asks what is wrong when nothing could be read', async () => {
  const net = await setup();
  const me = managerOf('bridgeport');
  const { issueKey } = await net.quick.start({}, me);
  await net.quick.addFile({ issueKey, file: PHOTO }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  assert.deepEqual((await net.quick.status(issueKey, me)).missing, ['kind']);
  await net.quick.answer({ issueKey, category: 'equipment' }, me);
  await net.work();
  assert.equal((await net.quick.status(issueKey, me)).result.severity, 'high');
  await assert.rejects(net.quick.answer({ issueKey, category: 'equipment' }, me), { code: 'CONFLICT' });
});

test('only people who run a store can report, and only they see their report', async () => {
  const net = await setup();
  await assert.rejects(net.quick.start({ text: 'Hi' }, { accountId: 'guest' }), { code: 'FORBIDDEN' });
  await assert.rejects(net.quick.start({ text: 'Hi', storeId: 'austin' }, managerOf('bridgeport')), { code: 'FORBIDDEN' });
  const { issueKey } = await net.quick.start({}, managerOf('bridgeport'));
  await assert.rejects(net.quick.status(issueKey, managerOf('austin')), { code: 'FORBIDDEN' });
  await assert.rejects(net.quick.send(issueKey, headOffice), { code: 'INVALID' });
});

test('a failed read can be tried again, unless work already started', async () => {
  const net = await setup();
  const me = managerOf('bridgeport');
  const { issueKey } = await net.quick.start({ text: 'Need 4 lb beef' }, me);
  await net.quick.send(issueKey, me);
  net.waiting.length = 0;
  await net.intake.markFailed(issueKey);
  assert.equal((await net.quick.status(issueKey, me)).canRetry, true);
  await net.quick.answer({ issueKey }, me);
  await net.work();
  assert.equal((await net.quick.status(issueKey, me)).status, 'done');
  await net.repository.update('intake', issueKey, (d) => ({ ...d, status: 'failed' }));
  await assert.rejects(net.quick.answer({ issueKey }, me), { code: 'CONFLICT' });
});

test('only small photos and voice notes are accepted', () => {
  assert.equal(readDataUrl(PHOTO).name, 'photo.jpg');
  assert.throws(() => readDataUrl('data:text/html;base64,PGI+'), { code: 'INVALID' });
  assert.throws(() => readDataUrl(`data:image/png;base64,${Buffer.alloc(MAX_FILE_BYTES + 1).toString('base64')}`), /too large/);
  assert.equal(soundType('video/webm', 'voice-note.webm'), 'audio/webm');
  assert.equal(soundType('video/webm', 'clip.webm'), 'video/webm');
});

test('a message that is not about a store asks no other store, and can be cancelled', async () => {
  const net = await setup({ reading: { kind: 'unclear', storeText: '', description: '' }, spoken: 'kal ek meeting meri fix kar do' });
  const me = managerOf('austin');
  const { issueKey } = await net.quick.start({}, me);
  await net.quick.addFile({ issueKey, file: `data:audio/webm;base64,${Buffer.from('a').toString('base64')}` }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  const state = await net.quick.status(issueKey, me);
  assert.deepEqual([state.status, state.unclear, state.said, state.missing], ['waiting', true, 'kal ek meeting meri fix kar do', ['kind']]);
  assert.equal((await net.repository.list('request')).length, 0);
  await assert.rejects(net.quick.cancel(issueKey, managerOf('bridgeport')), { code: 'FORBIDDEN' });
  await net.quick.cancel(issueKey, me);
  assert.ok(net.jira.calls.some(([name, key]) => name === 'close' && key === issueKey));
  await net.intake.handleTicket(issueKey);
  assert.equal((await net.quick.status(issueKey, me)).status, 'cancelled');
  await assert.rejects(net.quick.cancel(issueKey, me), { code: 'CONFLICT' });
});

test('a finished report cannot be cancelled from the page', async () => {
  const net = await setup({ reading: { kind: 'equipment', storeText: '', description: 'Broken grill' } });
  const me = managerOf('austin');
  const { issueKey } = await net.quick.start({}, me);
  await net.quick.addFile({ issueKey, file: PHOTO }, me);
  await net.quick.send(issueKey, me);
  await net.work();
  await assert.rejects(net.quick.cancel(issueKey, me), { code: 'CONFLICT' });
});
