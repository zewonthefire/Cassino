// The person's hand: two rows at fixed places on a phone. A played card leaves a hole; nothing slides.
import type { CSSProperties } from 'react';
import type { Tabs } from '../jeu/tour.ts';
import type { Texts } from '../textes.ts';
import { CardFace, Tick, cardClasses, cardLabel } from './dessins.tsx';

export interface HandPlan {
  zone: number;
  /** Two rows: a card shows little more than its band. */
  short: boolean;
  cards: { left: number; top: number; w: number; h: number; back: boolean }[];
}

/** Places of `n` cards dealt (holes included) in a hand zone of this size. */
export function planHand(W: number, H: number, n: number, wide: boolean): HandPlan {
  const pad = 8;
  const top = 10;
  const h = H - top - 8;
  const two = !wide && n > 5;
  const per = two ? Math.ceil(n / 2) : n;
  const gap = wide && W > 800 ? 8 : 5;
  const w = Math.min(wide ? 88 : 78, Math.floor((W - 2 * pad - gap * (Math.max(per, 5) - 1)) / Math.max(per, 5)));
  const band = 44;
  const cards = Array.from({ length: n }, (_, i) => {
    const front = !two || i >= per;
    const k = two && front ? i - per : i;
    const count = two ? (front ? n - per : per) : n;
    const x0 = (W - (count * w + (count - 1) * gap)) / 2;
    const full = Math.min(h, Math.round(w * 1.42));
    return { left: x0 + k * (w + gap), top: two ? top + (front ? band : 0) : top + (h - full), w, h: two ? h - band + (front ? 0 : 14) : full, back: two && !front };
  });
  return { zone: H, cards, short: two };
}

interface Props {
  places: (number | null)[];
  size: { w: number; h: number };
  wide: boolean;
  t: Texts;
  chosen: number | null;
  /** Table cards touched first: the hand cards that go with them. */
  possible: Set<number> | null;
  /** With help: what each card can do. */
  tabs: Map<number, Tabs> | null;
  onCard: (c: number) => void;
}

export function Hand({ places, size, wide, t, chosen, possible, tabs, onCard }: Props) {
  const held = places.filter((c) => c !== null);
  const plan = planHand(size.w, size.h, places.length, wide);
  return (
    <>
      {places.map((c, i) => {
        const p = plan.cards[i];
        const style = { left: p.left, top: p.top, width: p.w, height: p.h, '--cw': `${p.w}px`, '--ch': `${p.h}px`, zIndex: p.back ? 1 : 2 } as CSSProperties;
        if (c === null) return <span key={`trou${i}`} className="trou" style={{ ...style, zIndex: 0 }} aria-hidden="true" />;
        const tab = tabs?.get(c);
        const state = c === chosen ? t.state.chosen : possible?.has(c) ? t.state.possible : tab ? [tab.take && t.state.canTake, tab.build && t.state.canBuild].filter(Boolean).join(', ') || t.state.onlyLay : undefined;
        return (
          <button type="button" key={c} data-hand={c} data-rove="main" className={cardClasses(c, `${plan.short ? 'courte ' : ''}${!plan.short && p.w < 58 ? 'mince ' : ''}${plan.short && !p.back && p.h < 70 ? 'basse ' : ''}${c === chosen ? 'dedans' : ''} ${possible?.has(c) ? 'cible' : ''}`)} style={style} aria-pressed={c === chosen} aria-label={cardLabel(c, t, state)} aria-description={t.cardOf(held.indexOf(c) + 1, held.length)} onClick={() => onCard(c)}>
            <CardFace c={c} />
            {tab?.take && c !== chosen && <span className="langu" aria-hidden="true" />}
            {c === chosen && <Tick />}
          </button>
        );
      })}
    </>
  );
}
