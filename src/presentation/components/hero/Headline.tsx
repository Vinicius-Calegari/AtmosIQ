import { useRef } from 'react';
import { gsap, prefersStill, useGSAP } from '@presentation/motion/gsap';

/** The answer, word by word. It plays again only when the sentence changes. */
export function Headline({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useGSAP(
    () => {
      if (prefersStill()) return;
      gsap.from('.word > span', { yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.045 });
    },
    { scope: ref, dependencies: [text], revertOnUpdate: true }
  );

  return (
    <h1 ref={ref} className="headline" aria-label={text}>
      {text.split(' ').map((word, i) => (
        <span key={`${text}-${i}`} aria-hidden="true">
          <span className="word"><span>{word}</span></span>{' '}
        </span>
      ))}
    </h1>
  );
}
