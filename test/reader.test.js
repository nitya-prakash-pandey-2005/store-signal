import test from 'node:test';
import assert from 'node:assert/strict';
import { multipart } from '../src/adapters/multipart.js';
import { createReader } from '../src/adapters/reader.js';

const reading = { kind: 'food-safety', item: 'beef', batch: 'PA-201', quantity: null, store: null, description: 'Mould on beef' };
const reply = (text) => ({ ok: true, json: async () => ({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text }] }] }) });
const refuse = (status) => ({ ok: false, status, text: async () => 'reason' });
const ask = { text: 'help', photos: ['data:image/jpeg;base64,AAAA'] };
const env = { GEMINI_API_KEY: 'test-key' };

/** Answers each call in turn and keeps what was sent. */
function fakeFetch(...answers) {
  const sent = [];
  const fetch = async (url, options) => {
    sent.push({ url, ...options, body: JSON.parse(options.body) });
    return answers[Math.min(sent.length, answers.length) - 1];
  };
  return { fetch, sent };
}

test('sends the photo and asks for a fixed format', async () => {
  const { fetch, sent } = fakeFetch(reply(JSON.stringify(reading)));
  const result = await createReader({ fetch, env }).read(ask);
  assert.equal(result.itemKey, 'beef');
  const [{ url, headers, body }] = sent;
  assert.deepEqual(body.input.at(-1), { type: 'image', mime_type: 'image/jpeg', data: 'AAAA' });
  assert.equal(body.response_format.schema.additionalProperties, false);
  assert.equal(body.store, false);
  assert.equal(headers['x-goog-api-key'], 'test-key');
  assert.doesNotMatch(url, /key/, 'the key must never be part of the address');
});

test('never calls out without a key or anything to read', async () => {
  const fetch = async () => assert.fail('should not be called');
  assert.equal(await createReader({ fetch, env: {} }).read(ask), null);
  assert.equal(await createReader({ fetch, env }).read({ text: ' ', photos: [] }), null);
});

test('a busy model is replaced once by the backup model', async () => {
  const { fetch, sent } = fakeFetch(refuse(429), reply(JSON.stringify(reading)));
  assert.equal((await createReader({ fetch, env }).read(ask)).itemKey, 'beef');
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0].body.model, sent[1].body.model);
});

test('a wrong key is not tried again, and the ticket still works', async () => {
  const { fetch, sent } = fakeFetch(refuse(403));
  assert.equal(await createReader({ fetch, env }).read(ask), null);
  assert.equal(sent.length, 1);
  assert.equal(await createReader({ fetch: fakeFetch(reply('not json')).fetch, env }).read(ask), null);
});

test('returns the words of a voice note', async () => {
  const { fetch, sent } = fakeFetch(reply(' We are out of buns '));
  const note = { bytes: Buffer.from('sound'), type: 'audio/mp4; codecs=aac' };
  assert.equal(await createReader({ fetch, env }).transcribe(note), 'We are out of buns');
  assert.deepEqual(sent[0].body.input[1], { type: 'audio', mime_type: 'audio/m4a', data: Buffer.from('sound').toString('base64') });
});

test('a failed voice note gives an empty text', async () => {
  const { fetch } = fakeFetch(refuse(500));
  const note = { bytes: Buffer.from('x'), type: 'audio/ogg' };
  assert.equal(await createReader({ fetch, env }).transcribe(note), '');
  assert.equal(await createReader({ fetch, env }).transcribe({ ...note, type: 'text/html' }), '');
});

test('builds a file upload for Jira', () => {
  const { type, body } = multipart({ name: 'photo.jpg', type: 'image/jpeg', bytes: Buffer.from('image') });
  assert.match(type, /^multipart\/form-data; boundary=store-signal-/);
  assert.match(body.toString(), /filename="photo\.jpg"\r\nContent-Type: image\/jpeg\r\n\r\nimage\r\n--/);
});

test('a key pasted with spaces, a line break or quotes still works', async () => {
  const { fetch, sent } = fakeFetch(reply(JSON.stringify(reading)));
  await createReader({ fetch, env: { GEMINI_API_KEY: '  "test-key"\u200b\r\n' } }).read(ask);
  assert.equal(sent[0].headers['x-goog-api-key'], 'test-key');
  const never = async () => assert.fail('should not be called');
  assert.equal(await createReader({ fetch: never, env: { GEMINI_API_KEY: '   ' } }).read(ask), null);
});
