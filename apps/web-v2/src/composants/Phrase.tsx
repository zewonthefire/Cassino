// The sentence above your hand: one line that says what is going on, or what to do.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { agrandi } from '../jeu/ajuster.ts';
import type { Geometrie } from '../jeu/plan.ts';
import type { Texts } from '../textes.ts';
import { Icon, Rich } from './dessins.tsx';

/**
 * The longest wording that fits on one line; else the shortest one, smaller, then on two lines. The place never changes.
 * A refusal says what to do before it is short: its longest wording goes on two lines before it is given up.
 */
export function Phrase({ g, lines: given, t, refused }: { g: Geometrie; lines: string[]; t: Texts; refused?: boolean }) {
  const lines = [...new Set(given)];
  // On the glass, 14 px on two lines and 15 on one, even where the whole game is drawn smaller. The phone multiplies what is asked for.
  const small = g.petit / agrandi();
  const least = (15 / 14) * small;
  const probe = useRef<HTMLDivElement>(null);
  // Enlarged by the phone, it grows until it fills its line.
  const usual = Math.min(g.L(19, 21, 24), (0.86 * g.phrase.h) / agrandi());
  const [pick, setPick] = useState({ i: 0, size: usual, two: false });
  const key = lines.join('|');
  // Measured again once the typeface is there: the first measure may have used the system's.
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    const again = () => setFonts((n) => n + 1);
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  }, []);
  useLayoutEffect(() => {
    const all = [...probe.current!.children] as HTMLElement[];
    const widths = all.slice(0, lines.length).map((x) => x.offsetWidth);
    const room = g.phrase.w - 4;
    const sizes = [1, 0.92, 0.84].map((k) => usual * k).filter((x) => x === usual || x >= least);
    const last = widths.length - 1;
    let [i, size, two] = [-1, usual, false];
    if (refused) {
      // Two lines hold in the place of one, at their least size.
      const tall = all.slice(lines.length).map((x) => x.offsetHeight < 2.5 * g.petit);
      const one = widths.map((w) => [...sizes, least].find((x) => w * (x / usual) <= room));
      i = widths.findIndex((_, n) => one[n] || tall[n]);
      if (i >= 0) [size, two] = [one[i] ?? small, !one[i]];
    }
    // Three sizes for every wording before giving up the longest ones.
    else for (const x of sizes) if (i < 0) [i, size] = [widths.findIndex((w) => w * (x / usual) <= room), x];
    if (i < 0) {
      [i, size] = [last, Math.max(least, (usual * room) / widths[last])];
      two = widths[i] * (size / usual) > room;
      if (two) size = small;
    }
    setPick((old) => (old.i === i && old.size === size && old.two === two ? old : { i, size, two }));
  }, [key, g, usual, small, least, refused, fonts]);
  const cross = refused && (
    <span className="croix">
      <Icon name="croix" />
    </span>
  );
  const line = lines[Math.min(pick.i, lines.length - 1)] ?? '';
  return (
    <div className="phrase" style={{ left: g.phrase.x, top: g.phrase.y, width: g.phrase.w, height: g.phrase.h, '--corps': `${usual}px` } as React.CSSProperties} aria-hidden="true">
      {/* A new sentence comes in while the old one goes. */}
      <p key={line} className={`${refused ? 'refus' : ''}${pick.two ? ' double' : ''}`} style={{ '--corps': `${pick.size}px` } as React.CSSProperties}>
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
        {refused && lines.map((x) => (
          <p key={`2${x}`} className="double" style={{ '--corps': `${small}px`, width: g.phrase.w - 4 } as React.CSSProperties}>
            {cross}
            <Rich text={x} t={t} />
          </p>
        ))}
      </div>
    </div>
  );
}
