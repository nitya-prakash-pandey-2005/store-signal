import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LEVELS, SEVERITY } from '../../../../src/domain/severity.js';
import { groupPins, isCovered, project, workByStore, workTitle, workType } from '../../../../src/domain/storemap.js';
import { Ground, GROUND_SIZE, GroundLabels, closeFrom, createSpace } from './Ground.jsx';
import { TYPES, TypeIcon } from './types.jsx';
import { useMapView } from './useMapView.js';
import { WorkCard } from './WorkCard.jsx';

const MOVING = ['WAITING_FOR_STORE', 'APPROVED', 'SENT'];
const JOIN_DISTANCE = 27;
const NARROW = 600;
const ZOOM_BUTTONS = 196;
const PIN = 'M19 47C16 37 3 31 3 18.5a16 16 0 0 1 32 0C35 31 22 37 19 47z';
const hasMouse = matchMedia('(hover: hover)').matches;

/** The ground that can be shown. Stores in other countries get some space around them. */
function groundFor(points) {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [wide, high] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const space = Math.max(wide, high, 200);
  return { x: left - space, y: top - space, width: wide + space * 2, height: high + space * 2 };
}

/** Lines between stores with the same problem, and from a helper to the store that asked. */
function connections(ids, work) {
  return ids.flatMap((id) => {
    const item = work.get(id)?.[0];
    if (!item) return [];
    const { kind, doc, severity } = item;
    if (kind === 'request') return doc.donorId ? [{ from: doc.donorId, to: id, severity, helper: true }] : [];
    return (doc.storeIds ?? []).filter((other) => other !== id).map((other) => ({ from: id, to: other, severity }));
  });
}

/** A name goes right, left or below its pin. Without room it is left out. */
function nameSpot({ x, y }, name, space) {
  const width = name.length * 7.8;
  return [[22, -33], [-22 - width, -33], [-width / 2, 5]]
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .find((s) => space.take([s.x, s.y, s.x + width, s.y + 16]));
}

const at = ({ x, y }) => ({ transform: `translate(${x}px, ${y}px)` });

