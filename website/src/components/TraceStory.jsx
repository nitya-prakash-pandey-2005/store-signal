import { useEffect, useMemo, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { RotateCcw } from 'lucide-react';
import { sampleStock, sampleStores } from '../../../src/data/sample.js';
import { recallPack } from '../../../src/domain/recall.js';
import { suspectLots } from '../../../src/domain/trace.js';

/**
 * "Two reports, one cause", computed live in the browser by the app's own trace.js and recall.js
 * on the invented 120-store sample chain. Nothing in this animation is typed in by hand.
 */
const W = 640;
const H = 520;
const REPORTERS = ['lincoln-park', 'wrigleyville'];

function useStory() {
  return useMemo(() => {
    const stores = sampleStores();
    const stock = sampleStock(stores);
    const now = Date.UTC(2026, 11, 18, 23, 52);
    const reports = REPORTERS.map((storeId, i) => ({
      id: `r${i}`, storeId, category: 'food-safety', itemKey: 'beef', batch: 'BE-203', status: 'OPEN', createdAt: now - (1 - i) * 7 * 60_000,
    }));
    const { suspects } = suspectLots({ reports, stock, now, limit: 3 });
    const top = suspects[0];
    const pack = recallPack({ itemKey: top.itemKey, batch: top.batch, stock, stores, chain: 'Brightfork Burgers' });
    const lats = stores.map((s) => s.lat), lons = stores.map((s) => s.lon);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const k = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
    const pad = 28;
    const scale = Math.min((W - pad * 2) / ((maxLon - minLon) * k), (H - pad * 2) / (maxLat - minLat));
    const ox = (W - (maxLon - minLon) * k * scale) / 2, oy = (H - (maxLat - minLat) * scale) / 2;
    const at = (s) => [ox + (s.lon - minLon) * k * scale, oy + (maxLat - s.lat) * scale];
    const exposed = new Set(top.exposed);
    const points = stores.map((s) => ({ ...s, xy: at(s), reporter: REPORTERS.includes(s.id), exposed: exposed.has(s.id) }));
    // Warn the nearest stores first, as head office would.
    const [cx, cy] = at(stores.find((s) => s.id === REPORTERS[0]));
    const order = new Map(points.filter((p) => p.exposed).sort((a, b) => Math.hypot(a.xy[0] - cx, a.xy[1] - cy) - Math.hypot(b.xy[0] - cx, b.xy[1] - cy)).map((p, i) => [p.id, i]));
    const rows = pack.holdersCsv.split('\r\n');
    return { points, order, suspects, top, pack, rows };
  }, []);
}

export default function TraceStory() {
  const { points, order, suspects, top, pack, rows } = useStory();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-120px' });
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(reduce ? 4 : 0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!inView) return undefined;
    if (reduce) { setPhase(4); return undefined; }
    setPhase(0);
    const steps = [[1, 300], [2, 1500], [3, 2900], [4, 4900]].map(([p, t]) => setTimeout(() => setPhase(p), t));
    return () => steps.forEach(clearTimeout);
  }, [inView, reduce, run]);

  const reporters = points.filter((p) => p.reporter);
  const lot = [W - 80, 46];
  const name = (s) => `${s.itemKey === 'beef' ? 'Beef' : s.itemKey[0].toUpperCase() + s.itemKey.slice(1)} ${s.batch}`;

  return (
    <div ref={ref} className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <div className="frame keep-dark relative overflow-hidden p-3 sm:p-4">
        <div className="absolute left-5 top-4 z-10 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-red-500" /> Reported sour beef</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" /> Holds the lot, warned</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-zinc-600" /> Not affected</span>
        </div>
        <button type="button" onClick={() => setRun((r) => r + 1)} className="magnetic absolute right-4 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:border-brand hover:text-white">
          <RotateCcw className="size-3.5" /> Replay
        </button>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-6 h-auto w-full" role="img"
          aria-label={`Map of the 120 sample stores. Lincoln Park and Wrigleyville report sour beef. ${name(top)} explains both reports; ${top.exposed.length} more stores hold it and are warned.`}>
          <defs>
            <radialGradient id="lotGlow"><stop offset="0%" stopColor="#f97316" stopOpacity="0.55" /><stop offset="100%" stopColor="#f97316" stopOpacity="0" /></radialGradient>
          </defs>
          {phase >= 2 && reporters.map((p, i) => (
            <line key={p.id} x1={p.xy[0]} y1={p.xy[1]} x2={lot[0]} y2={lot[1]} stroke="#ef4444" strokeWidth="1.6" strokeDasharray="5 5" className="ss-march" style={{ opacity: 0.85, animationDelay: `${i * 120}ms` }} />
          ))}
          {phase >= 3 && points.filter((p) => p.exposed).map((p) => (
            <line key={`w-${p.id}`} x1={lot[0]} y1={lot[1]} x2={p.xy[0]} y2={p.xy[1]} stroke="#f97316" strokeWidth="0.7"
              style={{ opacity: 0, animation: `ss-fade-in 400ms ease-out ${order.get(p.id) * 45}ms forwards` }} />
          ))}
          {points.map((p) => {
            const lit = p.reporter ? phase >= 1 : p.exposed && phase >= 3;
            const fill = p.reporter ? '#ef4444' : p.exposed ? '#f97316' : '#52525b';
            return (
              <g key={p.id}>
                {p.reporter && phase >= 1 && <circle cx={p.xy[0]} cy={p.xy[1]} r="6" fill="none" stroke="#ef4444" className="ss-ping" />}
                <circle cx={p.xy[0]} cy={p.xy[1]} r={p.reporter ? 5.5 : 3.4}
                  fill={lit ? fill : '#3f3f46'}
                  style={{ transition: `fill 350ms ease ${p.exposed ? order.get(p.id) * 45 : 0}ms` }} />
              </g>
            );
          })}
          {phase >= 1 && reporters.map((p, i) => (
            <text key={`t-${p.id}`} x={p.xy[0] + (i ? 10 : -10)} y={p.xy[1] - 9} textAnchor={i ? 'start' : 'end'} className="fill-white text-[12px] font-semibold" style={{ animation: 'ss-fade-in 400ms ease-out forwards' }}>
              {p.area}
            </text>
          ))}
          {phase >= 2 && (
            <g style={{ animation: 'ss-fade-in 500ms ease-out forwards' }}>
              <circle cx={lot[0]} cy={lot[1]} r="54" fill="url(#lotGlow)" />
              <rect x={lot[0] - 62} y={lot[1] - 19} width="124" height="38" rx="19" fill="#18181b" stroke="#f97316" strokeWidth="1.5" />
              <text x={lot[0]} y={lot[1] + 5} textAnchor="middle" className="fill-white text-[14px] font-bold">Lot {top.batch}</text>
            </g>
          )}
        </svg>
        <p className="px-2 pb-1 text-[11px] text-zinc-500">Computed live in your browser by the app&apos;s own <code>trace.js</code> on the invented 120-store sample chain.</p>
      </div>

      <div className="space-y-5">
        <div className="frame p-6">
          <p className="kicker">Suspect lots, ranked</p>
          <ol className="mt-4 space-y-3">
            {suspects.map((s, i) => (
              <li key={s.lot} className="transition-all duration-500" style={{ opacity: phase >= 2 ? 1 : 0.15, transform: phase >= 2 ? 'none' : 'translateY(6px)', transitionDelay: `${i * 120}ms` }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={i === 0 ? 'font-semibold text-white' : 'text-zinc-400'}>{i === 0 && <span className="text-brand">Most likely: </span>}{name(s)}</span>
                  <span className="text-xs tabular-nums text-zinc-400">{s.explains.length} of 2 stores · held at {s.storesHolding}</span>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-zinc-500">{top.why}</p>
        </div>

        <div className="frame p-6">
          <div className="flex items-baseline justify-between">
            <p className="kicker">Stores to warn</p>
            <p className="display text-gradient text-5xl tabular-nums">{phase >= 3 ? top.exposed.length : 0}</p>
          </div>
          <p className="mt-2 text-sm text-zinc-400">They hold {name(top)} but have not reported yet. Head office warns them before a customer gets sick.</p>
        </div>

        <div className="frame overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
            <p className="kicker">Recall pack · CSV</p>
            <span className="text-[11px] text-zinc-500">{pack.stores.length} stores · FSMA 204 columns</span>
          </div>
          <pre className="max-h-44 overflow-hidden px-5 py-3 font-mono text-[10.5px] leading-relaxed text-zinc-300">
            {rows.slice(0, 7).map((r, i) => (
              <div key={i} className="truncate" style={{ opacity: phase >= 4 ? 1 : 0, transition: `opacity 300ms ease ${i * 160}ms` }}>{r.replaceAll('"', '')}</div>
            ))}
          </pre>
          <p className="border-t border-white/10 px-5 py-2 text-[10.5px] text-zinc-500">{pack.ftl}. {pack.gaps[0]} Demo aid, not a compliance certification.</p>
        </div>
      </div>
    </div>
  );
}
