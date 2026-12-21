// AI opponents. Interim versions written from the AI levels design while the self-play lab's tuned bots
// are on their way into this package; the interface is the lab's: choose(view, seat, rng) where view is
// determinize(state, seat, rng), never the real state, so no bot can read hidden cards.

import {
  RANK,
  apply,
  cardWorth,
  determinize,
  legalMoves,
  ownBuild,
  score,
  unseenCards,
  type Move,
  type Rng,
  type State,
} from '@kassino/engine';

export interface Bot {
  name: string;
  choose(view: State, seat: number, rng: Rng): Move;
}

export type Level = 'rookie' | 'casual' | 'regular' | 'sharp';
export const LEVELS: Level[] = ['rookie', 'casual', 'regular', 'sharp'];

const worth = (cards: readonly number[]) => cards.reduce((t, c) => t + cardWorth(c), 0);

/** Cards a capture move wins, including the played card and the captured build. */
export function capturedCards(s: State, m: Move): number[] {
  if (m.type !== 'capture') return [];
  const b = s.builds.find((x) => x.value === m.value);
  return [m.card, ...m.take, ...m.steals, ...(b ? b.cards : [])];
}

/** How many table cards a move uses: weak bots fail to notice moves that use many. */
function tableCardsUsed(m: Move): number {
  return m.take.length + m.steals.length + m.pre.length + m.preSteals.length;
}

/** Chance that the opponent holds at least one card of this rank, from what this seat cannot see. */
function oppHoldsRank(s: State, seat: number, rank: number): number {
  const unseen = unseenCards(s, seat);
  const k = unseen.filter((c) => RANK[c] === rank).length;
  const n = unseen.length;
  const h = s.hands[1 - seat].length;
  if (k === 0 || h === 0) return 0;
  // 1 - C(n-k, h) / C(n, h)
  let p = 1;
  for (let i = 0; i < h; i++) p *= Math.max(0, n - k - i) / (n - i);
  return 1 - p;
}

/** Immediate value of a move for the mover, the heart of Casual and Regular. */
function immediate(s: State, seat: number, m: Move, careful: boolean): number {
  let v = 0;
  if (m.type === 'capture') {
    const won = capturedCards(s, m);
    v += worth(won);
    // Lowest card ends on top of the pile, where it can be stolen.
    const top = won.reduce((a, b) => (RANK[a] < RANK[b] || (RANK[a] === RANK[b] && cardWorth(a) < cardWorth(b)) ? a : b));
    if (careful && cardWorth(top) > 0.5) v -= 0.35 * cardWorth(top);
    // Covering an exposed ace or 10 of diamonds on our own pile is worth something.
    const myTop = s.piles[seat][s.piles[seat].length - 1];
    if (careful && myTop !== undefined && cardWorth(myTop) > 0.5 && cardWorth(top) < cardWorth(myTop)) v += 0.3 * cardWorth(myTop);
  } else if (m.type === 'build' || m.type === 'takeover') {
    const mine = ownBuild(s, seat);
    const target = m.type === 'takeover' ? s.builds.find((b) => b.owner !== seat && b.value === m.value - RANK[m.card]) : mine;
    const cards = [m.card, ...m.take, ...m.steals, ...(target ? target.cards : [])];
    const risk = careful ? oppHoldsRank(s, seat, m.value) : 0.3;
    const locked = m.type === 'build' && (m.sets >= 2 || (mine?.sets ?? 0) >= 1);
    v += worth(cards) * (careful ? 0.85 - 0.6 * risk : 0.5) + (locked ? 0.05 : 0);
    v += worth(m.steals) * 0.5; // a steal also denies the opponent
  } else {
    v -= cardWorth(m.card) * (careful ? 1.2 : 1);
    if (careful) v -= 0.05 * (10 - RANK[m.card]) / 10; // low loose cards feed more sums
  }
  if (m.preValue > 0) v += worth([...m.pre, ...m.preSteals]) * 0.6;
  return v;
}

/** Best capture value the opponent can make right after a move, averaged over a few deals of their hand. */
function replyThreat(s: State, seat: number, m: Move, rng: Rng, samples: number): number {
  let total = 0;
  for (let i = 0; i < samples; i++) {
    const w = determinize(s, seat, rng);
    apply(w, m);
    if (w.done || w.toMove === seat) continue;
    let best = 0;
    for (const r of legalMoves(w)) {
      if (r.type === 'capture') best = Math.max(best, worth(capturedCards(w, r)));
    }
    total += best;
  }
  return total / samples;
}

