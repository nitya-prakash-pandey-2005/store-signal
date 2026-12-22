import { animate, splitText, stagger } from 'animejs';
import { useEffect, useRef } from 'react';

/**
 * The hero headline. anime.js splits each line into words that rise in, one after another;
 * the second line carries a slowly moving orange gradient. With reduced motion it simply shows.
 */
export default function Headline({ first, second, className = '' }) {
  const a = useRef(null);
  const b = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const one = splitText(a.current, { words: true });
    const two = splitText(b.current, { words: true });
    two.words.forEach((w) => w.classList.add('text-gradient'));
    const words = [...one.words, ...two.words];
    const run = animate(words, {
      opacity: [0, 1],
      y: ['0.55em', '0em'],
      filter: ['blur(10px)', 'blur(0px)'],
      duration: 900,
      delay: stagger(90, { start: 120 }),
      ease: 'outExpo',
    });
    return () => {
      run.revert();
      one.revert();
      two.revert();
    };
  }, []);

  return (
    <h1 className={className}>
      <span ref={a} className="block">{first}</span>
      <span ref={b} className="text-gradient block">{second}</span>
    </h1>
  );
}
