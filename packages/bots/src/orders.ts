// Four players: what a person asks of the computer partner (Alex, 2026-12-24: "ton partenaire t'écoute"), said aloud:
// the opponents hear it and take it into account (Alex, the same day). Everybody uses the words and what they can see,
// nothing hidden, and the partner never says why it cannot follow.

import { POINTS } from '../../engine/src/cards.ts';
import { takeoverFrom, teamOf } from '../../engine/src/engine.ts';
import type { Build, Move, State } from '../../engine/src/engine.ts';
import { FEATURES, NF, features, makeCtx } from './features.ts';

/**
 * - leave: leave my build to me.
 * - take: take the build on the table: mine if you can, else an opponent's, else your own.
 * - protect: between two moves you find about as good, prefer the one that leaves fewer points within the opponents' reach.
 */
export type Order = 'leave' | 'take' | 'protect';
export const ORDERS: readonly Order[] = ['leave', 'take', 'protect'];

/** An order and the seat that gave it. */
export interface Said {
  order: Order;
  by: number;
}

/** What the order is for the player to move: a request from its partner, words overheard, or nothing. */
function role(view: State, said: Said | undefined): 'partner' | 'rival' | null {
  if (!said || view.hands.length !== 4 || said.by === view.toMove) return null;
  return teamOf(view, said.by) === teamOf(view, view.toMove) ? 'partner' : 'rival';
}

/** The builds an order is about, in the order the partner would go for them. */
function named(view: State, { order, by }: Said): Build[][] {
  const partner = (by + 2) % 4;
  const theirs = view.builds.filter((b) => b.owner === by);
  if (order === 'protect') return [];
  if (order === 'leave') return [theirs];
  return [theirs, view.builds.filter((b) => teamOf(view, b.owner) !== teamOf(view, by)), view.builds.filter((b) => b.owner === partner)];
}

/** Does the move capture one of these builds, or take it over? */
function takes(m: Move, builds: Build[]): boolean {
  const value = m.type === 'capture' ? m.value : m.type === 'takeover' ? takeoverFrom(m) : -1;
  return builds.some((b) => b.value === value);
}

/** The partner, for `leave` and `take`: the moves that follow the order, or all of them when none does. */
export function obey(view: State, moves: Move[], said?: Said): Move[] {
  if (!said || role(view, said) !== 'partner' || said.order === 'protect') return moves;
  const groups = named(view, said);
  if (said.order === 'leave') {
    const rest = moves.filter((m) => !takes(m, groups[0]));
    return rest.length ? rest : moves;
  }
  for (const builds of groups) {
    const out = moves.filter((m) => takes(m, builds));
    if (out.length) return out;
  }
  return moves;
}

/**
 * An opponent who heard the order: how well the move answers it. The build they talk about goes first: take it before
 * they do, or bring your own home. When they protect their points, the points on the table go first.
 */
function answers(view: State, m: Move, said: Said): number {
  if (said.order !== 'protect') return takes(m, named(view, said).find((b) => b.length) ?? []) ? 1 : 0;
  if (m.type !== 'capture') return 0;
  let points = 0;
  for (const cards of [m.take, m.steals, m.pre, m.preSteals]) for (const c of cards) points += POINTS[c];
  for (const b of view.builds) if (b.value === m.value) for (const c of b.cards) points += POINTS[c];
  return points;
}

const at = (name: (typeof FEATURES)[number]): number => FEATURES.indexOf(name);
const REACH = [at('threat_points'), at('last_points'), at('risk_points'), at('team_top_points')];
const F = new Float64Array(NF);

/** Points that each move leaves within the opponents' reach, as far as the player to move can tell. */
function exposed(view: State, moves: Move[]): number[] {
  const ctx = makeCtx(view, view.toMove);
  return moves.map((m) => {
    features(view, m, ctx, F);
    return REACH.reduce((sum, k) => sum + F[k], 0);
  });
}

/** How much each move goes the way of what was said; null when nothing said matters here. */
function leaning(view: State, moves: Move[], said: Said | undefined): number[] | null {
  const who = role(view, said);
  if (!said || !who) return null;
  if (who === 'rival') return moves.map((m) => answers(view, m, said));
  return said.order === 'protect' ? exposed(view, moves).map((x) => -x) : null;
}

/**
 * How far from the best score an opponent goes to answer, as a share of `slack`. Rushing at the build they talk about
 * costs the opponents games (2 to 3 points of win rate with a full slack), so it only settles near ties.
 */
const RIVAL: Record<Order, number> = { leave: 0.15, take: 0.15, protect: 1 };

/** Index of the best score. After an order, of the move that suits it most among those within `slack` of the best score. */
export function choice(view: State, moves: Move[], scores: ArrayLike<number>, slack: number, said?: Said): number {
  let best = 0;
  for (let i = 1; i < moves.length; i++) if (scores[i] > scores[best]) best = i;
  const lean = leaning(view, moves, said);
  if (!said || !lean) return best;
  const floor = scores[best] - slack * (role(view, said) === 'rival' ? RIVAL[said.order] : 1);
  for (let i = 0; i < moves.length; i++) {
    const more = lean[i] - lean[best];
    if (scores[i] >= floor && (more > 1e-9 || (more > -1e-9 && scores[i] > scores[best]))) best = i;
  }
  return best;
}

/** The first `top` of the ranked moves, plus the first one that answers what an opponent said. */
export function shortlist<T>(view: State, ranked: T[], top: number, move: (x: T) => Move, said?: Said): T[] {
  const out = ranked.slice(0, top);
  if (!said || role(view, said) !== 'rival' || out.some((x) => answers(view, move(x), said) > 0)) return out;
  const extra = ranked.find((x) => answers(view, move(x), said) > 0);
  return extra === undefined ? out : [...out, extra];
}

/** For the bots that do not score their moves: the captures and the safest discards, or the moves that answer the opponents. */
export function careful(view: State, moves: Move[], said?: Said): Move[] {
  const lean = leaning(view, moves, said);
  if (!lean) return moves;
  if (role(view, said) === 'rival') {
    const most = Math.max(...lean);
    return most > 0 ? moves.filter((_, i) => lean[i] === most) : moves;
  }
  const safest = Math.max(...lean.filter((_, i) => moves[i].type === 'discard'));
  return moves.filter((m, i) => m.type !== 'discard' || lean[i] >= safest - 1e-9);
}
