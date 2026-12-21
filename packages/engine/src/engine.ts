// Kassino rules engine: South African 40-card Casino, two players.
// State, move format and function names follow the self-play lab engine's API (ENGINE_API.md),
// so the game, the lab and every bot share one set of types.
//
// Rules are the "Kassino rules, variants and canonical ruleset" document, R1 to R19, Khasino preset
// by default, Pagat preset as an option.

import { RANK, SPADE, POINTS, TEN_OF_DIAMONDS, TWO_OF_SPADES, cardWorth, fullDeck } from './cards.ts';
import { Rng } from './rng.ts';

export interface Rules {
  preset: 'khasino' | 'pagat';
  /** Pagat spades: each side with 5 or more spades scores 1 (10 points a deal). Khasino: majority 2, tie 1 each. */
  spadesFivePlus: boolean;
  /** Pagat: the top card of an opponent's pile can be captured directly, like a loose card, with no base. */
  directSteal: boolean;
  /**
   * After a steal, may the card beneath be stolen in the same move?
   * none: never. paired: only if the stolen card above was combined with a table or hand card (R15, Alex 2026-12-21).
   * all: always.
   */
  stealChain: 'none' | 'paired' | 'all';
  /** A stolen card that forms a set alone must come with a hand or table card joining or capturing the same base. */
  stealAloneNeedsJoin: boolean;
  /** May a stolen card go into a build the mover is creating this turn? Project rule: no. */
  stealOnCreate: boolean;
}

export function makeRules(text = 'khasino'): Rules {
  const [preset, opts = ''] = text.split(':');
  let r: Rules;
  if (preset === 'pagat') {
    r = { preset: 'pagat', spadesFivePlus: true, directSteal: true, stealChain: 'paired', stealAloneNeedsJoin: true, stealOnCreate: false };
  } else if (preset === 'khasino' || preset === '') {
    r = { preset: 'khasino', spadesFivePlus: false, directSteal: false, stealChain: 'paired', stealAloneNeedsJoin: true, stealOnCreate: false };
  } else {
    throw new Error(`unknown rules preset: ${preset}`);
  }
  for (const kv of opts.split(',').filter(Boolean)) {
    const [k, v] = kv.split('=');
    const rec = r as unknown as Record<string, unknown>;
    if (!(k in rec)) throw new Error(`unknown rule option: ${k}`);
    rec[k] = typeof rec[k] === 'boolean' ? v === '1' || v === 'true' : v;
  }
  return r;
}

export interface Build {
  value: number;
  owner: number;
  cards: number[];
  /** Number of sets. 2 or more means augmented: the value is locked and nobody can take it over. */
  sets: number;
}

export interface State {
  rules: Rules;
  hands: number[][];
  stock: number[];
  loose: number[];
  builds: Build[];
  /** Capture piles, face up; the last element is the top card. */
  piles: number[][];
  deal: 1 | 2;
  toMove: 0 | 1;
  lastCapturer: -1 | 0 | 1;
  done: boolean;
  ply: number;
}

export type MoveType = 'capture' | 'build' | 'takeover' | 'discard';

/**
 * One whole turn.
 * capture: value = rank of the card; take = loose cards won; the build of that value is always taken too.
 * build: value = build value; creates the mover's build or augments it; sets = number of sets added.
 * takeover: value = new value; the target is the opponent's single build of value - rank.
 * discard: the card is laid loose.
 * steals: cards taken from the opponent's pile, top first.
 * pre / preSteals / preValue / preSets: table sets moved into the mover's own build before the card is played
 * (creating it from loose cards if the mover has none). preValue 0 means no table sets.
 */
export interface Move {
  type: MoveType;
  card: number;
  value: number;
  take: number[];
  steals: number[];
  sets: number;
  pre: number[];
  preValue: number;
  preSets: number;
  preSteals: number[];
}

