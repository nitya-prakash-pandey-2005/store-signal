import test from 'node:test';
import assert from 'node:assert/strict';
import { redactText, cleanPhoto } from '../src/domain/privacy.js';

// Phone numbers in formats store staff really type. Each must become [phone].
const PHONES = [
  '3125550142',
  '312-555-0142',
  '312.555.0142',
  '312 555 0142',
  '(312) 555-0142',
  '(312)555-0142',
  '(312) 555 0142',
  '+1 312 555 0142',
  '+1-312-555-0142',
  '+1.312.555.0142',
  '1-312-555-0142',
  '+1 (312) 555-0142',
  '+13125550142',
  '773-555-0199',
  '(708) 555-0123',
  '630.555.0177',
  '+1 847 555 0110',
  '9876543210',
  '98765 43210',
  '+91 98765 43210',
  '+91-98765-43210',
  '+919876543210',
  '+91 9876543210',
  '098765 43210',
  '+91 (987) 654-3210',
  '022 2345 6789',
  '+91 22 2345 6789',
  '+44 20 7946 0958',
  '+61 2 9876 5432',
  '+49 30 1234 5678',
];

for (const phone of PHONES) {
  test(`redacts the phone number ${phone}`, () => {
    const { text, removed } = redactText(`Call the manager on ${phone} before close.`);
    assert.equal(text, 'Call the manager on [phone] before close.');
    assert.deepEqual(removed, { phone: 1 });
  });
}

for (const phone of PHONES.slice(0, 10)) {
  test(`redacts ${phone} at the very start and end of the text`, () => {
    assert.equal(redactText(phone).text, '[phone]');
    assert.equal(redactText(`${phone}, ask for Sam`).text, '[phone], ask for Sam');
  });
}

const EMAILS = [
  'sam@example.com',
  'sam.lee@example.com',
  'sam+stock@example.com',
  'sam_lee@example.co.uk',
  'manager-loop@brightfork.example',
  'ops.team@mail.store.example.org',
  'a1b2c3@example.io',
  'Night.Shift@Example.COM',
  'first.last-name@sub-domain.example.net',
  'x@y.z',
  'orders2026@example.com',
  '9876543210@example.com',
];

for (const email of EMAILS) {
  test(`redacts the email address ${email}`, () => {
    const { text, removed } = redactText(`Send the count to ${email} please`);
    assert.equal(text, 'Send the count to [email] please');
    assert.deepEqual(removed, { email: 1 });
  });
}

// Well-known Luhn-valid test card numbers, in the groupings they are printed in.
const CARDS = [
  '4111111111111111',
  '4111 1111 1111 1111',
  '4111-1111-1111-1111',
  '5555555555554444',
  '5555 5555 5555 4444',
  '5105-1051-0510-5100',
  '4012888888881881',
  '4012 8888 8888 1881',
  '378282246310005',
  '3782 822463 10005',
  '3714-496353-98431',
  '6011111111111117',
  '6011 0009 9013 9424',
  '3530111333300000',
  '3056 9309 0259 04',
  '4222222222222',
  '6304000000000000000',
  '4111 1111-1111 1111',
];

const luhn = (digits) => {
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    let n = Number(d);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  });
  return sum % 10 === 0;
};

for (const card of CARDS) {
  test(`redacts the card number ${card}`, () => {
    const digits = card.replace(/\D/g, '');
    assert.ok(digits.length >= 13 && digits.length <= 19);
    assert.ok(luhn(digits), 'fixture is a valid card number');
    const { text, removed } = redactText(`Paid with ${card} at the till`);
    assert.equal(text, 'Paid with [card] at the till');
    assert.deepEqual(removed, { card: 1 });
  });
}

const MENTIONS = [
  '[~accountid:5b10ac8d82e05b22cc7d4ef5]',
  '[~accountid:712020:abcd-1234-ef56]',
  '[~sam.lee]',
  '[~jdoe]',
];

