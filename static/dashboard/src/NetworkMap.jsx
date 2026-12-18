import React, { useMemo } from 'react';
import { SEVERITY } from '../../../src/domain/severity.js';
import { SHAPES } from './Severity.jsx';

const SIZE = { width: 720, height: 520, pad: 44 };
const MOVING = ['WAITING_FOR_STORE', 'APPROVED', 'SENT'];

/** Places stores by their real position, with north at the top. */
function project(stores) {
  const lats = stores.map((s) => s.lat);
  const lons = stores.map((s) => s.lon);
  const [minLat, maxLat, minLon, maxLon] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const scale = (value, min, max, length) => ((value - min) / (max - min || 1)) * length;
  return new Map(
    stores.map((s) => [
      s.id,
      {
        x: SIZE.pad + scale(s.lon, minLon, maxLon, SIZE.width - SIZE.pad * 2),
        y: SIZE.height - SIZE.pad - scale(s.lat, minLat, maxLat, SIZE.height - SIZE.pad * 2),
      },
    ]),
  );
}

/** The worst open issue at each store. */
export function levelsByStore(queue) {
  const levels = new Map();
  for (const { doc, severity } of queue) {
    for (const id of doc.storeIds ?? [doc.storeId]) if (!levels.has(id)) levels.set(id, severity);
  }
  return levels;
}

const SPOTS = [
  { dx: 13, dy: 5, anchor: 'start' },
  { dx: -13, dy: 5, anchor: 'end' },
  { dx: 0, dy: -13, anchor: 'middle' },
  { dx: 0, dy: 24, anchor: 'middle' },
];
const LETTER = 8;

/**
 * Finds room for each name, most serious stores first. A name that does not
 * fit is left out. The store can still be opened, and hovering shows its name.
 */
function placeNames(stores, points) {
  const taken = [];
  const placed = new Map();
  for (const store of stores) {
    const { x, y } = points.get(store.id);
    const width = store.area.length * LETTER;
    for (const spot of SPOTS) {
      const left = x + spot.dx - { start: 0, end: width, middle: width / 2 }[spot.anchor];
      const box = { left, right: left + width, top: y + spot.dy - 14, bottom: y + spot.dy + 4 };
      const fits = box.left > 0 && box.right < SIZE.width && box.top > 0 && box.bottom < SIZE.height;
      const free = taken.every((t) => box.right < t.left || box.left > t.right || box.bottom < t.top || box.top > t.bottom);
      if (fits && free) {
        taken.push(box);
        placed.set(store.id, spot);
        break;
      }
    }
  }
  return placed;
}

export function NetworkMap({ network, storeLevels, selected, onSelect }) {
  const points = useMemo(() => project(network.stores), [network.stores]);
  const routes = network.requests.filter((r) => MOVING.includes(r.status) && r.donorId);
  const involved = new Set(routes.flatMap((r) => [r.storeId, r.donorId]));
  const rank = (s) => (storeLevels.has(s.id) ? SEVERITY[storeLevels.get(s.id)].rank : 9);
  const names = placeNames(
    network.stores
      .filter((s) => !s.open || storeLevels.has(s.id) || involved.has(s.id) || s.id === selected)
      .sort((a, b) => rank(a) - rank(b)),
    points,
  );

  return (
    <svg className="map" viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} role="group" aria-label="Map of all stores">
      {routes.map((r) => {
        const from = points.get(r.donorId);
        const to = points.get(r.storeId);
        return <line key={r.id} className={`route route-${r.status.toLowerCase()}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />;
      })}
      {[...network.stores].sort((a, b) => rank(b) - rank(a)).map((store) => {
        const { x, y } = points.get(store.id);
        const level = storeLevels.get(store.id);
        const state = !store.open ? 'closed' : (level ?? 'clear');
        const text = !store.open ? 'closed' : level ? `${level} severity` : 'no open issues';
        const name = names.get(store.id);
        return (
          <g
            key={store.id}
            className={`store store-${state}${selected === store.id ? ' store-selected' : ''}`}
            transform={`translate(${x} ${y})`}
            role="button"
            tabIndex={0}
            aria-label={`${store.name}, ${text}`}
            onClick={() => onSelect(store.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(store.id);
              }
            }}
          >
            <circle className="hit" r="14" />
            {store.open && level ? <g className={`mark sev-${level}`} transform="translate(-9 -9) scale(1.125)">{SHAPES[level]}</g> : <circle className="dot" r={network.stores.length > 60 ? 4 : 5} />}
            <title>{store.area}</title>
            {name && <text x={name.dx} y={name.dy} textAnchor={name.anchor}>{store.area}</text>}
          </g>
        );
      })}
    </svg>
  );
}
