// The person's hand: a gentle fan, or two rows on a phone past seven cards. A played card leaves a hole; the fan closes
// while the others play, never under a finger.
import type { CSSProperties } from 'react';
import { agrandi } from '../jeu/ajuster.ts';
import { forme, menue, type Geometrie, type PoseMain } from '../jeu/plan.ts';
import type { Tabs } from '../jeu/tour.ts';
import { CW } from '../styles/contrat.ts';
import type { Texts } from '../textes.ts';
import { Pose, cardLabel } from './dessins.tsx';

interface Props {
  g: Geometrie;
  places: (number | null)[];
  t: Texts;
  chosen: number | null;
  /** Table cards touched first: the hand cards that go with them. */
  possible: Set<number> | null;
  /** With help: what each card can do now. */
  tabs: Map<number, Tabs> | null;
  /** The others are playing: the hand rests in the half-light. */
  resting: boolean;
  onCard: (c: number) => void;
}

export function Hand({ g, places, t, chosen, possible, tabs, resting, onCard }: Props) {
  const held = places.filter((c) => c !== null);
  const plan = g.main(places.length);
  const picked = chosen === null ? undefined : plan[places.indexOf(chosen)];
  /** Enlarged by the phone or the browser, a rank and its star need more room: up to the next card, or up to the edge of their own. */
  const tight = (i: number) => !plan[i].couvert && (plan[i].rang || i === plan.length - 1 ? CW : (plan[i + 1].x - plan[i].x) / plan[i].s) < 81 * agrandi();
  /** The lower card in front of an upper one: until it is played, its foot shows nothing. */
  const hidden = (p: PoseMain) => !!p.couvert && plan.some((q, j) => q.rang === 'bas' && places[j] !== null && Math.abs(q.x - p.x) < CW * p.s);
  return places.map((c, i) => {
    if (c === null) return null;
    const p = plan[i];
    const tab = tabs?.get(c);
    const on = c === chosen;
    const state = on ? t.state.chosen : possible?.has(c) ? t.state.possible : tab ? [tab.take && t.state.canTake, tab.build && t.state.canBuild].filter(Boolean).join(', ') || t.state.onlyLay : undefined;
    // Chosen in an upper row that is covered: it comes in front, whole, and the lower cards that hid it go down.
    const front = on && !!p.couvert;
    const y = p.y - (front ? p.leve : 0) + (picked?.couvert && p.rang === 'bas' && Math.abs(p.x - picked.x) < CW * p.s ? picked.pousse! : 0);
    const small = menue(g, p.s);
    const cl = ['carte', p.rang && 'en-rang', !on && hidden(p) && 'couvert', p.devant && 'devant', (p.serre || tight(i)) && 'serree', small?.cl, on && 'dedans', front && 'sortie', possible?.has(c) && 'possible'].filter(Boolean).join(' ');
    return (
      <button type="button" key={c} data-hand={c} data-rove="main" className={cl} style={{ transform: forme({ ...p, y }), '--rang': small?.rang, '--t': p.t === undefined ? undefined : `${(-p.t).toFixed(1)}px`, '--u': p.u === undefined ? undefined : `${(-p.u).toFixed(1)}px` } as CSSProperties} aria-pressed={on} aria-label={cardLabel(c, t, state)} aria-description={t.cardOf(held.indexOf(c) + 1, held.length)} onClick={() => onCard(c)}>
        <Pose c={c} menue={!!small} lift={!on || front ? 0 : p.leve / p.s} languette={!!tab?.take} possible={possible?.has(c)} chosen={on} dim={!on && (resting || chosen !== null || !!(possible?.size && !possible.has(c)))} />
      </button>
    );
  });
}
