import { Pause, Play } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { BATCH, HELD_COUNT, SHORE, STORES, byArea, inView, project } from '../chain.js';

const W = 560;
const H = 640;

/** The story of the film, on the real sample chain: detect, contain, recover. Loops. */
const STEPS = [
  { at: 0, text: 'Friday 5:45 PM. 120 stores, all quiet.' },
  { at: 1, text: 'Lincoln Park: sour beef, batch BE-203. Critical.' },
  { at: 2, text: `Batch ${BATCH} held at all ${HELD_COUNT} stores that have it.` },
  { at: 3, text: 'Wrigleyville reports the same batch: one chain-wide incident.' },
  { at: 4, text: 'Old Town, 1.1 miles away, sends 6 lb of safe beef.' },
];

export default function ChainMap() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? 4 : 0);
  const [paused, setPaused] = useState(Boolean(reduce));

  useEffect(() => {
    if (paused) return undefined;
    const t = setInterval(() => setStep((s) => (s + 1) % 6), 2600);
    return () => clearInterval(t);
  }, [paused]);

  const p = useMemo(() => project(W, H), []);
  const pts = useMemo(() => STORES.filter(inView).map((s) => ({ ...s, xy: p(s.lat, s.lon) })), [p]);
  const lp = p(byArea('Lincoln Park').lat, byArea('Lincoln Park').lon);
  const wv = p(byArea('Wrigleyville').lat, byArea('Wrigleyville').lon);
  const ot = p(byArea('Old Town').lat, byArea('Old Town').lon);

  const shore = SHORE.map(([la, lo]) => p(la, lo));
  const lake = `M ${shore.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')} L ${W} ${H} L ${W} 0 Z`;
  const s = Math.min(step, 4);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label={`Map of the 120 stores of the invented Brightfork Burgers chain around Chicago. ${STEPS[s].text}`}>
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lake" x1="0" x2="1">
            <stop offset="0%" stopColor="#0b1a2e" />
            <stop offset="100%" stopColor="#081322" />
          </linearGradient>
        </defs>

        <path d={lake} fill="url(#lake)" />
        <path d={`M ${shore.map(([x, y]) => `${x} ${y}`).join(' L ')}`} fill="none" stroke="#1e3a5f" strokeWidth="1.2" />
        <text x={W - 20} y={H * 0.14} textAnchor="end" className="fill-sky-200/30 text-[11px] tracking-[0.3em]">LAKE MICHIGAN</text>
        <text x="20" y="28" className="fill-zinc-500 text-[11px] tracking-[0.2em]">CHICAGO · NORTH SIDE AND DOWNTOWN</text>

        {pts.map((st) => {
          const held = s >= 2 && st.heldBatch;
          return (
            <motion.circle key={st.id} cx={st.xy[0]} cy={st.xy[1]} r={held ? 6 : 5}
              initial={false}
              animate={{ fill: held ? '#f59e0b' : '#e4e4e7', opacity: held ? 1 : 0.55 }}
              transition={{ duration: 0.5, delay: held ? (st.lat * 1000) % 0.6 : 0 }} />
          );
        })}

        {/* Lincoln Park */}
        <Pulse on={s >= 1} x={lp[0]} y={lp[1]} color="#ef4444" />
        {/* Wrigleyville + the batch link */}
        <Pulse on={s >= 3} x={wv[0]} y={wv[1]} color="#ef4444" />
        <AnimatePresence>
          {s >= 3 && (
            <motion.g key="link" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <line x1={lp[0]} y1={lp[1]} x2={wv[0]} y2={wv[1]} stroke="#ef4444" strokeWidth="2.4" strokeDasharray="6 6" className="ss-march" />
              <g transform={`translate(${(lp[0] + wv[0]) / 2 + 12} ${(lp[1] + wv[1]) / 2})`}>
                <rect x="0" y="-11" width="96" height="22" rx="5" fill="#dc2626" />
                <text x="48" y="4" textAnchor="middle" className="fill-white text-[11px] font-semibold">Batch {BATCH}</text>
              </g>
            </motion.g>
          )}
        </AnimatePresence>

        {/* Old Town sends safe beef */}
        <AnimatePresence>
          {s >= 4 && (
            <motion.g key="transfer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <circle cx={ot[0]} cy={ot[1]} r="22" fill="url(#glow)" />
              <circle cx={ot[0]} cy={ot[1]} r="6" fill="#22c55e" stroke="#052e16" strokeWidth="2" />
              <path d={`M ${ot[0]} ${ot[1]} Q ${ot[0] - 50} ${(ot[1] + lp[1]) / 2} ${lp[0]} ${lp[1]}`} pathLength="1"
                className="ss-draw" fill="none" stroke="#22c55e" strokeWidth="2.6" strokeLinecap="round" />
              <g transform={`translate(${ot[0] + 14} ${ot[1] + 26})`}>
                <rect x="0" y="-11" width="112" height="22" rx="5" fill="#14532d" stroke="#22c55e" />
                <text x="56" y="4" textAnchor="middle" className="fill-green-100 text-[11px] font-semibold">Old Town · 6 lb</text>
              </g>
            </motion.g>
          )}
        </AnimatePresence>

        <Label x={lp[0]} y={lp[1]} text="Lincoln Park" show={s >= 1} dx={-16} anchor="end" />
        <Label x={wv[0]} y={wv[1]} text="Wrigleyville" show={s >= 3} dx={14} anchor="start" />
      </svg>

      <div className="pointer-events-none absolute left-3 top-10 flex w-[min(250px,48%)] flex-col gap-2">
        <AnimatePresence>
          {s >= 1 && (
            <Card key="ticket" tone="red" label="Critical · Food safety" title="Beef, batch BE-203" meta="Lincoln Park · solve within 1 hour" />
          )}
          {s >= 3 && (
            <Card key="incident" tone="amber" label="SIG-11 · Chain-wide" title="Lincoln Park, Wrigleyville" meta={`BE-203 held at ${HELD_COUNT} stores · alert ready`} />
          )}
          {s >= 4 && (
            <Card key="transfer" tone="green" label="SIG-9 · Approved" title="Lincoln Park needs 6 lb of beef" meta="From Old Town, 1.1 miles away" />
          )}
        </AnimatePresence>
      </div>

      <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-xl border border-white/10 bg-ink/80 px-4 py-3 backdrop-blur">
        <span className="relative flex size-2.5 shrink-0">
          {!paused && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-70" />}
          <span className="relative inline-flex size-2.5 rounded-full bg-brand" />
        </span>
        <p key={s} className="ss-fade flex-1 text-sm text-zinc-200" aria-live="polite">{STEPS[s].text}</p>
        <button type="button" onClick={() => setPaused((p) => !p)}
          className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 text-zinc-300 transition hover:border-brand hover:text-white"
          aria-label={paused ? 'Play the map story' : 'Pause the map story'}>
          {paused ? <Play className="ml-0.5 size-3.5 fill-current" /> : <Pause className="size-3.5 fill-current" />}
        </button>
      </div>
    </div>
  );
}

