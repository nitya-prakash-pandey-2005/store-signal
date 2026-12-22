import test from 'node:test';
import assert from 'node:assert/strict';
import { holdsFromReports, isHeld } from '../src/domain/safety.js';

const report = (over) => ({ category: 'food-safety', itemKey: 'beef', batch: 'BE-201', storeId: 'a', status: 'OPEN', ...over });

const HOLDS = [
  ['an open food-safety report with a batch', report(), [{ itemKey: 'beef', batch: 'BE-201', storeIds: ['a'] }]],
  ['a report with no batch holds only that store', report({ batch: undefined }), [{ itemKey: 'beef', batch: null, storeIds: ['a'] }]],
  ['a report with a null batch', report({ batch: null, storeId: 'b' }), [{ itemKey: 'beef', batch: null, storeIds: ['b'] }]],
  ['an acknowledged report still holds', report({ status: 'ACKNOWLEDGED', itemKey: 'chicken' }), [{ itemKey: 'chicken', batch: 'BE-201', storeIds: ['a'] }]],
  ['a resolved report holds nothing', report({ status: 'RESOLVED' }), []],
  ['an equipment report holds nothing', report({ category: 'equipment' }), []],
  ['a report with no item holds nothing', report({ itemKey: undefined }), []],
  ['a report with an empty item holds nothing', report({ itemKey: '' }), []],
];
for (const [label, r, holds] of HOLDS) {
  test(`holdsFromReports: ${label}`, () => assert.deepEqual(holdsFromReports([r]), holds));
}

test('holdsFromReports keeps one hold per qualifying report, in order', () => {
  const holds = holdsFromReports([report({ storeId: 'x' }), report({ status: 'RESOLVED' }), report({ storeId: 'y', itemKey: 'milk' })]);
  assert.deepEqual(holds.map((h) => [h.storeIds[0], h.itemKey]), [['x', 'beef'], ['y', 'milk']]);
});

test('holdsFromReports of no reports is empty', () => assert.deepEqual(holdsFromReports([]), []));

const storeHold = [{ itemKey: 'beef', batch: null, storeIds: ['a'] }];
const batchHold = [{ itemKey: 'beef', batch: 'BE-201', storeIds: ['a'] }];

const HELD = [
  ['same item at the reporting store', storeHold, 'a', 'beef', { quantity: 5 }, true],
  ['same item at another store without a batch hold', storeHold, 'b', 'beef', { quantity: 5, batch: 'BE-201' }, false],
  ['another item at the reporting store', storeHold, 'a', 'chicken', { quantity: 5 }, false],
  ['the held batch at another store (batches list)', batchHold, 'b', 'beef', { batches: ['BE-100', 'BE-201'] }, true],
  ['the held batch at another store (single batch)', batchHold, 'c', 'beef', { batch: 'BE-201' }, true],
  ['a different batch at another store', batchHold, 'b', 'beef', { batches: ['BE-202'] }, false],
  ['another store with no stock entry', batchHold, 'b', 'beef', undefined, false],
  ['the held batch number on a different item', batchHold, 'b', 'chicken', { batch: 'BE-201' }, false],
  ['no holds at all', [], 'a', 'beef', { batch: 'BE-201' }, false],
  ['batches list wins over the single batch field', batchHold, 'b', 'beef', { batch: 'BE-201', batches: ['BE-999'] }, false],
];
for (const [label, holds, storeId, itemKey, entry, held] of HELD) {
  test(`isHeld: ${label} is ${held ? 'held' : 'not held'}`, () => assert.equal(isHeld(holds, storeId, itemKey, entry), held));
}
