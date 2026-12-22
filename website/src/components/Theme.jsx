import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

const KEY = 'ss-mode-v2';

const initial = () => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* private mode */ }
  return 'light';
};

/** Light / dark mode toggle. Light by default; remembers the choice. Store Signal orange stays the accent in both. */
export default function ModeToggle() {
  const [mode, setMode] = useState(initial);
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    try { localStorage.setItem(KEY, mode); } catch { /* private mode */ }
  }, [mode]);
  const light = mode === 'light';
  return (
    <button type="button" onClick={() => setMode(light ? 'dark' : 'light')}
      aria-label={light ? 'Switch to dark mode' : 'Switch to light mode'} title={light ? 'Dark mode' : 'Light mode'}
      className="relative grid size-9 place-items-center overflow-hidden rounded-full border border-white/15 text-zinc-300 transition hover:border-brand hover:text-brand">
      <Sun className={`absolute size-4 transition duration-500 ${light ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} />
      <Moon className={`absolute size-4 transition duration-500 ${light ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'}`} />
    </button>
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
