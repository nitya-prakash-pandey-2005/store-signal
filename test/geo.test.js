import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, inMiles } from '../src/domain/geo.js';

test('distance from a point to itself is zero', () => {
  assert.equal(distanceKm({ lat: 41.5, lon: -87.6 }, { lat: 41.5, lon: -87.6 }), 0);
});

test('one degree of latitude is about 111 km', () => {
  const km = distanceKm({ lat: 18, lon: 73 }, { lat: 19, lon: 73 });
  assert.ok(Math.abs(km - 111.2) < 0.5);
});

test('shows distances in miles', () => {
  assert.equal(inMiles(5), '3.1 miles');
  assert.equal(inMiles(1.6), '1 mile');
});
