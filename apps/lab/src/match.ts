// Game loop. Bots only ever see determinize(state, seat): no peeking by construction.

import { cardName, cardsName } from '../../../packages/engine/src/cards.ts';
import { apply, determinize, newGame, scoreDetail, takeoverFrom } from '../../../packages/engine/src/engine.ts';
import type { Move, Rules, ScoreDetail, State } from '../../../packages/engine/src/engine.ts';
import type { Bot } from '../../../packages/bots/src/bots.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';

export interface GameResult {
  points: number[];
  detail: ScoreDetail;
  plies: number;
}

export type MoveHook = (s: State, m: Move, seat: number) => void;

/** Play one game from a deck seed. bots[0] sits in seat 0 (moves first). Fully reproducible. */
export function playGame(rules: Rules, deckSeed: number, bots: Bot[], botSeed: number, hook?: MoveHook): GameResult {
  const s = newGame(rules, new Rng(deckSeed));
  const viewRng = new Rng(mix(botSeed, 0x51ce));
  const rngs = [new Rng(mix(botSeed, 1)), new Rng(mix(botSeed, 2))];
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

/** Mirrored deal: the same deck played twice with seats swapped. */
export function playMirrored(rules: Rules, deckSeed: number, a: Bot, b: Bot, botSeed: number): PairResult {
  const r = emptyPair();
  for (let g = 0; g < 2; g++) {
    const bots = g === 0 ? [a, b] : [b, a];
    const res = playGame(rules, deckSeed, bots, mix(botSeed, g));
    const pa = res.points[g === 0 ? 0 : 1];
    const pb = res.points[g === 0 ? 1 : 0];
    r.games++;
    r.aPoints += pa;
    r.bPoints += pb;
    r.diff += pa - pb;
    if (pa > pb) r.aWins++;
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
