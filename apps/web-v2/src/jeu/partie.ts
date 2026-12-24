// One game: its deal, its moves, what is saved, and what is shown on the table. Pure logic, no React.
import { POINTS, Rng, SPADE, apply, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, opponentsOf, score, takeoverFrom, teamOf, type Move, type State } from '@kassino/engine';
import { orderAfter } from '../../../web/src/game/useGame.ts';
import type { Order, Said } from '@kassino/bots';
import type { Preset } from '@kassino/engine';
import { placeOf, type Person, type Place, type Players } from './convives.ts';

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
  players: Players;
  /** The side of each seat. */
  teams: number[];
  /** The person's seat; seat 0 leads. */
  seat: number;
  /** The level of each seat; empty for a person. */
  levels: string[];
  /** Two people on one phone, by seat. `seat` is then whoever holds it. */
  people?: Person[];
  /** A level could not load and another one played for it: the game does not count. */
  standIn?: boolean;
  /** The seat whose level could not load. */
  absent?: number;
  /** Four players: what the person asked of their partner, as long as it holds. */
  order?: Order | null;
  preset: Preset;
  /** Two players: the other one opens the second deal. Missing in games saved before that rule (see `restore`). */
  alternate?: boolean;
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

const TEAMS: Record<Players, number[]> = { 2: [0, 1], 3: [0, 1, 2], 4: [0, 1, 0, 1] };

/** `level`: one for everybody, or one for each place around the table. */
export function newGame(o: { level: string | ((p: Place) => string); players?: Players; preset?: Preset; seed?: number; seat?: number; people?: Person[] }): Game {
  const seed = o.seed ?? freshSeed();
  const players = o.players ?? 2;
  const seat = o.seat ?? (players === 2 ? (seed & 1 ? 0 : 1) : seed % players);
  const levels = TEAMS[players].map((_, x) => (o.people || x === seat ? '' : typeof o.level === 'string' ? o.level : o.level(placeOf(x, seat, players))));
  const saved: Saved = { v: 1, id: `${Date.now().toString(36)}${freshSeed().toString(36)}`, players, teams: TEAMS[players], seed, seat, levels, preset: o.preset ?? 'khasino', deck: new Rng(seed).shuffle(fullDeck()), moves: [], ...(o.people && { people: o.people }) };
  return restore(saved);
}

/** Moves in the first deal of two players. */
const FIRST_DEAL = 20;

/** Replays the saved moves one by one, without any animation. */
export function restore(saved: Saved, from?: State): Game {
  // A game saved in its second deal, before the opener changed between deals, ends the way it began.
  const alternate = saved.alternate ?? saved.moves.length < FIRST_DEAL;
  const start = from ?? dealFromDeck({ ...makeRules(saved.preset), dealsAlternate: alternate }, saved.deck, saved.players);
  let game: Game = { saved: { ...saved, alternate, moves: [] }, start, test: !!from, s: start, shown: showFirst(start), log: [] };
  for (const m of saved.moves) game = playOn(game, m);
  // What was asked of the partner may have been asked after the last move.
  return { ...game, saved: { ...game.saved, order: saved.order ?? null } };
}

/** The game as it was before its last move, or its last `n`. */
export const rewind = (g: Game, n = 1): Game => restore({ ...g.saved, moves: g.saved.moves.slice(0, g.saved.moves.length - n) }, g.test ? g.start : undefined);

/** How many moves in a row the others have just played: two when the one who ended the first deal opens the second. */
export const sinceMine = (g: Game, me: number): number => g.log.length - 1 - g.log.map((e) => e.seat === me).lastIndexOf(true);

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
    saved: { ...g.saved, order: orderAfter(g.saved.order ?? null, g.s, s, g.saved.seat), moves: [...g.saved.moves, legal] },
    shown: showNext(g.shown, s),
    log: [...g.log, { seat: g.s.toMove, before: g.s, move: legal }],
  };
}

/** Another tab saved `saved` (null: it saw the end): this game is an earlier moment, and must not be written over the other. */
export const playedElsewhere = (saved: Saved | null, here: Game): boolean =>
  !here.test && (saved ? saved.id !== here.saved.id || saved.moves.length > here.saved.moves.length : begun(here));

/** What everybody at the table heard the person ask of their partner: the computers all play with it. */
export const saidTo = (g: Game): Said | undefined => (g.saved.order ? { order: g.saved.order, by: g.saved.seat } : undefined);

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

/**
 * The person's hand, sorted. `row`: the hand as it was when the turn began. A played card leaves a hole there
 * while the move is told; the holes close during the others' turn.
 */
export function places(g: Game, s: State, row: readonly number[] = []): (number | null)[] {
  const me = g.saved.seat;
  const now = s.hands[me];
  const held = now.every((c) => row.includes(c)) ? row : now;
  const rank = (c: number) => (c % 10) * 4 + Math.floor(c / 10);
  return [...held].sort((a, b) => rank(a) - rank(b)).map((c) => (now.includes(c) ? c : null));
}

// ---------------------------------------------------------------- reading a move

export interface Loss {
  /** Who took it, and whose it was: you, or your partner. */
  by: number;
  from: number;
  build?: number;
  /** The build was taken over with a higher value, not captured. */
  raised?: boolean;
  /** Taken by your partner, for the team: said, but nothing is lost. */
  ours?: boolean;
  /** Cards stolen from the pile, the top one first. */
  cards: number[];
}

