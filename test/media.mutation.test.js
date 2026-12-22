// Boundary tests for src/domain/media.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES, readDataUrl, soundType } from '../src/domain/media.js';

const dataUrl = (type, bytes) => `data:${type};base64,${Buffer.alloc(bytes, 7).toString('base64')}`;

test('the upload cap is exactly 345 KB (353280 bytes): base64 of it stays under the 500 KB page limit', () => {
  assert.equal(MAX_FILE_BYTES, 345 * 1024);
  assert.equal(MAX_FILE_BYTES, 353280);
  // base64 is 4/3 of the file: 345 KB becomes 460 KB of text, below 500 KB.
  assert.ok(Math.ceil(MAX_FILE_BYTES / 3) * 4 < 500 * 1024);
});

test('a file of exactly MAX_FILE_BYTES is accepted and one byte more is refused', () => {
  const ok = readDataUrl(dataUrl('image/jpeg', 353280));
  assert.equal(ok.bytes.length, 353280);
  assert.equal(ok.name, 'photo.jpg');
  assert.throws(() => readDataUrl(dataUrl('image/jpeg', 353281)), { code: 'INVALID', message: /too large/ });
});

test('a one-byte file is accepted, an empty payload is refused', () => {
  assert.equal(readDataUrl(dataUrl('audio/webm', 1)).bytes.length, 1);
  assert.throws(() => readDataUrl('data:audio/webm;base64,===='), { code: 'INVALID', message: /empty/ });
});

test('only known photo and voice types get a safe name; others are refused', () => {
  assert.equal(readDataUrl(dataUrl('audio/mp4', 4)).name, 'voice-note.m4a');
  assert.equal(readDataUrl('data:audio/webm;codecs=opus;base64,AAAA').name, 'voice-note.webm');
  assert.throws(() => readDataUrl(dataUrl('text/html', 4)), { code: 'INVALID', message: /cannot be read/ });
  assert.throws(() => readDataUrl(dataUrl('toString', 4)), { code: 'INVALID' });
  assert.throws(() => readDataUrl(undefined), { code: 'INVALID' });
});

test('soundType turns video/* into audio/* only for voice notes', () => {
  assert.equal(soundType('video/webm', 'voice-note.webm'), 'audio/webm');
  assert.equal(soundType('video/webm', 'clip.webm'), 'video/webm');
  assert.equal(soundType('video/webm'), 'video/webm');
});
