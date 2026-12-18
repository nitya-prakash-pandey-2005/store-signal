import test from 'node:test';
import assert from 'node:assert/strict';
import * as incidents from '../src/domain/incidents.js';

const report = (id, storeId, at, over = {}) => ({
  id, storeId, createdAt: at, category: 'food-safety', itemKey: 'paneer', batch: 'P1', status: 'OPEN', ...over,
});

test('reports about different batches have different signatures', () => {
  assert.notEqual(
    incidents.signature(report('1', 'a', 0)),
    incidents.signature(report('2', 'b', 0, { batch: 'P2' })),
  );
});

test('groups recent reports and ignores old or grouped ones', () => {
  const now = incidents.WINDOW_MS * 2;
  const fresh = report('1', 'a', now);
  const found = incidents.relatedReports(fresh, [
    fresh,
    report('2', 'b', now - 1000),
    report('3', 'c', 0),
    report('4', 'd', now, { incidentId: 'i1' }),
  ]);
  assert.deepEqual(found.map((r) => r.id), ['1', '2']);
});

test('repeated reports from one store are not chain-wide', () => {
  assert.equal(incidents.isChainWide([report('1', 'a', 0), report('2', 'a', 1)]), false);
  assert.equal(incidents.isChainWide([report('1', 'a', 0), report('2', 'b', 1)]), true);
  assert.equal(incidents.isChainWide([]), false);
});

test('late reports join the open incident', () => {
  const incident = incidents.createIncident({
    id: 'i1', at: 1, reports: [report('1', 'a', 0), report('2', 'b', 0)],
  });
  const late = report('3', 'c', 5);
  assert.equal(incidents.belongsTo(incident, late), true);
  assert.deepEqual(incidents.addReport(incident, late, 5).storeIds, ['a', 'b', 'c']);
  assert.equal(incidents.belongsTo({ ...incident, status: 'RESOLVED' }, late), false);
});
