import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, inMiles } from '../src/domain/geo.js';
import { sampleStores } from '../src/data/sample.js';

const stores = sampleStores();
const byId = Object.fromEntries(stores.map((s) => [s.id, s]));

// An independent formula (spherical law of cosines) to check the haversine result against.
const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
const reference = (a, b) =>
  R *
  Math.acos(
    Math.min(
      1,
      Math.sin(rad(a.lat)) * Math.sin(rad(b.lat)) +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon)),
    ),
  );

// Every pair from a spread sample of the network: core, north side, west suburbs, south suburbs.
const SAMPLE_IDS = [
  'the-loop',
  'river-north',
  'lincoln-park',
  'wicker-park',
  'pilsen',
  'rogers-park',
  'oak-brook',
  'naperville',
  'aurora',
  'joliet',
  'evanston',
  'calumet-city',
].filter((id) => byId[id]);

test('the sample used for pair checks has enough stores', () => {
  assert.ok(SAMPLE_IDS.length >= 10, `only ${SAMPLE_IDS.length} sample stores found`);
});

for (let i = 0; i < SAMPLE_IDS.length; i += 1) {
  for (let j = i + 1; j < SAMPLE_IDS.length; j += 1) {
    const a = byId[SAMPLE_IDS[i]];
    const b = byId[SAMPLE_IDS[j]];
    test(`distance ${a.id} to ${b.id} is symmetric, positive and matches a second formula`, () => {
      const ab = distanceKm(a, b);
      const ba = distanceKm(b, a);
      assert.ok(Math.abs(ab - ba) < 1e-9);
      assert.ok(ab > 0);
      assert.ok(ab < 120, 'all stores are in the Chicago area');
      assert.ok(Math.abs(ab - reference(a, b)) < 0.01);
    });
  }
}

for (const store of stores.slice(0, 20)) {
  test(`distance from ${store.id} to itself is zero`, () => {
    assert.equal(distanceKm(store, store), 0);
    assert.equal(distanceKm(store, { lat: store.lat, lon: store.lon }), 0);
  });
}

// Triangle inequality over consecutive triples of the whole network.
for (let i = 0; i + 2 < stores.length && i < 60; i += 3) {
  const [a, b, c] = stores.slice(i, i + 3);
  test(`triangle inequality holds for ${a.id}, ${b.id}, ${c.id}`, () => {
    const ab = distanceKm(a, b);
    const bc = distanceKm(b, c);
    const ac = distanceKm(a, c);
    assert.ok(ac <= ab + bc + 1e-9);
    assert.ok(ab <= ac + bc + 1e-9);
    assert.ok(bc <= ab + ac + 1e-9);
  });
}

// Real straight-line distances between Chicago area centres (km). The sample coordinates are
// approximate area centres, so a 1 km tolerance is allowed.
const KNOWN = [
  ['the-loop', 'river-north', 1.0],
  ['the-loop', 'lincoln-park', 4.5],
  ['the-loop', 'rogers-park', 14.0],
  ['the-loop', 'pilsen', 3.8],
  ['lincoln-park', 'lakeview', 2.0],
  ['the-loop', 'naperville', 45.5],
  ['the-loop', 'joliet', 55.0],
];
for (const [from, to, km] of KNOWN) {
  test(`${from} to ${to} is about ${km} km`, (t) => {
    if (!byId[from] || !byId[to]) return t.skip('store not in sample');
    assert.ok(Math.abs(distanceKm(byId[from], byId[to]) - km) < 1, String(distanceKm(byId[from], byId[to])));
  });
}

// Geometry facts that hold anywhere on Earth.
const LATITUDE_STEPS = [0, 18, 41.88, 60, -33.9];
for (const lat of LATITUDE_STEPS) {
  test(`one degree north from latitude ${lat} is about 111.19 km`, () => {
    assert.ok(Math.abs(distanceKm({ lat, lon: 10 }, { lat: lat + 1, lon: 10 }) - 111.19) < 0.01);
  });
}

const LONGITUDE_LATS = [0, 30, 41.88, 60];
for (const lat of LONGITUDE_LATS) {
  test(`one degree east at latitude ${lat} shrinks with cos(latitude)`, () => {
    const km = distanceKm({ lat, lon: 0 }, { lat, lon: 1 });
    assert.ok(Math.abs(km - 111.19 * Math.cos(rad(lat))) < 0.05);
  });
}

test('antipodal points are half the circumference apart', () => {
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }) - Math.PI * R) < 1e-6);
  assert.ok(Math.abs(distanceKm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 }) - Math.PI * R) < 1e-6);
});

test('crossing the date line takes the short way', () => {
  const km = distanceKm({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 });
  assert.ok(Math.abs(km - 111.19) < 0.01);
});

const MILES = [
  [0, '0 miles'],
  [1, '0.6 miles'],
  [1.6, '1 mile'],
  [1.61, '1 mile'],
  [5, '3.1 miles'],
  [10, '6.2 miles'],
  [16.0934, '10 miles'],
  [42.195, '26.2 miles'],
  [100, '62.1 miles'],
  [0.05, '0 miles'],
  [0.08, '0 miles'],
  [0.09, '0.1 miles'],
];
for (const [km, text] of MILES) {
  test(`inMiles(${km}) is "${text}"`, () => {
    assert.equal(inMiles(km), text);
  });
}
