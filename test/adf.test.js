import test from 'node:test';
import assert from 'node:assert/strict';
import { commentBody, detailsBody, toPlainText } from '../src/adapters/adf.js';

test('leaves empty details out', () => {
  const body = detailsBody({ Store: 'Baner', Note: null, Batch: undefined });
  assert.equal(body.content[0].content.length, 1);
  assert.match(toPlainText(body), /Store:\s+Baner/);
});

test('reads plain text back from a comment', () => {
  assert.equal(toPlainText(commentBody('Hello')), 'Hello');
  assert.equal(toPlainText(null), '');
});