class Rookie implements Bot {
  name = 'rookie';
  choose(view: State, seat: number, rng: Rng): Move {
    const moves = legalMoves(view);
    const noticed = moves.filter((m) => {
      if (m.type === 'discard' || m.type === 'takeover') return m.type === 'discard';
      if (m.steals.length || m.preSteals.length || m.preValue) return false; // never looks at the piles
      const n = tableCardsUsed(m);
      if (m.type === 'build') return rng.float() < 0.15;
      return n <= 1 || (n === 2 ? rng.float() < 0.7 : rng.float() < 0.15);
    });
    const caps = noticed.filter((m) => m.type === 'capture');
    if (caps.length) {
      caps.sort((a, b) => capturedCards(view, b).length - capturedCards(view, a).length);
      return caps[0];
    }
    const builds = noticed.filter((m) => m.type === 'build');
    if (builds.length) return rng.pick(builds);
    const discards = noticed.filter((m) => m.type === 'discard');
    if (discards.length) return rng.pick(discards);
    return rng.pick(moves);
  }
}

class Casual implements Bot {
  name = 'casual';
  choose(view: State, seat: number, rng: Rng): Move {
    const moves = legalMoves(view).filter((m) => m.type !== 'takeover' && !m.steals.length && !m.preSteals.length);
    const all = moves.length ? moves : legalMoves(view);
    let best = all[0];
    let bestV = -Infinity;
    for (const m of all) {
      if (m.type === 'capture' && tableCardsUsed(m) >= 3 && rng.float() > 0.8) continue;
      let v = immediate(view, seat, m, false);
      if (m.type === 'build' && m.sets < 2 && !ownBuild(view, seat)) v -= 0.2; // builds only from a pair
      v += rng.float() * 0.05;
      if (v > bestV) {
        bestV = v;
        best = m;
      }
    }
    return best;
  }
}

class Regular implements Bot {
  name = 'regular';
  samples: number;
  replyWeight: number;
  constructor(samples = 6, replyWeight = 0.8) {
    this.samples = samples;
    this.replyWeight = replyWeight;
  }
  scoreMoves(view: State, seat: number, rng: Rng): { m: Move; v: number }[] {
    const moves = legalMoves(view);
    const late = view.deal === 2 && view.hands[seat].length <= 3;
    return moves.map((m) => {
      let v = immediate(view, seat, m, true);
      v -= this.replyWeight * replyThreat(view, seat, m, rng, this.samples);
      if (late && m.type === 'capture') v += 0.25; // play for the last capture
      return { m, v };
    });
  }
  choose(view: State, seat: number, rng: Rng): Move {
    const scored = this.scoreMoves(view, seat, rng);
    scored.sort((a, b) => b.v - a.v);
    return scored[0].m;
  }
}

/** Playout policy for Sharp: Casual's greed with some noise. */
function playout(s: State, rng: Rng): void {
  const casual = new Casual();
  while (!s.done) {
    const moves = legalMoves(s);
    const m = rng.float() < 0.25 ? rng.pick(moves) : casual.choose(s, s.toMove, rng);
    apply(s, m);
  }
}

class Sharp implements Bot {
  name = 'sharp';
  worlds: number;
  top: number;
  constructor(worlds = 12, top = 6) {
    this.worlds = worlds;
    this.top = top;
  }
  choose(view: State, seat: number, rng: Rng): Move {
    const regular = new Regular(3, 0.8);
    const scored = regular.scoreMoves(view, seat, rng).sort((a, b) => b.v - a.v);
    if (scored.length === 1) return scored[0].m;
    const candidates = scored.slice(0, this.top);
    let best = candidates[0].m;
    let bestV = -Infinity;
    for (const { m, v: prior } of candidates) {
      let total = 0;
      for (let w = 0; w < this.worlds; w++) {
        const world = determinize(view, seat, rng);
        apply(world, m);
        playout(world, rng);
        const p = score(world);
        const margin = p[seat] - p[1 - seat];
        total += (margin > 0 ? 1 : margin < 0 ? 0 : 0.5) + margin * 0.01;
      }
      const v = total / this.worlds + prior * 0.001; // near-ties go to the move Regular prefers
      if (v > bestV) {
        bestV = v;
        best = m;
      }
    }
    return best;
  }
}

export function makeBot(level: Level): Bot {
  switch (level) {
    case 'rookie':
      return new Rookie();
    case 'casual':
      return new Casual();
    case 'regular':
      return new Regular();
    case 'sharp':
      return new Sharp();
  }
}

/** One full bot turn: the bot sees only a determinized view of the real state. */
export function botMove(level: Level, real: State, rng: Rng): Move {
  const seat = real.toMove;
  const view = determinize(real, seat, rng);
  return makeBot(level).choose(view, seat, rng);
}
