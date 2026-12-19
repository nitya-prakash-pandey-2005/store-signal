import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sampleStores } from '../src/data/sample.js';
import { CATEGORIES } from '../src/domain/problems.js';
import { groupPins, isCovered, project, workByStore, workTitle, workType } from '../src/domain/storemap.js';

const map = JSON.parse(readFileSync(new URL('../static/dashboard/src/map/usa.json', import.meta.url), 'utf8'));

test('every sample store is inside the detailed part of the map', () => {
  for (const store of sampleStores()) {
    const { x, y } = project(store);
    assert.ok(isCovered(store) && x > map.area[0] && x < map.area[2] && y > map.area[1] && y < map.area[3], store.area);
  }
  assert.equal(isCovered({ lat: 18.5, lon: 73.8 }), false);
});

test('north is up and east is right', () => {
  const [a, b] = [project({ lat: 41.9, lon: -87.7 }), project({ lat: 41.8, lon: -87.6 })];
  assert.ok(a.y < b.y && a.x < b.x);
});

test('each kind of work has a type and a title', () => {
  const request = { kind: 'request', doc: { itemKey: 'cook', quantity: 1 } };
  assert.deepEqual([workType(request), workTitle(request)], ['staff', 'Needs 1 cook']);
  const incident = { kind: 'incident', doc: { category: 'food-safety', itemKey: 'beef', batch: 'BE-201' } };
  assert.deepEqual([workType(incident), workTitle(incident)], ['food', 'Food safety: beef, batch BE-201']);
  for (const category of Object.keys(CATEGORIES)) assert.ok(workType({ kind: 'report', doc: { category } }), category);
});

test('an incident appears at each of its stores', () => {
  const incident = { doc: { storeIds: ['a', 'b'] } };
  const report = { doc: { storeId: 'b' } };
  assert.deepEqual([...workByStore([incident, report])], [['a', [incident]], ['b', [incident, report]]]);
});

test('pins that are close become one, led by the most serious', () => {
  const pins = [{ id: 'a', x: 0, y: 0, severity: 'low' }, { id: 'b', x: 10, y: 0, severity: 'critical' }, { id: 'c', x: 90, y: 0, severity: 'high' }];
  assert.deepEqual(groupPins(pins, 27).map((g) => [g.severity, g.ids]), [['critical', ['b', 'a']], ['high', ['c']]]);
});
