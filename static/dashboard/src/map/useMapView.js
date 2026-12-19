import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const DRAG_START = 6;
const FLY_TIME = 1900;
// The flight runs once, not each time somebody opens the page again.
let flown = false;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Size, zoom and position of the map. It handles dragging, two fingers,
 * Ctrl and the wheel, and the buttons. `focus` holds the points that must be
 * visible at the start. `limits` is the ground that can be shown. `flyIn`
 * starts with the whole country and zooms in when the map comes into view.
 */
export function useMapView({ focus, limits, flyIn = false }) {
  const ref = useRef(null);
  const [size, setSize] = useState(null);
  const [view, setView] = useState(null);
  const [dragging, setDragging] = useState(false);
  const home = useRef(1);
  const live = useRef(null);
  const frame = useRef(0);
  const travelled = useRef(0);
  const touched = useRef(false);
  live.current = view;

  const clamp = useCallback(({ k, x, y }) => {
    const { width, height } = size;
    const scale = Math.min(Math.max(k, width / limits.width, height / limits.height), home.current * 9);
    const keep = (value, length, origin, full) => Math.min(-origin * scale, Math.max(length - (origin + full) * scale, value));
    return { k: scale, x: keep(x, width, limits.x, limits.width), y: keep(y, height, limits.y, limits.height) };
  }, [size, limits]);

  /** The view that shows every point of `focus`. */
  const homeView = useCallback(() => {
    const xs = focus.map((p) => p.x);
    const ys = focus.map((p) => p.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const side = size.width < 600 ? 46 : 120;
    const k = Math.min((size.width - side * 2) / Math.max(right - left, 60), (size.height - 110) / Math.max(bottom - top, 60));
    home.current = k;
    return clamp({ k, x: size.width / 2 - ((left + right) / 2) * k, y: (size.height + 46) / 2 - ((top + bottom) / 2) * k });
  }, [size, focus, clamp]);

  /** As much ground as fits, with the stores in the middle where possible. */
  const wholeView = useCallback(() => {
    const { k } = clamp({ k: 0, x: 0, y: 0 });
    const middle = focus.reduce((sum, p) => sum + p.x, 0) / (focus.length || 1);
    return clamp({ k, x: size ? size.width / 2 - middle * k : 0, y: 0 });
  }, [clamp, focus, size]);

  /** Moves to another view. Zoom changes evenly, and the goal stays in sight. */
  const flyTo = useCallback((goal, time) => {
    const from = live.current;
    cancelAnimationFrame(frame.current);
    if (!from || calm() || time === 0) { setView(goal); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / time);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      const k = from.k * (goal.k / from.k) ** eased;
      // The one point that both views show at the same place stays there.
      const part = Math.abs(goal.k - from.k) < 1e-6 ? eased : (k - from.k) / (goal.k - from.k);
      setView(clamp({ k, x: from.x + (goal.x - from.x) * part, y: from.y + (goal.y - from.y) * part }));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [clamp]);

  const fit = useCallback(() => flyTo(homeView(), 900), [flyTo, homeView]);
  const showAll = useCallback(() => flyTo(wholeView(), 900), [flyTo, wholeView]);

  useLayoutEffect(() => {
    const node = ref.current;
    const measure = () => setSize((s) => (s?.width === node.clientWidth && s.height === node.clientHeight ? s : { width: node.clientWidth, height: node.clientHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // New tickets must not move the map while a person is looking at it.
  const started = useRef(null);
  useEffect(() => {
    if (!size || !focus.length || started.current === size) return undefined;
    const first = !started.current;
    started.current = size;
    const goal = homeView();
    if (!flyIn || flown || !first || calm()) {
      setView(goal);
      return undefined;
    }
    setView(wholeView());
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      flown = true;
      setTimeout(() => { if (!touched.current) flyTo(homeView(), FLY_TIME); }, 350);
    }, { threshold: 0.5 });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  /** Zooms while the point of the map under (cx, cy) moves to (tx, ty). */
  const zoomAt = useCallback((from, k, cx, cy, tx = cx, ty = cy) => {
    const next = clamp({ ...from, k });
    return clamp({ k: next.k, x: tx - ((cx - from.x) / from.k) * next.k, y: ty - ((cy - from.y) / from.k) * next.k });
  }, [clamp]);

  const zoomTo = useCallback((factor, at, middle = false) => {
    touched.current = true;
    const from = live.current;
    const point = at ?? { x: size.width / 2, y: size.height / 2 };
    const target = middle ? { x: size.width / 2, y: size.height / 2.4 } : point;
    const start = performance.now();
    cancelAnimationFrame(frame.current);
    const step = (now) => {
      const t = calm() ? 1 : Math.min(1, (now - start) / 240);
      const eased = 1 - (1 - t) ** 3;
      setView(zoomAt(from, from.k * factor ** eased, point.x, point.y, point.x + (target.x - point.x) * eased, point.y + (target.y - point.y) * eased));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [size, zoomAt]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    if (!size) return undefined;
    const node = ref.current;
    const fingers = new Map();
    const place = (e) => {
      const box = node.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const down = (e) => {
      if (e.target.closest('[data-map-control]')) return;
      cancelAnimationFrame(frame.current);
      touched.current = true;
      if (!fingers.size) travelled.current = 0;
      fingers.set(e.pointerId, place(e));
    };
    const moveTo = (e) => {
      const before = fingers.get(e.pointerId);
      if (!before) return;
      const now = place(e);
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, now);
      if (other) {
        const gap = (p) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
        const middle = (p) => [(p.x + other.x) / 2, (p.y + other.y) / 2];
        travelled.current = DRAG_START + 1;
        setView((v) => zoomAt(v, (v.k * gap(now)) / gap(before), ...middle(before), ...middle(now)));
        return;
      }
      travelled.current += Math.abs(now.x - before.x) + Math.abs(now.y - before.y);
      if (travelled.current <= DRAG_START) return;
      setDragging(true);
      setView((v) => clamp({ ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }));
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      setDragging(false);
    };
    const wheel = (e) => {
      // Without Ctrl the wheel scrolls the page, as people expect.
      if (!e.ctrlKey) return;
      e.preventDefault();
      const { x, y } = place(e);
      setView((v) => zoomAt(v, v.k * Math.exp(-e.deltaY * 0.01), x, y));
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointermove', moveTo);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('wheel', wheel);
      window.removeEventListener('pointermove', moveTo);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [size, clamp, zoomAt]);

  return {
    ref,
    size,
    view,
    dragging,
    zoomed: view ? view.k / home.current : 1,
    fit,
    showAll,
    zoomTo,
    wasDragged: () => travelled.current > DRAG_START,
  };
}
