// The sentence above your hand: one line that says what is going on, or what to do.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Geometrie } from '../jeu/plan.ts';
import type { Texts } from '../textes.ts';
import { Icon, Rich } from './dessins.tsx';

/** The least size of the letters, before a second line. */
const LEAST = 15;

/** The longest wording that fits on one line; else the shortest one, smaller, then on two lines. The place never changes. */
export function Phrase({ g, lines: given, t, refused }: { g: Geometrie; lines: string[]; t: Texts; refused?: boolean }) {
  const lines = [...new Set(given)];
  const probe = useRef<HTMLDivElement>(null);
  const usual = g.L(19, 21, 24);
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
    const widths = [...probe.current!.children].map((x) => (x as HTMLElement).offsetWidth);
    const room = g.phrase.w - 4;
    let i = widths.findIndex((w) => w <= room);
    // Three sizes for every wording before giving up the longest ones.
    let size = usual;
    for (const k of [0.92, 0.84]) if (i < 0 && usual * k >= LEAST) [i, size] = [widths.findIndex((w) => w * k <= room), usual * k];
    if (i < 0) [i, size] = [widths.length - 1, Math.max(LEAST, (usual * room) / widths[widths.length - 1])];
    const two = widths[i] * (size / usual) > room;
    setPick((old) => (old.i === i && old.size === size && old.two === two ? old : { i, size, two }));
  }, [key, g, usual, refused, fonts]);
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
      </div>
    </div>
  );
}