/** All stores on a real map. Color shows the severity, the icon shows the type. */
export function StoreMap({ network, queue, onStore, main = true }) {
  const { stores, requests } = network;
  const [open, setOpen] = useState(null);
  const [spot, setSpot] = useState(null);
  const card = useRef(null);

  const work = useMemo(() => workByStore(queue), [queue]);
  const points = useMemo(() => new Map(stores.map((s) => [s.id, project(s)])), [stores]);
  const areas = useMemo(() => new Map(stores.map((s) => [s.id, s.area])), [stores]);
  const areaOf = (id) => areas.get(id) ?? 'A store';
  const covered = useMemo(() => stores.every(isCovered), [stores]);
  const limits = useMemo(() => (covered ? GROUND_SIZE : groundFor([...points.values()])), [covered, points]);
  const focus = useMemo(() => {
    const busy = [...work.keys()].filter((id) => points.has(id));
    return (busy.length > 2 ? busy : [...points.keys()]).map((id) => points.get(id));
  }, [work, points]);
  const { ref, size, view, dragging, zoomed, fit, showAll, zoomTo, wasDragged } = useMapView({ focus, limits, flyIn: main && covered });

  const toScreen = (id) => {
    const p = points.get(id);
    return { x: p.x * view.k + view.x, y: p.y * view.k + view.y };
  };
  const visible = ({ x, y }) => x > -20 && x < size.width + 20 && y > -20 && y < size.height + 50;

  const groups = view ? groupPins([...work].filter(([id]) => points.has(id)).map(([id, [item]]) => ({ id, severity: item.severity, ...toScreen(id) })), JOIN_DISTANCE) : [];
  // After zooming, the card follows the pin that now holds its store.
  const group = open && groups.find((g) => g.ids.includes(open.id));
  const shown = open && (group ? group.ids : [open.id]);
  const narrow = size?.width < NARROW;
  const close = size ? closeFrom(size.width) : 1;
  const anchor = shown && view && points.has(open.id) ? (group ?? toScreen(open.id)) : null;

  useLayoutEffect(() => {
    if (!anchor || !card.current || narrow) return;
    const { offsetWidth: width, offsetHeight: height } = card.current;
    const gap = group ? 24 : 16;
    const right = anchor.x + gap;
    const y = Math.max(8, Math.min(size.height - height - 8, anchor.y - height / 2 - (group ? 24 : 0)));
    // The zoom buttons stay free.
    const edge = size.width - (y < ZOOM_BUTTONS ? 60 : 8);
    const x = Math.max(8, right + width > edge ? anchor.x - gap - width : right);
    if (spot?.x !== x || spot?.y !== y) setSpot({ x, y });
  });

  const hover = (id) => ({
    onPointerEnter: (e) => { if (e.pointerType === 'mouse' && !open?.fixed && !dragging) setOpen({ id }); },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse') setOpen((o) => (o?.fixed ? o : null)); },
    onFocus: (e) => { if (e.target.matches(':focus-visible')) setOpen((o) => (o?.fixed ? o : { id })); },
    onClick: (e) => {
      e.stopPropagation();
      if (!wasDragged()) setOpen({ id, fixed: true });
    },
  });
  const pick = (id) => {
    zoomTo(Math.max(1.8, 5 / zoomed), toScreen(id), true);
    setOpen({ id, fixed: true });
  };
  const zoomIn = () => {
    const [first] = groups;
    if (zoomed < 1.05 && first) zoomTo(zoomed < 0.5 ? 2.6 : 2, first, true);
    else zoomTo(1.7);
  };

  const space = size && createSpace(size);
  space?.block([size.width - 64, 0, size.width, ZOOM_BUTTONS]);
  for (const g of groups) space.block([g.x - 20, g.y - 48, g.x + 20, g.y + 4]);
  const names = groups.filter((g) => g.ids.length === 1 && visible(g)).map((g) => ({ id: g.ids[0], spot: nameSpot(g, areaOf(g.ids[0]), space) })).filter((n) => n.spot);
  const quiet = view && (view.k >= close * 0.5 || !covered) ? stores.filter((s) => !work.has(s.id)).map((s) => ({ ...s, ...toScreen(s.id) })).filter(visible) : [];
  const lines = shown ? connections(shown, work).filter((l) => points.has(l.from) && points.has(l.to)) : [];
  const transfers = requests.filter((r) => MOVING.includes(r.status) && r.donorId && !lines.some((l) => l.helper && l.to === r.storeId));
  const typesInUse = Object.keys(TYPES).filter((type) => queue.some((item) => workType(item) === type));

  return (
    <>
      <div
        ref={ref}
        className={`map${covered ? '' : ' map-plain'}${zoomed > 1.05 ? ' map-zoomed' : ''}${dragging ? ' map-dragging' : ''}`}
        role="group"
        aria-label="Map of all stores"
        onClick={() => { if (!wasDragged()) setOpen(null); }}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null); }}
      >
        {view && (
          <>
            <svg className="map-ground" aria-hidden="true">
              {covered && <Ground view={view} close={close} />}
              {covered && <GroundLabels view={view} close={close} space={space} />}
              {zoomed > 1.5 && quiet.map((s) => space.take([s.x - s.area.length * 3.3, s.y + 9, s.x + s.area.length * 3.3, s.y + 24]) && <text key={s.id} x={s.x} y={s.y + 20} className="place place-town">{s.area}</text>)}
              {transfers.map((r) => {
                const [a, b] = [toScreen(r.donorId), toScreen(r.storeId)];
                return <line key={r.id} className="link-line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
              })}
              {lines.map((l) => {
                const [a, b] = [toScreen(l.from), toScreen(l.to)];
                return (
                  <g key={`${l.from}-${l.to}`} className={`link-active stroke-${l.severity}`}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                    {l.helper && <circle cx={a.x} cy={a.y} r="9" />}
                  </g>
                );
              })}
            </svg>
            {quiet.map((s) => (
              <button key={s.id} tabIndex={-1} className={`dot${s.open ? '' : ' dot-closed'}${open?.id === s.id ? ' dot-on' : ''}`} style={at(s)} aria-label={`${s.area}, ${s.open ? 'no open problems' : 'closed'}`} {...hover(s.id)} />
            ))}
            {groups.filter(visible).map((g) => {
              const [item] = work.get(g.ids[0]);
              const label = g.ids.length > 1 ? `${g.ids.length} stores with problems: ${g.ids.map(areaOf).join(', ')}` : `${areaOf(g.ids[0])}, ${SEVERITY[g.severity].name}, ${workTitle(item)}`;
              return (
                <button key={g.ids[0]} className={`pin pin-${g.severity}${group === g ? ' pin-on' : ''}`} style={{ ...at(g), zIndex: group === g ? 20 : 5 + Math.round((g.y / size.height) * 8) }} aria-label={label} {...hover(g.ids[0])}>
                  <svg viewBox="0 0 38 48" aria-hidden="true">
                    <path className="pin-body" d={PIN} />
                    <path className="pin-icon" transform="translate(8.5 8) scale(.875)" d={TYPES[workType(item)].path} />
                  </svg>
                  {g.ids.length > 1 && <b>{g.ids.length}</b>}
                </button>
              );
            })}
            {names.map((n) => <span key={n.id} className="pin-name" style={at(n.spot)}>{areaOf(n.id)}</span>)}
          </>
        )}
        <div className="map-zoom" data-map-control onClick={(e) => e.stopPropagation()}>
          <button aria-label="Zoom in" onClick={zoomIn}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg></button>
          <button aria-label="Zoom out" onClick={() => zoomTo(zoomed > 1.3 ? 1 / 1.7 : 1 / 2.6)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg></button>
          <button aria-label="Show the whole country" onClick={() => { setOpen(null); showAll(); }}><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c5 4 5 10 0 14M10 3c-5 4-5 10 0 14" /></svg></button>
          <button aria-label="Show all problems" onClick={() => { setOpen(null); fit(); }}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /></svg></button>
        </div>
        {anchor && (
          <div onClick={(e) => e.stopPropagation()}>
            <WorkCard cardRef={card} ids={shown} work={work} areaOf={areaOf} fixed={open.fixed} box={narrow} style={narrow || !spot ? undefined : { left: spot.x, top: spot.y }} onClose={() => setOpen(null)} onPick={pick} onOpenStore={onStore} />
          </div>
        )}
      </div>
      {main && (
        <div className="map-legend">
          <ul aria-label="Pin color">
            {LEVELS.map((level) => <li key={level}><i className={`round-${level}`} />{SEVERITY[level].name}</li>)}
            <li><i className="key-quiet" />No problem</li>
          </ul>
          {typesInUse.length > 0 && <ul aria-label="Pin icon">{typesInUse.map((type) => <li key={type}><TypeIcon type={type} />{TYPES[type].name}</li>)}</ul>}
        </div>
      )}
    </>
  );
}

export const mapHint = hasMouse ? 'Point at a pin to see the problem' : 'Tap a pin to see the problem';