for (const mention of MENTIONS) {
  test(`redacts the Jira mention ${mention}`, () => {
    const { text, removed } = redactText(`${mention} please approve the transfer`);
    assert.equal(text, '[mention] please approve the transfer');
    assert.deepEqual(removed, { mention: 1 });
  });
}

// Ordinary store text: numbers the AI needs. None of it may change.
const SAFE = [
  'Batch BE-203 is short by 6 lb',
  'Batch CH-201 and CH-202 arrived',
  'Need 20 lb beef, 15 lb cheese and 4 packs of buns',
  'Fryer down since 5:45 PM',
  'Delivery at 06:30, second at 14:15',
  'Counted on 2026-12-22',
  'Counted on 2026-12-22 10:30',
  'Expiry 22/12/2026',
  'Dec 22, 2026 at 9 AM',
  'Order capacity 120 orders per hour',
  'Store #4521 needs 3 cooks',
  'Temperature was 38 F at 7:10',
  'Lot 2026-12-22-04 recalled',
  'Invoice INV-123456 paid',
  '12 cases of 24 buns',
  'Price $6.50 per lb, total $39.00',
  'Batch BE-2031234567 looks odd',
  'Room 3B, shelf 12, bin 7',
  'Order 123456789 ready',
  'Mileage 12.5 km, 7.8 miles',
  'Use 2 gallons cooking oil per 100 lb fries',
  'Version 1.2.3 of the till app',
  'Zip 60601 and 60614',
  'Sent 6 lb from Lakeview to Uptown at 11:05 AM',
  '',
];

for (const safe of SAFE) {
  test(`leaves ordinary text alone: "${safe}"`, () => {
    const { text, removed } = redactText(safe);
    assert.equal(text, safe);
    assert.deepEqual(removed, {});
  });
}

const MIXED = [
  {
    input: 'Sam (sam@example.com, 312-555-0142) paid 4111 1111 1111 1111 for batch BE-203',
    output: 'Sam ([email], [phone]) paid [card] for batch BE-203',
    removed: { email: 1, card: 1, phone: 1 },
  },
  {
    input: '[~jdoe] wrote: call +91 98765 43210 or +1 312 555 0142 about 6 lb beef',
    output: '[mention] wrote: call [phone] or [phone] about 6 lb beef',
    removed: { mention: 1, phone: 2 },
  },
  {
    input: 'a@b.com; c@d.org; e@f.net',
    output: '[email]; [email]; [email]',
    removed: { email: 3 },
  },
  {
    input: 'Cards 5555555555554444 and 378282246310005 refunded at 5:45 PM',
    output: 'Cards [card] and [card] refunded at 5:45 PM',
    removed: { card: 2 },
  },
  {
    input: 'Counted 2026-12-22, manager phone (773) 555-0199',
    output: 'Counted 2026-12-22, manager phone [phone]',
    removed: { phone: 1 },
  },
  {
    input: 'Line one 3125550142\nLine two sam@example.com',
    output: 'Line one [phone]\nLine two [email]',
    removed: { phone: 1, email: 1 },
  },
];

for (const { input, output, removed } of MIXED) {
  test(`redacts every detail in: ${input.replace(/\n/g, ' / ')}`, () => {
    const result = redactText(input);
    assert.equal(result.text, output);
    assert.deepEqual(result.removed, removed);
  });
}

const ALL_INPUTS = [
  ...PHONES.map((p) => `ring ${p} now`),
  ...EMAILS.map((e) => `mail ${e} now`),
  ...CARDS.map((c) => `card ${c} now`),
  ...MIXED.map((m) => m.input),
];

for (const [i, input] of ALL_INPUTS.slice(0, 40).entries()) {
  test(`redaction is idempotent (${i}): ${input}`, () => {
    const once = redactText(input).text;
    const twice = redactText(once);
    assert.equal(twice.text, once);
    assert.deepEqual(twice.removed, {});
    assert.doesNotMatch(once, /\d{4}[ -]?\d{4}[ -]?\d{4}/);
  });
}

