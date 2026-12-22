import test from 'node:test';
import assert from 'node:assert/strict';
import { NOTE_LENGTH, checkText, isBatch, checkBatch, isTooMany, checkMost, checkWhen } from '../src/domain/limits.js';

const refuses = (fn, message) =>
  assert.throws(fn, (e) => e.name === 'DomainError' && e.code === 'INVALID' && (message === undefined || e.message === message));

test('the default note length is 1000 characters', () => assert.equal(NOTE_LENGTH, 1000));

for (const most of [1, 5, 50, 100, 280, 1000]) {
  test(`checkText accepts exactly ${most} characters when the limit is ${most}`, () => {
    const text = 'x'.repeat(most);
    assert.equal(checkText(text, 'note', most), text);
  });
  test(`checkText refuses ${most + 1} characters when the limit is ${most}`, () => {
    refuses(() => checkText('x'.repeat(most + 1), 'note', most), `The note is too long. Use ${most} characters or less.`);
  });
}

test('checkText uses 1000 as the limit when none is given', () => {
  assert.equal(checkText('y'.repeat(1000), 'reason').length, 1000);
  refuses(() => checkText('y'.repeat(1001), 'reason'), 'The reason is too long. Use 1000 characters or less.');
});

const TIDY = [
  ['  hi  ', 'hi'], ['\n\tbeef is late\n', 'beef is late'], ['', null], ['   ', null], [null, null], [undefined, null],
  [0, '0'], [false, 'false'], [42, '42'], ['a  b', 'a  b'], ['\u00a0note\u00a0', 'note'],
];
for (const [value, out] of TIDY) {
  test(`checkText(${JSON.stringify(value)}) returns ${JSON.stringify(out)}`, () => assert.equal(checkText(value, 'note'), out));
}

test('checkText measures length after trimming', () => {
  const text = `   ${'z'.repeat(10)}   `;
  assert.equal(checkText(text, 'note', 10), 'z'.repeat(10));
});

test('checkText counts emoji as two code units', () => {
  assert.equal(checkText('😀'.repeat(5), 'note', 10), '😀'.repeat(5));
  refuses(() => checkText('😀'.repeat(6), 'note', 10));
});

test('checkText with limit 0 allows only empty text', () => {
  assert.equal(checkText('  ', 'note', 0), null);
  refuses(() => checkText('a', 'note', 0), 'The note is too long. Use 0 characters or less.');
});

test('checkText names the field in the error', () => {
  refuses(() => checkText('abcdef', 'job title', 5), 'The job title is too long. Use 5 characters or less.');
});

const GOOD_BATCHES = ['BE-201', '77', 'A', 'PN-204', 'LOT 12', 'B.12/3', 'A#1', '2024-01-A', 'CH-12', '0', 'X'.repeat(40), 'AB CD-12/3.4#5'];
for (const batch of GOOD_BATCHES) {
  test(`isBatch accepts "${batch.length > 20 ? `${batch.length} characters` : batch}"`, () => {
    assert.equal(isBatch(batch), true);
    assert.equal(checkBatch(batch), batch);
  });
}

const BAD_BATCHES = [
  'X'.repeat(41), '-12', '.5', '#1', '/A', 'BE_201', 'BE+201', 'BE;DROP', "BE'1", '<script>', 'BE\n1', 'BE\t1', 'BE\u00001',
  'BE@1', 'BE,1', 'BE:1', 'BE(1)', 'BE*1', 'BE%1', 'BE&1', 'BE=1', 'ÄB1', 'BE"1', 'BE\\1', 'BE|1', 'BE{1}', '${X}',
];
for (const batch of BAD_BATCHES) {
  test(`checkBatch refuses ${JSON.stringify(batch.length > 20 ? `${batch.length} characters` : batch)}`, () => {
    assert.equal(isBatch(batch), false);
    refuses(() => checkBatch(batch), 'Enter the batch number as it is printed, for example BE-201.');
  });
}

const NORMALISED = [['be-201', 'BE-201'], ['  pn-204 ', 'PN-204'], ['lot 7', 'LOT 7'], ['ch-9a', 'CH-9A'], ['\tx1\n', 'X1']];
for (const [input, out] of NORMALISED) {
  test(`checkBatch(${JSON.stringify(input)}) tidies to ${out}`, () => assert.equal(checkBatch(input), out));
}

for (const input of ['', '   ', null, undefined]) {
  test(`checkBatch(${JSON.stringify(input)}) means no batch`, () => assert.equal(checkBatch(input), null));
}

test('isBatch needs upper case; checkBatch upper-cases first', () => {
  assert.equal(isBatch('be-201'), false);
  assert.equal(isBatch(null), false);
  assert.equal(isBatch(undefined), false);
});

const MOST = [
  ['beef', 10_000, 'Beef: enter 10000 lb or less.'],
  ['milk', 10_000, 'Milk: enter 10000 gallons or less.'],
  ['buns', 10_000, 'Burger buns: enter 10000 pack or less.'],
  ['fryer', 100, 'Fryer: enter 100 units or less.'],
  ['receipt-printer', 100, 'Receipt printer: enter 100 units or less.'],
  ['cook', 100, 'Cook: enter 100 people or less.'],
  ['helper', 100, 'Kitchen helper: enter 100 people or less.'],
  ['order-capacity', 1_000, 'Order capacity: enter 1000 orders per hour or less.'],
];
for (const [key, most, message] of MOST) {
  test(`${key}: ${most} is allowed`, () => {
    assert.equal(isTooMany(key, most), false);
    assert.doesNotThrow(() => checkMost(key, most));
  });
  test(`${key}: ${most + 1} is too many`, () => {
    assert.equal(isTooMany(key, most + 1), true);
    refuses(() => checkMost(key, most + 1), message);
  });
}

test('isTooMany ignores a missing quantity', () => {
  assert.equal(isTooMany('beef', undefined), false);
  assert.equal(isTooMany('cook', 0), false);
});

const NOW = 1_700_000_000_000;
const YEAR = 366 * 24 * 60 * 60 * 1000;
const WHEN_BAD = [
  ['NaN', NaN, 'Choose a date and time for the visit.'], ['Infinity', Infinity, 'Choose a date and time for the visit.'],
  ['undefined', undefined, 'Choose a date and time for the visit.'], ['a numeric string', '1700000001000', 'Choose a date and time for the visit.'],
  ['now', NOW, 'Choose a time in the future.'], ['one ms ago', NOW - 1, 'Choose a time in the future.'], ['1970', 0, 'Choose a time in the future.'],
  ['366 days and one ms ahead', NOW + YEAR + 1, 'Choose a time in the next 12 months.'], ['two years ahead', NOW + 2 * YEAR, 'Choose a time in the next 12 months.'],
];
for (const [label, at, message] of WHEN_BAD) {
  test(`checkWhen refuses ${label}: ${message}`, () => {
    refuses(() => checkWhen(at, NOW, 'visit'), message);
  });
}

for (const [label, at] of [['one ms ahead', NOW + 1], ['tomorrow', NOW + 86_400_000], ['exactly 366 days ahead', NOW + YEAR]]) {
  test(`checkWhen accepts ${label}`, () => assert.doesNotThrow(() => checkWhen(at, NOW, 'interview')));
}

test('checkWhen names what is being planned', () => {
  refuses(() => checkWhen(NaN, NOW, 'interview'), 'Choose a date and time for the interview.');
});
