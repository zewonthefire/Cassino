// The person's hand: a gentle fan, or two rows on a phone past seven cards. A played card leaves a hole; the fan closes
// while the others play, never under a finger.
import { forme, type Geometrie } from '../jeu/plan.ts';
import type { Tabs } from '../jeu/tour.ts';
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
  // A chosen card rises; less in two rows, so that it does not cover the row above.
  const lift = places.length > 7 && !g.grand ? 5 : g.L(8, 13);
  // The next card would cover the star of a point: it goes under the rank.
  const covered = (i: number) => !!plan[i + 1] && plan[i + 1].x > plan[i].x && plan[i + 1].x - plan[i].x < 78 * plan[i].s;
  return places.map((c, i) => {
    if (c === null) return null;
    const p = plan[i];
    const tab = tabs?.get(c);
    const on = c === chosen;
    const state = on ? t.state.chosen : possible?.has(c) ? t.state.possible : tab ? [tab.take && t.state.canTake, tab.build && t.state.canBuild].filter(Boolean).join(', ') || t.state.onlyLay : undefined;
    return (
      <button type="button" key={c} data-hand={c} data-rove="main" className={`carte${covered(i) ? ' serree' : ''}${on ? ' dedans' : ''}${possible?.has(c) ? ' possible' : ''}`} style={{ height: p.h, transform: forme(p) }} aria-pressed={on} aria-label={cardLabel(c, t, state)} aria-description={t.cardOf(held.indexOf(c) + 1, held.length)} onClick={() => onCard(c)}>
        <Pose c={c} h={p.h} lift={on ? lift : 0} languette={!!tab?.take || !!tab?.build} possible={possible?.has(c)} chosen={on} dim={!on && (resting || chosen !== null || !!(possible?.size && !possible.has(c)))} />
      </button>
    );
  });
}
