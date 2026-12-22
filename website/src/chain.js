/**
 * The demo chain, read from the app's own sample data so the site shows exactly what the app shows.
 * Brightfork Burgers and its 120 stores are invented for the demo.
 */
import { sampleStock, sampleStores } from '../../src/data/sample.js';

export const BATCH = 'BE-203';

const stores = sampleStores();
const stock = new Map(sampleStock(stores).map((s) => [s.storeId, s.items]));

export const STORES = stores.map((s) => ({
  id: s.id,
  area: s.area,
  lat: s.lat,
  lon: s.lon,
  heldBatch: stock.get(s.id)?.beef?.batch === BATCH,
}));

export const HELD_COUNT = STORES.filter((s) => s.heldBatch).length;

export const byArea = (area) => STORES.find((s) => s.area === area);

/** The part of the chain the story happens in: Chicago's North Side and downtown. */
export const VIEW = { minLat: 41.855, maxLat: 41.995, minLon: -87.765, maxLon: -87.585 };

export const inView = (s) => s.lat >= VIEW.minLat && s.lat <= VIEW.maxLat && s.lon >= VIEW.minLon && s.lon <= VIEW.maxLon;

/** Simple equirectangular projection of VIEW, scaled by cos(latitude), filling width x height. */
export function project(width, height) {
  const { minLat, maxLat, minLon, maxLon } = VIEW;
  const k = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const sx = width / ((maxLon - minLon) * k), sy = height / (maxLat - minLat);
  const scale = Math.max(sx, sy);
  const offX = (width - (maxLon - minLon) * k * scale) / 2, offY = (height - (maxLat - minLat) * scale) / 2;
  return (lat, lon) => [offX + (lon - minLon) * k * scale, offY + (maxLat - lat) * scale];
}

/** Rough Lake Michigan shoreline, north to south, for the backdrop only. */
export const SHORE = [
  [42.12, -87.73], [42.06, -87.68], [42.02, -87.665], [41.99, -87.652], [41.96, -87.643],
  [41.93, -87.632], [41.9, -87.617], [41.88, -87.612], [41.86, -87.608], [41.83, -87.6],
  [41.8, -87.579], [41.77, -87.56], [41.74, -87.54], [41.71, -87.525], [41.68, -87.515],
  [41.64, -87.48], [41.6, -87.42], [41.5, -87.38],
];
