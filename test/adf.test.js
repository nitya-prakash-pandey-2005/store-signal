import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisBody, commentBody, detailsBody, noteBody, toPlainText } from '../src/adapters/adf.js';

test('leaves empty details out', () => {
  const body = detailsBody({ Store: 'Bridgeport', Note: null, Batch: undefined });
  assert.equal(body.content[0].content.length, 1);
  assert.match(toPlainText(body), /Store:\s+Bridgeport/);
});

test('reads plain text back from a comment', () => {
  assert.equal(toPlainText(commentBody('Hello')), 'Hello');
  assert.equal(toPlainText(null), '');
});

test('the analysis keeps the original text', () => {
  const body = analysisBody({ Item: 'Beef', Batch: undefined }, commentBody('Please help'));
  const text = toPlainText(body);
  assert.match(text, /Item:\s+Beef/);
  assert.match(text, /Please help/);
  assert.doesNotMatch(text, /Batch/);
});

test('empty parts are left out of a note', () => {
  const text = toPlainText(noteBody([{ title: 'Next steps', lines: ['Stop'] }, { title: 'Nearby', lines: [] }]));
  assert.match(text, /Stop/);
  assert.doesNotMatch(text, /Nearby/);
});
