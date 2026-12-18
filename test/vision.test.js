import test from 'node:test';
import assert from 'node:assert/strict';
import { createVision } from '../src/adapters/vision.js';

const reading = { kind: 'food-safety', item: 'paneer', batch: 'PA-201', quantity: null, store: null, description: 'Mould on paneer' };
const reply = (text) => ({ ok: true, json: async () => ({ output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text }] }] }) });
const ask = { text: 'help', photos: ['data:image/jpeg;base64,AAAA'] };
const env = { OPENAI_API_KEY: 'test-key' };

test('sends the photo and asks for a fixed format', async () => {
  let sent;
  const fetch = async (url, options) => { sent = JSON.parse(options.body); return reply(JSON.stringify(reading)); };
  const result = await createVision({ fetch, env }).read(ask);
  assert.equal(result.itemKey, 'paneer');
  assert.equal(sent.input[0].content[1].type, 'input_image');
  assert.equal(sent.text.format.strict, true);
  assert.equal(sent.store, false);
});

test('never calls out without a key or a photo', async () => {
  const fetch = async () => assert.fail('should not be called');
  assert.equal(await createVision({ fetch, env: {} }).read(ask), null);
  assert.equal(await createVision({ fetch, env }).read({ ...ask, photos: [] }), null);
});

test('a failed or broken answer does not stop the ticket', async () => {
  const failing = async () => ({ ok: false, status: 429 });
  const broken = async () => reply('not json');
  assert.equal(await createVision({ fetch: failing, env }).read(ask), null);
  assert.equal(await createVision({ fetch: broken, env }).read(ask), null);
});