test('treats non-string input as text', () => {
  assert.equal(redactText(3125550142).text, '[phone]');
  assert.equal(redactText().text, '');
  assert.equal(redactText(null).text, 'null');
});

// Photos: minimal JPEG and PNG files with hidden data blocks.
const seg = (marker, body) => {
  const len = Buffer.alloc(2);
  len.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), len, body]);
};
const SOI = Buffer.from([0xff, 0xd8]);
const APP0 = seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1'));
const SOS = Buffer.from([0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9]);
const gps = Buffer.from('Exif\0\0GPS 41.8837N 87.6289W', 'latin1');
const jpegUrl = (buffer) => `data:image/jpeg;base64,${buffer.toString('base64')}`;
const decode = (url) => Buffer.from(url.split(',')[1], 'base64');

const JPEG_DROPPED = [0xe1, 0xe2, 0xe5, 0xed, 0xef, 0xfe];
for (const marker of JPEG_DROPPED) {
  test(`removes JPEG block 0x${marker.toString(16)} that can hold GPS`, () => {
    const photo = Buffer.concat([SOI, APP0, seg(marker, gps), SOS]);
    const clean = decode(cleanPhoto(jpegUrl(photo)));
    assert.deepEqual(clean, Buffer.concat([SOI, APP0, SOS]));
    assert.ok(!clean.toString('latin1').includes('GPS'));
  });
}

test('keeps a JPEG with no hidden data byte for byte', () => {
  const photo = Buffer.concat([SOI, APP0, SOS]);
  assert.equal(cleanPhoto(jpegUrl(photo)), jpegUrl(photo));
});

test('keeps JPEG quantisation tables (DQT) and drops several hidden blocks at once', () => {
  const dqt = seg(0xdb, Buffer.alloc(65, 1));
  const photo = Buffer.concat([SOI, APP0, seg(0xe1, gps), dqt, seg(0xfe, Buffer.from('comment')), SOS]);
  assert.deepEqual(decode(cleanPhoto(jpegUrl(photo))), Buffer.concat([SOI, APP0, dqt, SOS]));
});

const crc = Buffer.alloc(4);
const chunk = (type, body) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  return Buffer.concat([len, Buffer.from(type, 'latin1'), body, crc]);
};
const SIGN = Buffer.from('89504e470d0a1a0a', 'hex');
const IHDR = chunk('IHDR', Buffer.alloc(13, 1));
const IDAT = chunk('IDAT', Buffer.from([1, 2, 3, 4]));
const IEND = chunk('IEND', Buffer.alloc(0));
const pngUrl = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;

for (const type of ['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']) {
  test(`removes the PNG ${type} chunk`, () => {
    const photo = Buffer.concat([SIGN, IHDR, chunk(type, gps), IDAT, IEND]);
    assert.deepEqual(decode(cleanPhoto(pngUrl(photo))), Buffer.concat([SIGN, IHDR, IDAT, IEND]));
  });
}

test('cleaning a photo twice gives the same result', () => {
  const jpeg = jpegUrl(Buffer.concat([SOI, APP0, seg(0xe1, gps), SOS]));
  const png = pngUrl(Buffer.concat([SIGN, IHDR, chunk('eXIf', gps), IDAT, IEND]));
  assert.equal(cleanPhoto(cleanPhoto(jpeg)), cleanPhoto(jpeg));
  assert.equal(cleanPhoto(cleanPhoto(png)), cleanPhoto(png));
});

const UNTOUCHED = [
  'https://example.com/photo.jpg',
  'not a url',
  'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
  `data:image/jpeg;base64,${Buffer.from('not a jpeg').toString('base64')}`,
  `data:image/png;base64,${Buffer.from('not a png file').toString('base64')}`,
  'data:text/plain,hello',
];

for (const url of UNTOUCHED) {
  test(`returns photos it cannot read unchanged: ${url.slice(0, 40)}`, () => {
    assert.equal(cleanPhoto(url), url);
  });
}
