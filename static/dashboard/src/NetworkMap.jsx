import React, { useMemo } from 'react';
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

export function NetworkMap({ network, storeLevels, selected, onSelect }) {
  const points = useMemo(() => project(network.stores), [network.stores]);
  const routes = network.requests.filter((r) => MOVING.includes(r.status) && r.donorId);
  const involved = new Set(routes.flatMap((r) => [r.storeId, r.donorId]));

  return (
    <svg className="map" viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} role="group" aria-label="Map of all stores">
      {routes.map((r) => {
        const from = points.get(r.donorId);
        const to = points.get(r.storeId);
        return <line key={r.id} className={`route route-${r.status.toLowerCase()}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />;
      })}
      {network.stores.map((store) => {
        const { x, y } = points.get(store.id);
        const level = storeLevels.get(store.id);
        const state = !store.open ? 'closed' : (level ?? 'clear');
        const text = !store.open ? 'closed' : level ? `${level} severity` : 'no open issues';
        const showName = state !== 'clear' || involved.has(store.id) || selected === store.id;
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
            {store.open && level ? <g className={`mark sev-${level}`} transform="translate(-9 -9) scale(1.125)">{SHAPES[level]}</g> : <circle className="dot" r="5" />}
            {showName && <text x={x > SIZE.width - 130 ? -13 : 13} y="4" textAnchor={x > SIZE.width - 130 ? 'end' : 'start'}>{store.area}</text>}
          </g>
        );
      })}
    </svg>
  );
}
