// The privacy layer: what goes to Gemini has no phone numbers, emails, card numbers or photo GPS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { redactText, cleanPhoto } from '../src/domain/privacy.js';
import { createReader } from '../src/adapters/reader.js';

test('phone numbers, emails, card numbers and mentions are replaced', () => {
  const cases = [
    ['Call me on +91 98765 43210', 'Call me on [phone]'],
    ['call 9876543210 now', 'call [phone] now'],
    ['Manager: (312) 555-0142', 'Manager: [phone]'],
    ['ring 312-555-0142 or 312.555.0199', 'ring [phone] or [phone]'],
    ['mail priya.k@brightfork.com please', 'mail [email] please'],
    ['card 4111 1111 1111 1111 was charged', 'card [card] was charged'],
    ['ask [~accountid:5b10a2844c20165700ede21g]', 'ask [mention]'],
  ];
  for (const [input, want] of cases) assert.equal(redactText(input).text, want, input);
  assert.deepEqual(redactText('a@b.co and +1 312 555 0142').removed, { email: 1, phone: 1 });
});

test('what the AI needs is kept', () => {
  const keep = [
    'Lincoln Park needs 5 lb of beef by 6 PM',
    'Batch BE-203 smells sour, ticket SIG-12',
    'Fryer 2 at store 0042 is cold since 2026-12-22 10:15',
    'We need 120 buns and 36 cheese slices',
    'Order 4417 is late',
  ];
  for (const text of keep) assert.equal(redactText(text).text, text, text);
});

/** A small JPEG: start, APP0, APP1 with EXIF and GPS, the picture data, end. */
const segment = (marker, body) => Buffer.concat([Buffer.from([0xff, marker]), Buffer.from([0, body.length + 2]), body]);
const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01', 'latin1')),
  segment(0xe1, Buffer.from('Exif\0\0GPSLatitude 41.9214 GPSLongitude -87.6513 Pixel 9', 'latin1')),
  segment(0xfe, Buffer.from('taken by Priya', 'latin1')),
  Buffer.from([0xff, 0xda, 0, 4, 1, 2, 0x11, 0x22, 0x33, 0xff, 0xd9]),
]);

test('photos lose their hidden data and keep the picture', () => {
  const url = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  const clean = Buffer.from(cleanPhoto(url).split(',')[1], 'base64');
  const raw = clean.toString('latin1');
  assert.doesNotMatch(raw, /GPS|Exif|Pixel|Priya/);
  assert.match(raw, /JFIF/);
  assert.ok(clean.subarray(-11).equals(Buffer.from([0xff, 0xda, 0, 4, 1, 2, 0x11, 0x22, 0x33, 0xff, 0xd9])), 'the picture data is the same');
  assert.equal(cleanPhoto('data:image/webp;base64,AAAA'), 'data:image/webp;base64,AAAA');
});

test('PNG text and EXIF chunks are removed', () => {
  const chunk = (type, data) => {
    const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
    return Buffer.concat([size, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
  };
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.alloc(13)),
    chunk('tEXt', Buffer.from('Author\0Priya', 'latin1')), chunk('eXIf', Buffer.from('GPS 41.92', 'latin1')),
    chunk('IDAT', Buffer.from([1, 2, 3])), chunk('IEND', Buffer.alloc(0))]);
  const out = Buffer.from(cleanPhoto(`data:image/png;base64,${png.toString('base64')}`).split(',')[1], 'base64').toString('latin1');
  assert.doesNotMatch(out, /Priya|GPS|tEXt|eXIf/);
  assert.match(out, /IHDR[\s\S]*IDAT[\s\S]*IEND/);
});

test('the request that really goes to Gemini carries none of it', async () => {
  const sent = [];
  const fetch = async (url, options) => {
    sent.push(options.body);
    return { ok: true, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'text', text: '{}' }] }] }) };
  };
  await createReader({ fetch, env: { GEMINI_API_KEY: 'k' } }).read({
    text: 'Beef smells sour at Lincoln Park, call Priya on +91 98765 43210 or priya@brightfork.com',
    photos: [`data:image/jpeg;base64,${jpeg.toString('base64')}`],
  });
  const body = sent[0];
  const photo = Buffer.from(JSON.parse(body).input.at(-1).data, 'base64').toString('latin1');
  assert.doesNotMatch(body, /98765|brightfork\.com/);
  assert.match(body, /Beef smells sour at Lincoln Park/);
  assert.doesNotMatch(photo, /GPS/);
  assert.match(body, /"store":false/);
});
