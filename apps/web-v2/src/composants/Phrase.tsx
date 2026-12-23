import { useLayoutEffect, useRef, useState } from 'react';
import type { Texts } from '../textes.ts';
import { Icon, Rich } from './dessins.tsx';

/** The big sentence: two lines at most, in a height that never changes. The longest wording that fits is kept. */
export function Phrase({ lines, t, refused, width }: { lines: string[]; t: Texts; refused?: boolean; width: number }) {
  const probe = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState({ i: 0, small: false });
  const key = lines.join('|');
  useLayoutEffect(() => {
    const el = probe.current;
    if (!el) return;
    const all = [...el.children] as HTMLElement[];
    const n = all.length / 2;
    const max = 58;
    // First every wording at full size, then the shortest one slightly smaller.
    let i = all.slice(0, n).findIndex((x) => x.offsetHeight <= max);
    let small = false;
    if (i < 0) {
      small = true;
      i = all.slice(n).findIndex((x) => x.offsetHeight <= max);
      if (i < 0) i = n - 1;
    }
    setPick((old) => (old.i === i && old.small === small ? old : { i, small }));
  }, [key, width, refused]);
  const cross = refused && (
    <span className="croix">
      <Icon name="cross" />
    </span>
  );
  const line = lines[Math.min(pick.i, lines.length - 1)];
  return (
    <div className="phrase" aria-hidden="true">
      <p className={pick.small ? 'petite' : ''}>
        {cross}
        <Rich text={line} t={t} />
      </p>
      <div className="essai" ref={probe}>
        {lines.map((x) => (
          <p key={x}>
            {cross}
            <Rich text={x} t={t} />
          </p>
        ))}
        {lines.map((x) => (
          <p key={`s${x}`} className="petite">
            {cross}
            <Rich text={x} t={t} />
          </p>
        ))}
      </div>
    </div>
  );
}
