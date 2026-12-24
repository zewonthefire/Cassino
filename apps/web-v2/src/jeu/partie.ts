// One game: its deal, its moves, what is saved, and what is shown on the table. Pure logic, no React.
import { Rng, apply, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, opponentsOf, score, takeoverFrom, teamOf, type Move, type State } from '@kassino/engine';
import type { Preset } from '@kassino/engine';

export interface Entry {
  seat: number;
  before: State;
  move: Move;
}

/** What is saved after every move: enough to deal the same cards and play the same moves again. */
export interface Saved {
  v: 1;
  seed: number;
  /** Tells one game from another when two tabs are open. */
  id?: string;
  /** Two today. Kept with the game, so that today's games still open once there are more. */
  players: 2 | 3 | 4;
  /** The side of each seat. */
  teams: number[];
  /** The person's seat; seat 0 leads. */
  seat: number;
  level: string;
  preset: Preset;
  deck: number[];
  moves: Move[];
}

/** The table as drawn: the state, and the place of each loose card. A card never changes place. */
export interface Shown {
  s: State;
  slots: (number | null)[];
  /** The most places used at once since the deal: the table shrinks at most once, and not back before the next deal. */
  most: number;
}

export interface Game {
  saved: Saved;
  /** Test positions start from a given state instead of a deal, and are never saved. */
  start: State;
  test: boolean;
  s: State;
  shown: Shown;
  log: Entry[];
}

export const freshSeed = () => (Math.random() * 2 ** 32) >>> 0;

export function newGame(o: { level: string; preset?: Preset; seed?: number; seat?: number }): Game {
  const seed = o.seed ?? freshSeed();
  const saved: Saved = { v: 1, id: `${Date.now().toString(36)}${freshSeed().toString(36)}`, players: 2, teams: [0, 1], seed, seat: o.seat ?? (seed & 1 ? 0 : 1), level: o.level, preset: o.preset ?? 'khasino', deck: new Rng(seed).shuffle(fullDeck()), moves: [] };
  return restore(saved);
}

/** Replays the saved moves one by one, without any animation. */
export function restore(saved: Saved, from?: State): Game {
  const start = from ?? dealFromDeck(makeRules(saved.preset), saved.deck, saved.players);
  let game: Game = { saved: { ...saved, moves: [] }, start, test: !!from, s: start, shown: showFirst(start), log: [] };
  for (const m of saved.moves) game = playOn(game, m);
  return game;
}

/** Plays a move after checking it against the engine's exhaustive list. */
export function playOn(g: Game, move: Move): Game {
  const key = exactMoveKey(move);
  const legal = legalMovesExhaustive(g.s).find((m) => exactMoveKey(m) === key);
  if (!legal) throw new Error(`illegal move: ${key}`);
  const s = clone(g.s);
  apply(s, legal);
  return {
    ...g,
    s,
    saved: { ...g.saved, moves: [...g.saved.moves, legal] },
    shown: showNext(g.shown, s),
    log: [...g.log, { seat: g.s.toMove, before: g.s, move: legal }],
  };
}

/** Same deal, same moves so far: the computer always answers with the same move. */
export const botSeed = (g: Game) => mix(g.saved.seed, g.s.ply, 0xb07);

// ---------------------------------------------------------------- what is drawn

export const showFirst = (s: State): Shown => ({ s, slots: s.loose.slice(), most: s.loose.length });

export function showNext(prev: Shown, s: State): Shown {
  const slots = prev.slots.map((c) => (c !== null && s.loose.includes(c) ? c : null));
  for (const c of s.loose) {
    if (slots.includes(c)) continue;
    const free = slots.indexOf(null);
    if (free < 0) slots.push(c);
    else slots[free] = c;
  }
  while (slots.length && slots[slots.length - 1] === null) slots.pop();
  return { s, slots, most: prev.s.deal === s.deal ? Math.max(prev.most, slots.length) : slots.length };
}

/** Where the next card laid will land. */
export const nextSlot = (x: Shown, taken: readonly number[] = []): number => {
  const i = x.slots.findIndex((c) => c === null || taken.includes(c));
  return i < 0 ? x.slots.length : i;
};

/**
 * The state right after the move alone: before the second deal hands out new cards, and before the last
 * capturer picks up the table. The screen shows this moment, then the rest.
 */
export function justAfter(before: State, m: Move): State {
  const s = clone(before);
  const next = (before.toMove + 1) % s.hands.length;
  // One card more in the next hand keeps the engine from dealing or sweeping.
  const last = s.hands.every((h, seat) => seat === before.toMove || !h.length);
  if (last) s.hands[next] = [m.card];
  apply(s, m);
  if (last) s.hands[next] = [];
  return s;
}

/** From this many cards on, the hand is a single row of whole cards. */
export const ONE_ROW = 5;

/**
 * The person's hand by fixed places: sorted once at the deal; a played card leaves a hole. `row`: the hand as it
 * was when the turn began. Once it fits in one row the holes close, and only then.
 */
export function places(g: Game, s: State, row: readonly number[] = []): (number | null)[] {
  const me = g.saved.seat;
  const now = s.hands[me];
  const held = now.every((c) => row.includes(c)) ? row : now;
  const dealt = held.length <= ONE_ROW ? held.filter((c) => !now.includes(c)) : g.log.filter((e) => e.seat === me && e.before.deal === s.deal && !now.includes(e.move.card)).map((e) => e.move.card);
  const rank = (c: number) => (c % 10) * 4 + Math.floor(c / 10);
  return [...now, ...dealt].sort((a, b) => rank(a) - rank(b)).map((c) => (now.includes(c) ? c : null));
}

// ---------------------------------------------------------------- reading a move

export interface Loss {
  build?: number;
  /** The build was taken over with a higher value, not captured. */
  raised?: boolean;
  /** Cards stolen from the pile, the top one first. */
  cards: number[];
}

/** What the opponent's move took from the person: their build, or cards of their pile. */
export function lossOf(e: Entry, me: number): Loss | null {
  if (teamOf(e.before, e.seat) === teamOf(e.before, me)) return null;
  const { before: s, move: m } = e;
  const pile = s.piles[me];
  const out: Loss = { cards: [...m.preSteals, ...m.steals].filter((c) => pile.includes(c)).sort((a, b) => pile.indexOf(b) - pile.indexOf(a)) };
  if (m.type === 'capture' && s.builds.some((b) => b.owner === me && b.value === m.value)) out.build = m.value;
  if (m.type === 'takeover') {
    out.build = takeoverFrom(m);
    out.raised = true;
  }
  return out.build !== undefined || out.cards.length ? out : null;
}

/** The seats that play against the person: one today. */
export const rivals = (g: Game): number[] => opponentsOf(g.s, g.saved.seat);
/** The person made at least one move: before that there is nothing to come back to. */
export const begun = (g: Game): boolean => g.log.some((e) => e.seat === g.saved.seat);

export interface Result {
  mine: number;
  theirs: number;
}
export function resultOf(g: Game): Result {
  const points = score(g.s);
  return { mine: points[g.saved.seat], theirs: Math.max(...rivals(g).map((seat) => points[seat])) };
}

/** Winner deals, so the loser leads the next game; after a draw the same side leads again. */
export function nextSeat(g: Game): number {
  const r = resultOf(g);
  return r.mine > r.theirs ? 1 : r.mine < r.theirs ? 0 : g.saved.seat;
}
