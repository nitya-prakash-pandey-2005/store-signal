import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPhoto, redactText } from '../src/domain/privacy.js';

const GPS = Buffer.from('GPSLatitude 41.9214 N GPSLongitude 87.6513 W', 'latin1');
const url = (type, bytes, params = '') => `data:${type}${params};base64,${bytes.toString('base64')}`;
const bytesOf = (dataUrl) => Buffer.from(dataUrl.split(',')[1], 'base64');

// A JPEG with an APP1 (EXIF) segment holding GPS text, then the picture.
const segment = (marker, body) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
const picture = Buffer.from([0xff, 0xda, 0, 4, 1, 2, 3, 4, 0xff, 0xd9]);
const jpeg = (...parts) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts, picture]);

// A WebP: RIFF header, VP8X with EXIF and XMP flags, image data, EXIF and XMP chunks.
function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.write(type, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, body.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);
}
function webp(...chunks) {
  const body = Buffer.concat(chunks);
  const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
}
const vp8x = chunk('VP8X', Buffer.from([0x0c, 0, 0, 0, 9, 0, 0, 9, 0, 0]));
const image = chunk('VP8L', Buffer.from([0x2f, 1, 2, 3, 4]));

test('WebP: EXIF chunk with GPS is removed and the picture is kept', () => {
  const clean = bytesOf(cleanPhoto(url('image/webp', webp(vp8x, image, chunk('EXIF', GPS)))));
  assert.ok(!clean.includes(GPS));
  assert.ok(clean.includes(Buffer.from('VP8L')));
});

test('WebP: XMP chunk is removed too', () => {
  const xmp = Buffer.from('<x:xmpmeta>GPS 41.9 -87.6</x:xmpmeta>', 'latin1');
  const clean = bytesOf(cleanPhoto(url('image/webp', webp(vp8x, image, chunk('XMP ', xmp)))));
  assert.ok(!clean.includes(xmp));
});

test('WebP: EXIF and XMP flags are cleared and the RIFF size matches the file', () => {
  const clean = bytesOf(cleanPhoto(url('image/webp', webp(vp8x, image, chunk('EXIF', GPS)))));
  assert.equal(clean.readUInt32LE(4), clean.length - 8);
  assert.equal(clean[20] & 0x0c, 0);
});

test('WebP: an odd-sized chunk keeps its padding byte', () => {
  const odd = chunk('VP8L', Buffer.from([1, 2, 3]));
  const clean = bytesOf(cleanPhoto(url('image/webp', webp(odd, chunk('EXIF', GPS)))));
  assert.equal(clean.length, 12 + odd.length);
});

test('WebP: a file that is not WebP comes back unchanged', () => {
  const bad = url('image/webp', Buffer.from('not a webp at all'));
  assert.equal(cleanPhoto(bad), bad);
});

for (const params of [';name=a.jpg', ';charset=binary', ';name=a.jpg;x=1']) {
  test(`a data URL with extra parameters (${params}) is still cleaned`, () => {
    const clean = cleanPhoto(url('image/jpeg', jpeg(segment(0xe1, GPS)), params));
    assert.ok(!bytesOf(clean).includes(GPS));
  });
}

for (const type of ['image/JPEG', 'image/jpg', 'IMAGE/JPEG', ' image/jpeg']) {
  test(`the photo type "${type}" is recognised and cleaned`, () => {
    const clean = cleanPhoto(url(type, jpeg(segment(0xe1, GPS))));
    assert.ok(!bytesOf(clean).includes(GPS));
  });
}

for (const fill of [1, 2, 5]) {
  test(`JPEG: ${fill} fill byte(s) before the EXIF marker do not hide it`, () => {
    const filled = Buffer.concat([Buffer.alloc(fill, 0xff), segment(0xe1, GPS).subarray(1)]);
    const clean = bytesOf(cleanPhoto(url('image/jpeg', jpeg(filled))));
    assert.ok(!clean.includes(GPS));
    assert.ok(clean.includes(picture));
  });
}

const HIDDEN = [
  ['zero-width space', '312\u200B555\u200B0142'],
  ['zero-width joiner', '312\u200D555\u200D0142'],
  ['word joiner', '312\u2060555\u20600142'],
  ['byte order mark', '312\uFEFF555\uFEFF0142'],
  ['full-width digits', '３１２５５５０１４２'],
];
for (const [name, phone] of HIDDEN) {
  test(`a phone hidden with ${name} is redacted`, () => {
    const { text, removed } = redactText(`Call the supplier on ${phone} now`);
    assert.equal(removed.phone, 1);
    assert.ok(!/\d{3}/.test(text));
  });
}

test('a card split by zero-width spaces is redacted', () => {
  const { removed } = redactText('card 4111\u200B1111\u200B1111\u200B1111');
  assert.equal(removed.card, 1);
});

for (const kept of ['Batch BE-203, 6 lb', 'Old Town 1.1 mi at 5:45 PM', 'SIG-11 chain-wide']) {
  test(`ordinary text "${kept}" is not changed by the new cleaning`, () => {
    assert.equal(redactText(kept).text, kept);
  });
}
