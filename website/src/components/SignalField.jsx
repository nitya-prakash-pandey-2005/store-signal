import { useEffect, useRef } from 'react';

/**
 * Interactive background for the hero. Small "store" dots drift; the ones near the pointer link to it like a network.
 * A click on empty space sends a signal ring: every dot it reaches lights up, bursts into sparks and comes back later.
 * Every few seconds a faint ring goes out on its own. Pauses off screen; off for reduced motion.
 */
export default function SignalField({ hostRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');

    let w = 0, h = 0;
    let dots = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const oldH = h;
      w = host.clientWidth; h = host.clientHeight;
      // keep the dots spread over the whole hero when its height changes (fonts and images load after mount)
      if (oldH > 0 && h !== oldH) for (const d of dots) d.y *= h / oldH;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const rand = (a, b) => a + Math.random() * (b - a);
    const make = (top = false) => ({
      x: rand(0, w), y: top ? rand(-40, -5) : rand(0, h),
      vx: rand(-0.12, 0.12), vy: rand(0.12, 0.38), r: rand(1.1, 2.4),
      a: rand(0.25, 0.75), brand: Math.random() < 0.22, glow: 0, gone: 0,
    });
    const count = Math.round(Math.min(120, Math.max(50, (w * Math.max(h, 700)) / 11000)));
    dots = Array.from({ length: count }, () => make());
    if (h < 400) for (const d of dots) d.y = rand(0, 800);
    const rings = [];
    const sparks = [];
    const pointer = { x: -9999, y: -9999 };

    const brand = () => getComputedStyle(document.documentElement).getPropertyValue('--color-brand').trim() || '#f97316';
    const isLight = () => document.documentElement.dataset.mode === 'light';

    const ring = (x, y, strong) => rings.push({ x, y, r: 0, max: Math.max(w, h) * (strong ? 0.55 : 0.32), strong });

    const onMove = (e) => {
      const b = host.getBoundingClientRect();
      pointer.x = e.clientX - b.left; pointer.y = e.clientY - b.top;
    };
    const onLeave = () => { pointer.x = -9999; pointer.y = -9999; };
    const onClick = (e) => {
      if (e.target.closest('a, button, input, iframe, [role="img"], .frame')) return;
      const b = host.getBoundingClientRect();
      ring(e.clientX - b.left, e.clientY - b.top, true);
    };
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    host.addEventListener('click', onClick);

    let visible = true;
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
    io.observe(host);

    let raf = 0;
    let last = performance.now();
    let nextAmbient = last + 2500;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) { last = now; return; }
      const dt = Math.min(2.5, (now - last) / 16.7);
      last = now;
      const accent = brand();
      const light = isLight();
      const base = light ? '87,83,78' : '244,244,245';
      ctx.clearRect(0, 0, w, h);

      if (now > nextAmbient) {
        ring(rand(w * 0.1, w * 0.9), rand(h * 0.15, h * 0.85), false);
        nextAmbient = now + rand(5000, 8000);
      }

      // signal rings
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const g = rings[i];
        g.r += (g.strong ? 7 : 4.5) * dt;
        const life = 1 - g.r / g.max;
        if (life <= 0) { rings.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = life * (g.strong ? 0.9 : 0.35);
        ctx.lineWidth = g.strong ? 2.5 : 1.2;
        ctx.stroke();
        if (g.strong) {
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.r * 0.62, 0, Math.PI * 2);
          ctx.globalAlpha = life * 0.25;
          ctx.stroke();
        }
      }

      // dots
      for (const d of dots) {
        if (d.gone > 0) { d.gone -= dt; if (d.gone <= 0) Object.assign(d, make(true)); continue; }
        d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.y > h + 10 || d.x < -10 || d.x > w + 10) Object.assign(d, make(true));

        for (const g of rings) {
          const dist = Math.hypot(d.x - g.x, d.y - g.y);
          if (Math.abs(dist - g.r) < 7) {
            if (g.strong) {
              for (let k = 0; k < 7; k += 1) {
                const ang = rand(0, Math.PI * 2);
                sparks.push({ x: d.x, y: d.y, vx: Math.cos(ang) * rand(0.6, 2.2), vy: Math.sin(ang) * rand(0.6, 2.2), life: 1 });
              }
              d.gone = rand(120, 260);
            } else {
              d.glow = 1;
            }
          }
        }
        if (d.gone > 0) continue;

        const near = Math.hypot(d.x - pointer.x, d.y - pointer.y);
        if (near < 140) {
          ctx.beginPath();
          ctx.moveTo(d.x, d.y); ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle = accent;
          ctx.globalAlpha = (1 - near / 140) * 0.45;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        d.glow = Math.max(0, d.glow - 0.02 * dt);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + d.glow * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = d.brand || d.glow > 0 || near < 140 ? accent : `rgb(${base})`;
        ctx.globalAlpha = Math.min(1, d.a + d.glow * 0.6 + (near < 140 ? 0.3 : 0));
        ctx.fill();
      }

      // sparks
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.96; s.life -= 0.03 * dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.beginPath();
        ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 3, s.y - s.vy * 3);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = s.life;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('click', onClick);
    };
  }, [hostRef]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />;
}
