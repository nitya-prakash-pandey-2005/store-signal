import React, { memo } from 'react';
import usa from './usa.json';

const [areaLeft, areaTop, areaRight, areaBottom] = usa.area;
const [left, top, right, bottom] = usa.ground;
export const GROUND_SIZE = { x: left, y: top, width: right - left, height: bottom - top };

/** The whole country in simple lines. */
const Country = memo(function Country() {
  return (
    <>
      <path d={usa.country} className="land" />
      <path d={usa.borders} className="road border" />
      <path d={usa.interstates} className="road highway-edge" />
      <path d={usa.interstates} className="road highway" />
    </>
  );
});

/** Chicago and its suburbs in detail. Small roads appear only after zooming in. */
const City = memo(function City() {
  return (
    <>
      <clipPath id="city-area"><rect x={areaLeft} y={areaTop} width={areaRight - areaLeft} height={areaBottom - areaTop} /></clipPath>
      <g clipPath="url(#city-area)">
        <rect className="water" x={areaLeft} y={areaTop} width={areaRight - areaLeft} height={areaBottom - areaTop} />
        <path d={usa.land} className="shore shore-far" />
        <path d={usa.land} className="shore shore-near" />
        <path d={usa.land} className="land" />
        <g className="close-up">
          <path d={usa.urban} className="urban" />
          <path d={usa.city} className="city" />
          <path d={usa.counties} className="road county" />
          <path d={usa.rivers} className="road river" />
          <path d={usa.streets} className="road street-edge" />
          <path d={usa.streets} className="road street" />
          <path d={usa.mainRoads} className="road main-edge" />
          <path d={usa.mainRoads} className="road main" />
        </g>
        <path d={usa.highways} className="road highway-edge" />
        <path d={usa.highways} className="road highway" />
      </g>
    </>
  );
});

/** Zoom levels, in screen pixels for each map unit. One degree is 1000 units. */
const REGION = 0.12;
const FADE = 0.12;
/** Small roads start to show when the detailed part nearly fills the map. */
export const closeFrom = (width) => Math.min(0.6, Math.max(0.3, width / (areaRight - areaLeft) / 1.1));
const distanceName = (k, close) => (k < REGION ? 'country' : k < close ? 'region' : 'close');

/** Land, water and roads. It is drawn once and then only moved. */
export function Ground({ view, close }) {
  return (
    <g className={`ground-${distanceName(view.k, close)}`} style={{ '--close': Math.min(1, Math.max(0, (view.k - close) / FADE)) }} transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
      <Country />
      <City />
    </g>
  );
}

/** Finds free space, so that names never cover each other. */
export function createSpace({ width, height }) {
  const taken = [];
  const take = (box) => {
    const inside = box[0] > 2 && box[1] > 2 && box[2] < width - 2 && box[3] < height - 2;
    const free = inside && taken.every((t) => box[2] < t[0] || box[0] > t[2] || box[3] < t[1] || box[1] > t[3]);
    if (free) taken.push(box);
    return free;
  };
  return { take, block: (box) => taken.push(box) };
}

const LETTER = { city: 14, lake: 12, town: 7, near: 8, state: 11 };

/** Names of places and numbers of highways, where there is room. */
export function GroundLabels({ view, close: closeZoom, space }) {
  const at = (x, y) => [x * view.k + view.x, y * view.k + view.y];
  const close = view.k >= closeZoom;
  const places = (close ? usa.places : usa.farPlaces).filter((p) => view.k >= (close ? 0 : p[4]));
  return (
    <>
      {places.map(([name, mapX, mapY, kind]) => {
        const [x, y] = at(mapX, mapY);
        const half = (name.length * LETTER[kind]) / 2;
        const dotted = !close && kind !== 'state';
        return space.take([x - half, y - 14, x + half, y + (dotted ? 20 : 5)]) && (
          <g key={name}>
            {dotted && <circle className="place-dot" cx={x} cy={y} r="2.5" />}
            <text x={x} y={dotted ? y + 15 : y} className={`place place-${kind}`}>{name}</text>
          </g>
        );
      })}
      {close && usa.shields.map(([number, mapX, mapY], i) => {
        const [x, y] = at(mapX, mapY);
        const width = number.length > 2 ? 28 : 22;
        return space.take([x - width / 2, y - 8, x + width / 2, y + 8]) && (
          <g key={i} className="shield" transform={`translate(${x} ${y})`}>
            <rect x={-width / 2} y="-8" width={width} height="16" rx="4.5" />
            <text y="3.8">{number}</text>
          </g>
        );
      })}
    </>
  );
}
