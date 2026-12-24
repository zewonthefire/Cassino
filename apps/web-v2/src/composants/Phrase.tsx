import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Guest } from '../jeu/convives.ts';
import type { Texts } from '../textes.ts';
import { Face, Icon, Rich } from './dessins.tsx';

/** Classes of style.css, from two large lines to three small ones. */
const SIZES = ['', 'petite', 'menue', 'infime'];

/** The big sentence: two lines at most, in a height that never changes. The longest wording that fits is kept. */
export function Phrase({ lines: given, t, refused, width }: { lines: string[]; t: Texts; refused?: boolean; width: number }) {
  const lines = [...new Set(given)];
  const probe = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState({ i: 0, size: 0 });
  const key = lines.join('|');
  // Measured again once the typeface is there: the first measure may have used the system's.
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    const again = () => setFonts((n) => n + 1);
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  }, []);
  useLayoutEffect(() => {
    const el = probe.current;
    if (!el) return;
    const all = [...el.children] as HTMLElement[];
    const n = all.length / SIZES.length;
    const room = el.parentElement!.clientHeight;
    // Every wording at full size first, the longest that fits; then the same a little smaller, twice.
    const at = all.findIndex((x) => x.offsetHeight <= room && x.scrollWidth <= x.clientWidth + 1);
    const i = at < 0 ? n - 1 : at % n;
    const size = at < 0 ? SIZES.length - 1 : Math.floor(at / n);
    setPick((old) => (old.i === i && old.size === size ? old : { i, size }));
  }, [key, width, refused, fonts]);
  const cross = refused && (
    <span className="croix">
      <Icon name="cross" />
    </span>
  );
  const line = lines[Math.min(pick.i, lines.length - 1)];
  return (
    <div className="phrase" aria-hidden="true">
      <p className={SIZES[pick.size]}>
        {cross}
        <Rich text={line} t={t} />
      </p>
      <div className="essai" ref={probe}>
        {SIZES.map((size) =>
          lines.map((x) => (
            <p key={`${size}${x}`} className={size}>
              {cross}
              <Rich text={x} t={t} />
            </p>
          )),
        )}
      </div>
    </div>
  );
}

/** A move of the round, as it stays written. */
export interface Told {
  key: string;
  guest: Guest;
  /** Read aloud: on screen, the face says it. */
  name: string;
  lines: string[];
  /** It took something from the person's side. */
  bad: boolean;
}
/** From the usual size down to 12 px, on a phone that enlarges text too. */
const SMALLER = [1, 0.93, 0.86, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5];

/**
 * With several others: the last moves one under the other, each with the face of whoever played, at the place of the
 * big sentence. Every line keeps its longest wording that fits; all have the same size.
 */
export function Recit({ told, places, t, width }: { told: Told[]; /** A line for each of the others: none moves when the next one comes. */ places: number; t: Texts; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<{ size: number; lines: number[] }>({ size: 1, lines: [] });
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    const again = () => setFonts((n) => n + 1);
    document.fonts.addEventListener('loadingdone', again);
    return () => document.fonts.removeEventListener('loadingdone', again);
  }, []);
  const key = told.map((x) => x.lines.join('|')).join('/');
  useLayoutEffect(() => {
    const rows = [...box.current!.querySelectorAll<HTMLElement>('li')].map((li) => ({ room: li.querySelector('p')!.clientWidth, widths: [...li.querySelectorAll<HTMLElement>('.essai span[data-essai]')].map((x) => x.offsetWidth) }));
    const at = (size: number) => rows.map((r) => r.widths.findIndex((w) => w * size <= r.room));
    const usual = parseFloat(getComputedStyle(box.current!.querySelector('[data-essai]')!).fontSize);
    // A line of the list is as high as it is: letters enlarged by the phone stop there.
    const high = parseFloat(getComputedStyle(box.current!).height) / 3;
    const sizes = SMALLER.filter((k) => k * usual >= 12 && k * usual <= high * 0.84);
    const size = sizes.find((k) => at(k).every((i) => i >= 0)) ?? sizes[sizes.length - 1] ?? 12 / usual;
    const lines = at(size).map((i, n) => (i < 0 ? rows[n].widths.length - 1 : i));
    setPick((old) => (old.size === size && old.lines.join() === lines.join() ? old : { size, lines }));
  }, [key, width, fonts]);
  const lineOf = (x: Told, n: number) => x.lines[Math.min(pick.lines[n] ?? 0, x.lines.length - 1)];
  return (
    <div className="phrase recit" ref={box}>
      <ol style={{ '--k': pick.size, '--places': places } as React.CSSProperties}>
        {told.map((x, n) => (
          <li key={x.key} className={x.bad ? 'mal' : undefined}>
            <Face level={x.guest.level} colour={x.guest.colour} />
            <p>
              {x.name && !lineOf(x, n).startsWith(x.name) && <span className="hors">{x.name} </span>}
              <Rich text={lineOf(x, n)} t={t} />
            </p>
            <div className="essai" aria-hidden="true">
              {x.lines.map((l) => (
                <span key={l} data-essai>
                  <Rich text={l} t={t} />
                </span>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
