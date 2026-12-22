import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Pointer effects for the whole page, from one listener:
 * - .magnetic elements lean toward the pointer when it comes close (uses the CSS `translate` property, so it never fights other transforms)
 * - .tilt elements tilt in 3D under the pointer (CSS variables --rx / --ry, see styles.css)
 */
export function usePointerEffects() {
  useEffect(() => {
    if (reduced()) return undefined;
    let mags = [];
    const collect = () => { mags = [...document.querySelectorAll('.magnetic')]; };
    collect();
    const mo = new MutationObserver(collect);
    mo.observe(document.body, { childList: true, subtree: true });

    const move = (e) => {
      for (const el of mags) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy;
        const reach = Math.max(r.width, r.height) * 0.9 + 40;
        if (Math.abs(dx) < reach && Math.abs(dy) < reach) el.style.translate = `${dx * 0.18}px ${dy * 0.28}px`;
        else if (el.style.translate) el.style.translate = '';
      }
      const tilt = e.target.closest?.('.tilt');
      document.querySelectorAll('.tilt.tilting').forEach((t) => { if (t !== tilt) { t.classList.remove('tilting'); t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg'); } });
      if (tilt) {
        const r = tilt.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        tilt.classList.add('tilting');
        tilt.style.setProperty('--ry', `${px * 7}deg`);
        tilt.style.setProperty('--rx', `${-py * 7}deg`);
      }
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); mo.disconnect(); };
  }, []);
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·/<>';

/** A label that decodes letter by letter the first time it scrolls into view. */
export function Scramble({ text, className = '' }) {
  const ref = useRef(null);
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (reduced()) return undefined;
    const el = ref.current;
    let raf = 0;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), dur = 700;
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const shown = Math.floor(p * text.length);
        setOut(text.split('').map((c, i) => (i < shown || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(''));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [text]);
  return <p ref={ref} className={className} aria-label={text}><span aria-hidden="true">{out}</span></p>;
}

/** Back to top, with a ring that fills as the page scrolls. */
export function BackToTop() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      setP(max > 0 ? scrollY / max : 0);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const C = 2 * Math.PI * 20;
  return (
    <button type="button" onClick={() => scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })} aria-label="Back to top"
      className={`magnetic fixed bottom-6 right-6 z-40 grid size-12 place-items-center rounded-full border border-white/10 bg-ink/80 text-zinc-200 shadow-xl backdrop-blur transition-[opacity,transform] duration-300 hover:text-brand ${p > 0.06 ? 'opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}>
      <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="2" />
        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--color-brand)" strokeWidth="2" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)} />
      </svg>
      <ArrowUp className="size-4" />
    </button>
  );
}

/** A giant wordmark whose letters lift and light up under the pointer. */
export function Wordmark() {
  const words = ['STORE', 'SIGNAL'];
  return (
    <p aria-label="Store Signal" className="wordmark display select-none text-center text-[17vw] leading-none sm:text-[13vw] lg:text-[11rem]">
      {words.map((w, wi) => (
        <span key={w} aria-hidden="true" className="inline-block whitespace-nowrap">
          {w.split('').map((c, i) => <span key={i} className="wm-letter">{c}</span>)}
          {wi === 0 && <span className="inline-block w-[0.25em]" />}
        </span>
      ))}
    </p>
  );
}
