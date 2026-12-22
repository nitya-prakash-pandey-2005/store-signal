import { Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export const THEMES = [
  { id: 'ember', name: 'Ember', color: '#f97316' },
  { id: 'ocean', name: 'Ocean', color: '#22d3ee' },
  { id: 'violet', name: 'Violet', color: '#a78bfa' },
  { id: 'lime', name: 'Lime', color: '#a3e635' },
];

const KEY = 'ss-theme';

/** Colour theme picker: sets data-theme on <html> and remembers the choice. */
export default function ThemeSwitcher() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem(KEY) || 'ember'; } catch { return 'ember'; }
  });
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(KEY, theme); } catch { /* private mode */ }
  }, [theme]);

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Colour theme" aria-expanded={open}
        className="grid size-9 place-items-center rounded-full border border-white/15 text-zinc-300 transition hover:border-brand hover:text-white">
        <Palette className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-44 rounded-2xl border border-white/10 bg-zinc-950/95 p-2 shadow-2xl shadow-black/60 backdrop-blur">
          <p className="px-2 pb-1.5 pt-1 text-[11px] uppercase tracking-[0.18em] text-zinc-500">Theme</p>
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="menuitemradio" aria-checked={theme === t.id}
              onClick={() => { setTheme(t.id); setOpen(false); }}
              className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-sm transition ${theme === t.id ? 'bg-white/10 text-white' : 'text-zinc-300 hover:bg-white/5'}`}>
              <span className="size-4 rounded-full ring-2 ring-white/20" style={{ background: t.color }} />
              {t.name}
              {theme === t.id && <span className="ml-auto text-xs text-zinc-400">On</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Feeds the pointer position to every card, for the spotlight glow in styles.css. */
export function useSpotlight() {
  useEffect(() => {
    const move = (e) => {
      const card = e.target.closest?.('.frame');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);
}