export function dealFromDeck(rules: Rules, deck: number[]): State {
  if (deck.length !== 40) throw new Error('a deck has 40 cards');
  return {
    rules,
    hands: [deck.slice(0, 10), deck.slice(10, 20)],
    stock: deck.slice(20),
    loose: [],
    builds: [],
    piles: [[], []],
    deal: 1,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
  };
}

export function newGame(rules: Rules, rng: Rng): State {
  return dealFromDeck(rules, rng.shuffle(fullDeck()));
}

export function clone(s: State): State {
  return {
    rules: s.rules,
    hands: s.hands.map((h) => h.slice()),
    stock: s.stock.slice(),
    loose: s.loose.slice(),
    builds: s.builds.map((b) => ({ value: b.value, owner: b.owner, cards: b.cards.slice(), sets: b.sets })),
    piles: s.piles.map((p) => p.slice()),
    deal: s.deal,
    toMove: s.toMove,
    lastCapturer: s.lastCapturer,
    done: s.done,
    ply: s.ply,
  };
}

export function ownBuild(s: State, seat: number): Build | undefined {
  return s.builds.find((b) => b.owner === seat);
}

/** Cards in the order they go on a pile, bottom first: highest rank first, lowest on top (R9).
 *  Among equal ranks the more valuable card goes deeper, which is what a capturing player always prefers. */
export function pileOrder(cards: number[]): number[] {
  return cards.slice().sort((a, b) => RANK[b] - RANK[a] || cardWorth(b) - cardWorth(a) || b - a);
}

function removeCards(from: number[], cards: readonly number[]): void {
  for (const c of cards) {
    const i = from.indexOf(c);
    if (i < 0) throw new Error(`card ${c} not found`);
    from.splice(i, 1);
  }
}

function takeFromPile(pile: number[], steals: readonly number[]): void {
  for (const c of steals) {
    if (pile[pile.length - 1] !== c) throw new Error(`card ${c} is not on top of the pile`);
    pile.pop();
  }
}

/** Applies a move in place. Deals the second deal and ends the game when the hands run out. */
export function apply(s: State, m: Move): void {
  const me = s.toMove;
  const opp = 1 - me;
  removeCards(s.hands[me], [m.card]);

  if (m.preValue > 0) {
    removeCards(s.loose, m.pre);
    takeFromPile(s.piles[opp], m.preSteals);
    const mine = ownBuild(s, me);
    const cards = [...m.pre, ...m.preSteals];
    if (mine) {
      mine.cards.push(...cards);
      mine.sets += m.preSets;
    } else {
      s.builds.push({ value: m.preValue, owner: me, cards, sets: m.preSets });
    }
  }

  switch (m.type) {
    case 'capture': {
      removeCards(s.loose, m.take);
      takeFromPile(s.piles[opp], m.steals);
      const won = [m.card, ...m.take, ...m.steals];
      const bi = s.builds.findIndex((b) => b.value === m.value);
      if (bi >= 0) {
        won.push(...s.builds[bi].cards);
        s.builds.splice(bi, 1);
      }
      s.piles[me].push(...pileOrder(won));
      s.lastCapturer = me as 0 | 1;
      break;
    }
    case 'build': {
      removeCards(s.loose, m.take);
      takeFromPile(s.piles[opp], m.steals);
      const cards = [m.card, ...m.take, ...m.steals];
      const mine = ownBuild(s, me);
      if (mine) {
        mine.cards.push(...cards);
        mine.sets += m.sets;
      } else {
        s.builds.push({ value: m.value, owner: me, cards, sets: m.sets });
      }
      break;
    }
    case 'takeover': {
      const from = m.value - RANK[m.card];
      const ti = s.builds.findIndex((b) => b.owner === opp && b.value === from && b.sets === 1);
      if (ti < 0) throw new Error('no build to take over');
      const target = s.builds[ti];
      const mine = ownBuild(s, me);
      if (mine) {
        mine.cards.push(...target.cards, m.card);
        mine.sets += 1;
        s.builds.splice(ti, 1);
      } else {
        target.owner = me;
        target.value = m.value;
        target.cards.push(m.card);
      }
      break;
    }
    case 'discard':
      s.loose.push(m.card);
      break;
  }

  s.toMove = opp as 0 | 1;
  s.ply++;
  if (s.hands[0].length === 0 && s.hands[1].length === 0) {
    if (s.stock.length > 0) {
      s.hands[0] = s.stock.slice(0, 10);
      s.hands[1] = s.stock.slice(10, 20);
      s.stock = s.stock.slice(20);
      s.deal = 2;
    } else {
      if (s.lastCapturer >= 0 && s.loose.length > 0) {
        s.piles[s.lastCapturer].push(...pileOrder(s.loose));
      }
      s.loose = [];
      s.done = true;
    }
  }
}