/** What a move took from your side: builds and cards of the piles, one entry per owner. */
export function lossesOf(e: Entry, me: number): Loss[] {
  const { before: s, move: m, seat: by } = e;
  if (teamOf(s, by) === teamOf(s, me)) return [];
  const stolen = [...m.preSteals, ...m.steals];
  const hit = m.type === 'capture' ? m.value : m.type === 'takeover' ? takeoverFrom(m) : 0;
  const out: Loss[] = [];
  s.piles.forEach((pile, from) => {
    if (teamOf(s, from) !== teamOf(s, me)) return;
    const loss: Loss = { by, from, cards: stolen.filter((c) => pile.includes(c)).sort((a, b) => pile.indexOf(b) - pile.indexOf(a)) };
    if (s.builds.some((b) => b.owner === from && b.value === hit)) {
      loss.build = hit;
      if (m.type === 'takeover') loss.raised = true;
    }
    if (loss.build !== undefined || loss.cards.length) out.push(loss);
  });
  return out;
}

/** Your build, captured by your partner: it leaves the table like a loss, and is said the same way. */
export function givenOf(e: Entry, me: number): Loss[] {
  const { before: s, move: m, seat: by } = e;
  const mine = by !== me && teamOf(s, by) === teamOf(s, me) && m.type === 'capture' && s.builds.some((b) => b.owner === me && b.value === m.value);
  return mine ? [{ by, from: me, build: m.value, cards: [], ours: true }] : [];
}

/** What one player lost since the person's last turn, put together: one mark for the cards, one place for the builds. */
export function lostBy(losses: readonly Loss[], from: number): { cards: number[]; builds: Loss[] } {
  const own = losses.filter((l) => l.from === from);
  return { cards: own.flatMap((l) => l.cards), builds: own.filter((l) => l.build !== undefined) };
}

/** The moves of the others since the person's last one, in this deal, oldest first. */
export function roundOf(log: readonly Entry[], me: number, deal: number): Entry[] {
  const from = log.map((e) => e.seat === me).lastIndexOf(true) + 1;
  return log.slice(from).filter((e) => e.before.deal === deal);
}

const worth = (cards: readonly number[]) => cards.length + 3 * cards.reduce((n, c) => n + POINTS[c], 0);
/** How much a move cost the person's side: cards lost, those that score above all. */
export function harm(e: Entry, me: number): number {
  return lossesOf(e, me).reduce((n, l) => n + worth(l.cards) + (l.build === undefined ? 0 : worth(e.before.builds.find((b) => b.owner === l.from && b.value === l.build)!.cards)), 0);
}

/** Cards, spades and scoring cards of one side: a seat, or both seats of a team. `alone`: this seat's pile only. */
export function sideOf(s: State, seat: number, alone = false): { cards: number; spades: number; scoring: number[]; points: number } {
  const pile = s.piles.flatMap((p, x) => ((alone ? x === seat : teamOf(s, x) === teamOf(s, seat)) ? p : []));
  const scoring = pile.filter((c) => POINTS[c] > 0);
  return { cards: pile.length, spades: pile.reduce((n, c) => n + SPADE[c], 0), scoring, points: scoring.reduce((n, c) => n + POINTS[c], 0) };
}

/** The seats that play against the person. */
export const rivals = (g: Game): number[] => opponentsOf(g.s, g.saved.seat);
/** A person made at least one move: before that there is nothing to come back to. */
export const begun = (g: Game): boolean => g.log.some((e) => !g.saved.levels[e.seat]);

export interface Result {
  mine: number;
  /** The best of the others. */
  theirs: number;
  /** 1: nobody has more. */
  rank: number;
  /** Somebody else has as many points. */
  tied: boolean;
  won: boolean;
  /** The seats with the most points. */
  first: number[];
}
export function resultOf(g: Game): Result {
  const points = score(g.s);
  const others = rivals(g).map((seat) => points[seat]);
  const mine = points[g.saved.seat];
  const theirs = Math.max(...others);
  return { mine, theirs, rank: 1 + others.filter((x) => x > mine).length, tied: others.includes(mine), won: mine > theirs, first: points.flatMap((x, seat) => (x === Math.max(mine, theirs) ? [seat] : [])) };
}

/**
 * With two players the opener changes from one game to the next, whoever won (Alex, 2026-12-24). `last`: what opened
 * the last game dealt that way, the person's seat or the number of the one who led (see `openerOf`).
 */
export const openerOf = (g: Saved): number => (g.people ? g.people[0].n : g.seat);
export const seatAfter = (last: number | null): number | undefined => (last === null ? undefined : 1 - last);
/** Two people on one phone: seat 0 leads, and it goes to the one who did not lead the last game. */
export const seated = (people: Person[], last: number | null): Person[] => (people[0].n === last ? [...people].reverse() : people);

/** Three or four players: the winner deals, so the player on their right leads the next game; after a draw the same seat leads again. */
export function nextSeat(g: Game): number {
  const { seat: me, players: n } = g.saved;
  const { won, first } = resultOf(g);
  if (!won && first.includes(me)) return me;
  return (me - ((won ? me : first[0]) + 1) + 2 * n) % n;
}
