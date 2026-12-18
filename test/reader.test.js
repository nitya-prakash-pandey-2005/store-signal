import test from 'node:test';
import assert from 'node:assert/strict';
import { createReader } from '../src/adapters/reader.js';

const reading = { kind: 'food-safety', item: 'beef', batch: 'PA-201', quantity: null, store: null, description: 'Mould on beef' };
const reply = (text) => ({ ok: true, json: async () => ({ output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text }] }] }) });
const ask = { text: 'help', photos: ['data:image/jpeg;base64,AAAA'] };
const env = { OPENAI_API_KEY: 'test-key' };

test('sends the photo and asks for a fixed format', async () => {
  let sent;
  const fetch = async (url, options) => { sent = JSON.parse(options.body); return reply(JSON.stringify(reading)); };
  const result = await createReader({ fetch, env }).read(ask);
  assert.equal(result.itemKey, 'beef');
  assert.equal(sent.input[0].content[1].type, 'input_image');
  assert.equal(sent.text.format.strict, true);
  assert.equal(sent.store, false);
});

test('never calls out without a key or anything to read', async () => {
  const fetch = async () => assert.fail('should not be called');
  assert.equal(await createReader({ fetch, env: {} }).read(ask), null);
  assert.equal(await createReader({ fetch, env }).read({ text: ' ', photos: [] }), null);
});

test('a failed or broken answer does not stop the ticket', async () => {
  const failing = async () => ({ ok: false, status: 429 });
  const broken = async () => reply('not json');
  assert.equal(await createReader({ fetch: failing, env }).read(ask), null);
  assert.equal(await createReader({ fetch: broken, env }).read(ask), null);
});

test('sends a voice note as a file and returns the words', async () => {
  let sent;
  const fetch = async (url, options) => { sent = options; return { ok: true, json: async () => ({ text: ' We are out of buns ' }) }; };
  const note = { bytes: Buffer.from('sound'), type: 'audio/x-m4a; codecs=aac' };
  assert.equal(await createReader({ fetch, env }).transcribe(note), 'We are out of buns');
  assert.match(sent.headers['Content-Type'], /^multipart\/form-data; boundary=/);
  assert.match(sent.body.toString(), /filename="note\.m4a"[\s\S]*sound/);
});

test('a failed voice note gives an empty text', async () => {
  const fetch = async () => ({ ok: false, status: 500 });
  const note = { bytes: Buffer.from('x'), type: 'audio/ogg' };
  assert.equal(await createReader({ fetch, env }).transcribe(note), '');
  assert.equal(await createReader({ fetch, env }).transcribe({ ...note, type: 'text/html' }), '');
});
