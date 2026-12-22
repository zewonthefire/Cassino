// Game loop. Bots only ever see determinize(state, seat): no peeking by construction.

import { cardName, cardsName } from '../../../packages/engine/src/cards.ts';
import { apply, determinize, newGame, scoreDetail, takeoverFrom } from '../../../packages/engine/src/engine.ts';
import type { Move, Rules, ScoreDetail, State } from '../../../packages/engine/src/engine.ts';
import type { Bot } from '../../../packages/bots/src/bots.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';

export interface GameResult {
  points: number[];
  detail: ScoreDetail;
  plies: number;
}

export type MoveHook = (s: State, m: Move, seat: number) => void;

/** Play one game from a deck seed, one bot per seat (2 to 4; four play as partners). Seat 0 moves first. Fully reproducible. */
export function playGame(rules: Rules, deckSeed: number, bots: Bot[], botSeed: number, hook?: MoveHook): GameResult {
  const s = newGame(rules, new Rng(deckSeed), bots.length as Players);
  const viewRng = new Rng(mix(botSeed, 0x51ce));
  const rngs = bots.map((_, seat) => new Rng(mix(botSeed, seat + 1)));
  while (!s.done) {
    const seat = s.toMove;
    const view = determinize(s, seat, viewRng);
    const m = bots[seat].choose(view, seat, rngs[seat]);
    if (hook) hook(s, m, seat);
    apply(s, m);
  }
  const detail = scoreDetail(s);
  return { points: detail.points, detail, plies: s.ply };
}

/**
 * Results of A against B. With three players B holds the two other seats, and a game is worth one win shared by the
 * players tied for first: aWins and bWins then hold fractions, draws stays 0, and diff compares A with the mean of
 * the two others.
 */
export interface PairResult {
  aWins: number;
  bWins: number;
  draws: number;
  /** Sum of (A points - B points). */
  diff: number;
  aPoints: number;
  bPoints: number;
  games: number;
}

export function emptyPair(): PairResult {
  return { aWins: 0, bWins: 0, draws: 0, diff: 0, aPoints: 0, bPoints: 0, games: 0 };
}

export function addPair(t: PairResult, r: PairResult): void {
  t.aWins += r.aWins;
  t.bWins += r.bWins;
  t.draws += r.draws;
  t.diff += r.diff;
  t.aPoints += r.aPoints;
  t.bPoints += r.bPoints;
  t.games += r.games;
}

/** Sides at the table: three singles, or two (seats 0 and 2 against 1 and 3 with four players). */
export function sidesOf(players: Players): 2 | 3 {
  return players === 3 ? 3 : 2;
}

/** Who sits where in game g of a deal: A holds side g, B the rest. */
export function seating<T>(a: T, b: T, players: Players, g: number): T[] {
  const sides = sidesOf(players);
  return Array.from({ length: players }, (_, seat) => (seat % sides === g % sides ? a : b));
}

/** Share of the win for a side: 1 when alone in first place, 1/k when k sides tie for it, else 0. */
export function winShare(points: number[], side: number): number {
  const best = Math.max(...points);
  return points[side] === best ? 1 / points.filter((p) => p === best).length : 0;
}

/** The same deck played once with A on each side of the table: two games (mirrored), or three with three players. */
export function playMirrored(rules: Rules, deckSeed: number, a: Bot, b: Bot, botSeed: number, players: Players = 2): PairResult {
  const r = emptyPair();
  const sides = sidesOf(players);
  for (let g = 0; g < sides; g++) {
    const res = playGame(rules, deckSeed, seating(a, b, players, g), mix(botSeed, g));
    const pa = res.points[g];
    const pb = (res.points.reduce((t, p) => t + p, 0) - pa) / (sides - 1);
    r.games++;
    r.aPoints += pa;
    r.bPoints += pb;
    r.diff += pa - pb;
    if (sides === 3) {
      const share = winShare(res.points, g);
      r.aWins += share;
      r.bWins += 1 - share;
    } else if (pa > pb) r.aWins++;
    else if (pb > pa) r.bWins++;
    else r.draws++;
  }
  return r;
}

// ---------------------------------------------------------------- French descriptions

export function describeMove(s: State, m: Move): string {
  const parts: string[] = [];
  if (m.pre.length || m.preSteals.length) {
    const what = [...m.pre.map(cardName), ...m.preSteals.map((x) => cardName(x) + ' (volé)')].join(' + ');
    parts.push(`range ${what} dans sa construction de ${m.preValue}, puis`);
  }
  const c = cardName(m.card);
  switch (m.type) {
    case 'capture': {
      const what: string[] = [];
      if (m.take.length) what.push(cardsName(m.take));
      const b = s.builds.find((x) => x.value === m.value);
      if (b) what.push(`la construction de ${b.value} (${cardsName(b.cards)})${b.owner === s.toMove ? '' : ' adverse'}`);
      if (m.steals.length) what.push(`vole ${cardsName(m.steals)} sur le tas adverse`);
      parts.push(`joue ${c} et ramasse ${what.join(' + ')}`);
      break;
    }
    case 'build': {
      const own = s.builds.find((x) => x.owner === s.toMove);
      const mats = [c, ...m.take.map(cardName), ...m.steals.map((x) => cardName(x) + ' (volé)')].join(' + ');
      parts.push(own ? `augmente sa construction de ${m.value} avec ${mats}` : `construit ${m.value} avec ${mats}${m.sets > 1 ? ` (${m.sets} paquets, verrouillée)` : ''}`);
      break;
    }
    case 'takeover':
      parts.push(`pose ${c} sur la construction adverse de ${takeoverFrom(m)} et la reprend comme ${m.value}${m.take.length || m.steals.length ? ` avec ${[...m.take.map(cardName), ...m.steals.map((x) => cardName(x) + ' (volé)')].join(' + ')}` : ''}`);
      break;
    case 'discard':
      parts.push(`pose ${c} sur la table`);
      break;
  }
  return parts.join(' ');
}

export function describeTable(s: State): string {
  const builds = s.builds.map((b) => `[${b.value}${b.sets > 1 ? '🔒' : ''} J${b.owner + 1}: ${cardsName(b.cards)}]`).join(' ');
  return `Table : ${cardsName(s.loose)}${builds ? '  ' + builds : ''}`;
}