const TONES = {
  red: 'border-red-500/40 [&_b]:text-red-300',
  amber: 'border-amber-400/40 [&_b]:text-amber-200',
  green: 'border-green-500/40 [&_b]:text-green-300',
};

/** A small Jira-style ticket card that floats over the map. */
function Card({ tone, label, title, meta }) {
  return (
    <motion.div layout initial={{ opacity: 0, x: -14, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -10 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-xl border bg-zinc-950/85 px-3.5 py-2.5 shadow-xl shadow-black/40 backdrop-blur ${TONES[tone]}`}>
      <b className="block text-[10.5px] font-semibold uppercase tracking-wider">{label}</b>
      <span className="mt-0.5 block text-[13px] font-semibold text-white">{title}</span>
      <span className="block text-[11.5px] text-zinc-400">{meta}</span>
    </motion.div>
  );
}

function Pulse({ on, x, y, color }) {
  return (
    <AnimatePresence>
      {on && (
        <motion.g initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          style={{ transformOrigin: `${x}px ${y}px` }}>
          <motion.circle cx={x} cy={y} r="8" fill="none" stroke={color} strokeWidth="2"
            animate={{ r: [8, 26], opacity: [0.9, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />
          <circle cx={x} cy={y} r="6.5" fill={color} stroke="#450a0a" strokeWidth="2" />
        </motion.g>
      )}
    </AnimatePresence>
  );
}

function Label({ x, y, text, show, dx, anchor }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.text x={x + dx} y={y + 4} textAnchor={anchor} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fill-white text-[12px] font-semibold" style={{ paintOrder: 'stroke', stroke: '#0f0f12', strokeWidth: 4 }}>
          {text}
        </motion.text>
      )}
    </AnimatePresence>
  );
}
