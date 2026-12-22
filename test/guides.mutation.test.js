// Tests for src/domain/guides.js, written to kill surviving mutants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_READING, FIRST_SHIFTS, GUIDES, HOME_TITLE, escapeHtml, findGuide, pageText, searchWords, toPage } from '../src/domain/guides.js';

const section = (key, title) => findGuide(key).sections.find((s) => s.title === title);

test('the first-week table numbers the shifts 1 to 5, one column per role', () => {
  const [head, ...rows] = section('training', 'First five shifts').table;
  assert.deepEqual(head, ['Shift', 'Cook', 'Cashier', 'Kitchen helper']);
  assert.deepEqual(rows.map((r) => r[0]), [1, 2, 3, 4, 5]);
  assert.deepEqual(rows[0], [1, FIRST_SHIFTS.cook[0], FIRST_SHIFTS.cashier[0], FIRST_SHIFTS.helper[0]]);
  assert.deepEqual(rows[4], [5, FIRST_SHIFTS.cook[4], FIRST_SHIFTS.cashier[4], FIRST_SHIFTS.helper[4]]);
});

test('the onboarding table says which tasks are needed before work', () => {
  const [head, ...rows] = section('training', 'Before the first shift').table;
  assert.deepEqual(head, ['Task', 'Who', 'Needed before work']);
  assert.deepEqual(rows.map((r) => r[2]), ['Yes', 'Yes', 'No', 'No', 'Yes', 'No']);
});

test('problem guides state the level and time from the app severity table', () => {
  assert.equal(section('food-safety', 'Severity').text, 'Critical. Solve within 1 hour.');
  assert.equal(section('equipment', 'Severity').text, 'High. Solve within 4 hours.');
  assert.equal(section('building', 'Severity').text, 'Low. Solve within 3 days.');
  assert.equal(findGuide('food-safety').category, 'food-safety');
});

test('severity and maintenance tables come from the app constants', () => {
  const [, critical] = section('severity', 'Levels').table;
  assert.deepEqual(critical, ['Critical', 'Unsafe, or the store cannot serve', '1 hour', '5 minutes']);
  const machines = section('maintenance', 'How often').table;
  assert.deepEqual(machines.slice(1).map((r) => r[1]), ['90 days', '90 days', '180 days']);
});

test('guide constants: home title, reading lists point to real guides', () => {
  assert.equal(HOME_TITLE, 'Brightfork Burgers store guides');
  for (const keys of Object.values(FIRST_READING)) for (const k of keys) assert.ok(findGuide(k), k);
  assert.equal(findGuide('nope'), undefined);
  assert.equal(GUIDES.length, 15); // company, 8 problem types, sharing, severity, maintenance, daily, hiring, training
});

test('escapeHtml escapes & < > " and turns null into an empty string', () => {
  assert.equal(escapeHtml('a & <b> "c"'), 'a &amp; &lt;b&gt; &quot;c&quot;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(0), '0');
});

test('toPage renders each part only when present', () => {
  assert.equal(toPage([{ title: 'T', text: 'x' }]), '<h2>T</h2><p>x</p>');
  assert.equal(toPage([{ list: [] , steps: [] }]), '');
  assert.equal(toPage([{ steps: ['a'] }]), '<ol><li><p>a</p></li></ol>');
  assert.equal(toPage([{ links: [{ url: 'https://x/?a=1&b=2', title: 'X' }] }]), '<ul><li><p><a href="https://x/?a=1&amp;b=2">X</a></p></li></ul>');
  assert.equal(toPage([{ table: [['H'], ['v']] }]), '<table><tbody><tr><th><p>H</p></th></tr><tr><td><p>v</p></td></tr></tbody></table>');
});

test('pageText decodes entities and numeric references and joins cells', () => {
  assert.equal(pageText('<p>Tom&rsquo;s &amp; &#65;&nbsp;b &bogus;</p>'), 'Tom’s & A b &bogus;');
  assert.equal(pageText('<table><tr><td>a</td><td>b</td></tr></table>'), 'a | b |');
  assert.equal(pageText(null), '');
});

test('searchWords keeps at most 12 words', () => {
  const words = Array.from({ length: 14 }, (_, i) => `w${i}`);
  assert.equal(searchWords(words.join(' ')), words.slice(0, 12).join(' '));
  assert.equal(searchWords(null), '');
});