export interface ScoreDetail {
  points: number[];
  cards: number[];
  spades: number[];
  aces: number[];
  /** Seat holding the card, or -1. */
  tenDiamonds: number;
  twoSpades: number;
}

export function scoreDetail(s: State): ScoreDetail {
  const cards = s.piles.map((p) => p.length);
  const spades = s.piles.map((p) => p.reduce((n, c) => n + SPADE[c], 0));
  const aces = s.piles.map((p) => p.filter((c) => RANK[c] === 1).length);
  const tenDiamonds = s.piles.findIndex((p) => p.includes(TEN_OF_DIAMONDS));
  const twoSpades = s.piles.findIndex((p) => p.includes(TWO_OF_SPADES));
  const points = s.piles.map((p) => p.reduce((n, c) => n + (RANK[c] === 1 ? 1 : 0), 0));
  if (tenDiamonds >= 0) points[tenDiamonds] += 2;
  if (twoSpades >= 0) points[twoSpades] += 1;
  const majority = (xs: number[], pts: number) => {
    if (xs[0] > xs[1]) points[0] += pts;
    else if (xs[1] > xs[0]) points[1] += pts;
    else {
      points[0] += pts / 2;
      points[1] += pts / 2;
    }
  };
  majority(cards, 2);
  if (s.rules.spadesFivePlus) spades.forEach((n, i) => { if (n >= 5) points[i] += 1; });
  else majority(spades, 2);
  return { points, cards, spades, aces, tenDiamonds, twoSpades };
}

export function score(s: State): number[] {
  return scoreDetail(s).points;
}

/** Cards a seat cannot see: the opponent's hand and the stock. */
export function unseenCards(s: State, seat: number): number[] {
  const seen = new Uint8Array(40);
  for (const c of s.hands[seat]) seen[c] = 1;
  for (const c of s.loose) seen[c] = 1;
  for (const b of s.builds) for (const c of b.cards) seen[c] = 1;
  for (const p of s.piles) for (const c of p) seen[c] = 1;
  const out: number[] = [];
  for (let c = 0; c < 40; c++) if (!seen[c]) out.push(c);
  return out;
}

/**
 * A copy of the state in which the opponent's hand and the stock are re-dealt at random from the cards
 * this seat cannot see. Keeps R16: the owner of a build holds a card of its value. Bots only ever get this.
 */
export function determinize(s: State, seat: number, rng: Rng): State {
  const v = clone(s);
  const opp = 1 - seat;
  const pool = rng.shuffle(unseenCards(s, seat));
  const hand: number[] = [];
  const ob = ownBuild(s, opp);
  if (ob) {
    const i = pool.findIndex((c) => RANK[c] === ob.value);
    if (i >= 0) hand.push(pool.splice(i, 1)[0]);
  }
  const need = s.hands[opp].length;
  while (hand.length < need) hand.push(pool.pop() as number);
  v.hands[opp] = hand;
  v.stock = pool.slice(0, s.stock.length);
  return v;
}

export function moveKey(m: Move): string {
  const sorted = (xs: number[]) => xs.slice().sort((a, b) => a - b).join('.');
  return `${m.type}|${m.card}|${m.value}|${sorted(m.take)}|${m.steals.join('.')}|${m.preValue}|${sorted(m.pre)}|${m.preSteals.join('.')}`;
}

export { POINTS };
