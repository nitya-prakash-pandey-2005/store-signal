import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm } from '../src/domain/geo.js';

test('distance from a point to itself is zero', () => {
  assert.equal(distanceKm({ lat: 18.5, lon: 73.8 }, { lat: 18.5, lon: 73.8 }), 0);
});

test('one degree of latitude is about 111 km', () => {
  const km = distanceKm({ lat: 18, lon: 73 }, { lat: 19, lon: 73 });
  assert.ok(Math.abs(km - 111.2) < 0.5);
});
