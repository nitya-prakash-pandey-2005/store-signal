import { Scramble } from './Delight.jsx';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

/** Fades content up once, when it scrolls into view. */
export function Reveal({ children, delay = 0, className = '', as = 'div' }) {
  const Tag = motion[as];
  return (
    <Tag className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </Tag>
  );
}

/** Counts up to a number when it scrolls into view. */
export function Counter({ to, decimals = 0, prefix = '', suffix = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!inView || reduce) return undefined;
    const c = animate(0, to, { duration: 1.4, ease: 'easeOut', onUpdate: setValue });
    return () => c.stop();
  }, [inView, to, reduce]);
  return <span ref={ref}>{prefix}{Number(value.toFixed(decimals)).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

/** A muted looping clip that only plays while visible, with a poster frame. */
export function Clip({ name, alt, className = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { margin: '200px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    const v = ref.current;
    if (!v || reduce) return;
    if (inView) v.play().catch(() => {});
    else v.pause();
  }, [inView, reduce]);
  return (
    <video ref={ref} className={className} src={`/media/${name}.mp4`} poster={`/media/${name}.jpg`}
      muted loop playsInline preload="none" aria-label={alt} />
  );
}

export function Section({ id, kicker, title, lead, children, className = '' }) {
  return (
    <section id={id} className={`relative scroll-mt-20 px-5 py-24 sm:px-8 md:py-32 ${className}`}>
      <div className="mx-auto max-w-6xl">
        {(kicker || title) && (
          <Reveal className="mb-12 max-w-3xl">
            {kicker && <Scramble text={kicker} className="kicker mb-4" />}
            {title && <h2 className="display text-4xl text-white sm:text-5xl md:text-6xl">{title}</h2>}
            {lead && <p className="mt-5 text-lg leading-relaxed text-zinc-400">{lead}</p>}
          </Reveal>
        )}
        {children}
      </div>
    </section>
  );
}

export function Source({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-zinc-600 underline-offset-2 hover:text-zinc-200">
      {children}
    </a>
  );
}
