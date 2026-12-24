import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Texts } from '../textes.ts';
import { Icon, Rich } from './dessins.tsx';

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
    // Every wording at full size first, the longest that fits; then the same a little smaller, twice.
    const at = all.findIndex((x) => x.offsetHeight <= 60 && x.scrollWidth <= x.clientWidth + 1);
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
