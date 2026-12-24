// Two-player South African Casino (40 cards), canonical ruleset R1-R19.
// legalMoves() enumerates whole composite turns; apply() mutates a state.

import { CLASS, HIDE, POINTS, RANK, SPADE } from '../../../packages/engine/src/cards.ts';
import type { Rng } from '../../../packages/engine/src/rng.ts';

export type Preset = 'khasino' | 'pagat';

export interface Rules {
  preset: Preset;
  /** pagat: any side with 5+ spades scores 1 (instead of "most spades" 2 / tie 1). */
  spadesFivePlus: boolean;
  /** pagat: the opponent's pile top can be captured on its own, without a base. */
  directSteal: boolean;
  /**
   * Chained steals (taking the top card exposes the next one, usable in another set the same turn):
   * - 'paired' (khasino default): allowed while each stolen card is combined with a table card or the
   *   hand card; a stolen card forming a set on its own uncovers nothing (it is the last steal).
   * - 'none': only the card on top at the start of the turn can be stolen (one per turn).
   * - 'all': any chain, lone steals included.
   */
  stealChain: StealChain;
  /**
   * A stolen card that forms a set on its own (its value = the base value) needs something else
   * to join the base in the same move: the played card or another set (build), or the capture of
   * the base (capture). In practice this only restricts table sets (pre-step) made of a lone stolen card.
   */
  stealAloneNeedsJoin: boolean;
  /** A stolen card may go into a build created this turn (default false: only into a build owned before the turn). */
  stealOnCreate: boolean;
  /**
   * khasino (Alex, 2026-12-21): a take-over may also carry the opponent's pile top, combined with the
   * played card (their 7 + your 2 + a stolen ace = 10), and may add sets of the new value from the table
   * and further stolen cards (paired as usual), like augmenting a build. Missing = false.
   */
  takeoverExtras?: boolean;
  /**
   * khasino (Alex, 2026-12-24): a take-over raises the opponent's build with the played card alone, never with a
   * stolen card. It may still carry stolen sets when it joins a build your side already owns, since they go into
   * that build. Loose sets of the new value still join any take-over. Missing = false.
   */
  takeoverStealNeedsJoin?: boolean;
  /**
   * Off in both presets (Alex, 2026-12-21 15:30Z: a steal in a capture needs a base, e.g. 10 cannot take
   * 3 + 6 + a stolen ace with no 10 on the table). When on: a capture may take stolen cards even with no base (no loose card or
   * build of the capture's value) on the table, as long as each stolen card is combined with loose cards
   * (8 takes a loose 6 + a stolen 2). Without it, steals in a capture need a base. Missing = false.
   */
  stealNoBase?: boolean;
  /**
   * Option (Alex 15:58Z, withdrawn 21:40Z: off in both presets): a new build may take stolen cards when it includes a loose card of
   * its value (a base): with a 5 on the table, 3 from hand + a stolen 2 make a 5-build with that 5.
   * Without a base a stolen card still cannot start a build. Missing = false.
   */
  stealOnCreateWithBase?: boolean;
  /**
   * khasino (Alex, 2026-12-21 16:23Z): captured cards keep their table order on the pile (a build stays
   * 5, 3, 6, 2), table sets follow high to low, and the capturing card ends on top. Missing = false: the
   * old order, highest deepest and lowest on top.
   */
  pileKeepsOrder?: boolean;
  /**
   * Three players (Alex, 2026-12-21 16:34Z): most cards and most spades do not score, so a deal is worth
   * 7 points. True keeps them with three players too. Two players and two teams always score them.
   */
  threeWayMajorities?: boolean;
  /**
   * khasino (Alex, 2026-12-22 16:37Z): laying a card alone, you may announce "I build 9" when you keep
   * another card of its value. The lone card becomes your single build (it can be taken over), so later
   * turns may add sets and stolen cards to it. Without the announcement a lone card is a plain discard.
   * Every player count. Missing = false.
   */
  declareBuild?: boolean;
  /**
   * khasino (Alex, 2026-12-24): you steal when the played card captures or joins your build, on what was in view
   * at the start of the turn; then steals go on as long as each stolen card can be matched.
   * - A stolen card equal to the build's value goes in alone and uncovers the next card of its pile.
   * - Pile tops in view at the start of the turn, from two opponents, may share a set (a stolen 5 + a stolen 4 = 9).
   * - A card uncovered during the turn goes alone or with table cards: never with another stolen card, and never
   *   with the played card, which must not count on a hidden card.
   * With it, stealChain 'paired' and 'all' are the same. Not used with 'none'. Missing = false.
   */
  stealFromView?: boolean;
  /**
   * Two players (Alex, 2026-12-24): whoever did not open the first deal opens the second. Whoever plays the last card
   * of the first deal therefore plays twice in a row. Missing = false: the same player opens both.
   */
  dealsAlternate?: boolean;
}

/** A stolen card that makes a set alone uncovers the next card of its pile. */
export const loneUncovers = (r: Rules): boolean => r.stealChain === 'all' || (r.stealChain === 'paired' && !!r.stealFromView);

export type StealChain = 'none' | 'paired' | 'all';

export const RULE_OPTIONS = ['spadesFivePlus', 'directSteal', 'stealChain', 'stealAloneNeedsJoin', 'stealOnCreate', 'takeoverExtras', 'takeoverStealNeedsJoin', 'stealNoBase', 'stealOnCreateWithBase', 'pileKeepsOrder', 'threeWayMajorities', 'declareBuild', 'stealFromView', 'dealsAlternate'] as const;

/** "khasino", "pagat", optionally followed by overrides: "khasino:stealChain=none,stealOnCreate=1". */
export function makeRules(text: string = 'khasino'): Rules {
  const [preset, extra] = text.split(':');
  let r: Rules;
  if (preset === 'khasino') r = { preset: 'khasino', spadesFivePlus: false, directSteal: false, stealChain: 'paired', stealAloneNeedsJoin: true, stealOnCreate: false, takeoverExtras: true, takeoverStealNeedsJoin: true, stealNoBase: false, stealOnCreateWithBase: false, pileKeepsOrder: true, declareBuild: true, stealFromView: true, dealsAlternate: true };
  else if (preset === 'pagat') r = { preset: 'pagat', spadesFivePlus: true, directSteal: true, stealChain: 'none', stealAloneNeedsJoin: true, stealOnCreate: false, takeoverExtras: false, takeoverStealNeedsJoin: false, stealNoBase: false, stealOnCreateWithBase: false, pileKeepsOrder: false, declareBuild: false, stealFromView: false, dealsAlternate: true };
  else throw new Error(`Règles inconnues : ${preset} (khasino ou pagat)`);
  if (extra) {
    for (const kv of extra.split(',')) {
      const [k, v] = kv.split('=');
      if (!(RULE_OPTIONS as readonly string[]).includes(k)) throw new Error(`Option de règle inconnue : ${k} (${RULE_OPTIONS.join(', ')})`);
      if (k === 'stealChain') {
        const mode = v === undefined || v === '1' || v === 'true' ? 'all' : v === '0' || v === 'false' ? 'none' : v;
        if (mode !== 'none' && mode !== 'paired' && mode !== 'all') throw new Error(`stealChain : none, paired ou all (pas ${v})`);
        r.stealChain = mode;
      } else (r as unknown as Record<string, boolean>)[k] = v === undefined || v === '1' || v === 'true';
    }
  }
  return r;
}

export interface Build {
  value: number;
  owner: number;
  cards: number[];
  /** Number of sets: 1 = single (can be taken over), 2+ = augmented (value locked). */
  sets: number;
}

export interface State {
  rules: Rules;
  hands: number[][];
  stock: number[];
  loose: number[];
  builds: Build[];
  /** Capture piles, top = last element. Public. */
  piles: number[][];
  deal: number;
  toMove: number;
  lastCapturer: number;
  done: boolean;
  ply: number;
  /**
   * Team of each seat, for 3 or 4 players: [0, 1, 2] (three singles) or [0, 1, 0, 1] (partners sit
   * opposite). Missing: every seat is its own team. hands and piles have one entry per seat.
   */
  teams?: number[];
}

export function teamOf(s: { teams?: number[] }, seat: number): number {
  return s.teams ? s.teams[seat] : seat;
}

/** Number of sides that score: seats, or teams with partners. */
export function sideCount(s: { teams?: number[]; hands: number[][] }): number {
  return s.teams ? Math.max(...s.teams) + 1 : s.hands.length;
}

/** Seats whose pile the seat may steal from: every seat of another team. */
export function opponentsOf(s: { teams?: number[]; hands: number[][] }, seat: number): number[] {
  const out: number[] = [];
  for (let p = 0; p < s.hands.length; p++) if (teamOf(s, p) !== teamOf(s, seat)) out.push(p);
  return out;
}

export type MoveType = 'capture' | 'build' | 'takeover' | 'discard';

/**
 * One whole turn. Card ids only, so a move found on a determinized view is valid on the real state.
 * - capture: value = rank of card; take = loose cards won (incl. those paired with steals);
 *   the build of that value (if any) is always taken.
 * - build: value = build value; take = loose cards put in; sets = number of sets added.
 * - takeover: value = new value (old value + rank).
 * - discard: value = rank.
 * pre/preValue/preSets: TABLE SETS moved into the mover's own build before the action;
 * preSteals: the stolen card used in one of those sets (only into a build owned before the turn).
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

// ---------------------------------------------------------------- caps

/** Loose cards beyond this count are ignored by the enumerator (never happens in practice). */
const MAX_LOOSE = 30;
const CAPTURE_CAP = 12;
const BUILD_CAP = 8;
const CAPTURE_BUDGET = 6000;
const BUILD_BUDGET = 3000;
const PRE_BUDGET = 3000;
const MAX_PRE_OPTIONS = 3;

let budget = 0;

// ---------------------------------------------------------------- state helpers

export function newGame(rules: Rules, rng: Rng, players: 2 | 3 | 4 = 2, partners = true): State {
  const deck: number[] = [];
  for (let i = 0; i < 40; i++) deck.push(i);
  rng.shuffle(deck);
  return dealFromDeck(rules, deck, players, partners);
}

/**
 * Deal (R3). Two players: 10 each, the other 20 dealt when both hands are empty. Three players: 13 each and
 * the last card face up on the table. Four players: 10 each, as partners (seats 0 and 2 against 1 and 3) or singly.
 */
export function dealFromDeck(rules: Rules, deck: number[], players: 2 | 3 | 4 = 2, partners = true): State {
  const s: State = {
    rules,
    hands: [],
    stock: [],
    loose: [],
    builds: [],
    piles: [],
    deal: 1,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
  };
  const size = players === 3 ? 13 : 10;
  for (let p = 0; p < players; p++) {
    s.hands.push(deck.slice(p * size, (p + 1) * size));
    s.piles.push([]);
  }
  const rest = deck.slice(players * size);
  if (players === 3) s.loose = rest;
  else s.stock = rest;
  if (players === 3) s.teams = [0, 1, 2];
  if (players === 4) s.teams = partners ? [0, 1, 0, 1] : [0, 1, 2, 3];
  return s;
}

export function clone(s: State): State {
  const builds: Build[] = [];
  for (const b of s.builds) builds.push({ value: b.value, owner: b.owner, cards: b.cards.slice(), sets: b.sets });
  return {
    rules: s.rules,
    hands: s.hands.map((h) => h.slice()),
    stock: s.stock.slice(),
    loose: s.loose.slice(),
    builds,
    piles: s.piles.map((p) => p.slice()),
    deal: s.deal,
    toMove: s.toMove,
    lastCapturer: s.lastCapturer,
    done: s.done,
    ply: s.ply,
    ...(s.teams ? { teams: s.teams } : {}),
  };
}

function removeOne(arr: number[], c: number): void {
  const i = arr.indexOf(c);
  if (i < 0) throw new Error(`carte ${c} absente`);
  arr[i] = arr[arr.length - 1];
  arr.pop();
}

/** Order for cards won in one capture: highest rank deepest, lowest on top; ties: least valuable on top. */
export function pileOrder(cards: number[]): number[] {
  return cards.sort((a, b) => RANK[b] - RANK[a] || HIDE[b] - HIDE[a] || a - b);
}

/**
 * Cards added to a build in table order (Alex, 2026-12-21): set by set, each set from its highest card to
 * its lowest. Building 8 with 5 and 3, then adding a stolen 6 with a 2, reads 5, 3, 6, 2.
 * Sets holding a card of `first` (the played card) come first, then sets of table cards, then sets with
 * a stolen card in the order they were stolen. Only the display order changes; piles sort on their own.
 */
export function orderBuildCards(cards: number[], value: number, first: readonly number[] = [], stolen: readonly number[] = []): number[] {
  const desc = (xs: number[]) => xs.slice().sort((a, b) => RANK[b] - RANK[a] || a - b);
  const all = desc(cards);
  const find = (limitStolen: boolean): number[][] | null => {
    const used = new Array(all.length).fill(false);
    const sets: number[][] = [];
    const solve = (): boolean => {
      const i = used.indexOf(false);
      if (i < 0) return true;
      used[i] = true;
      const grow = (j: number, sum: number, set: number[], st: number): boolean => {
        if (sum === value) {
          sets.push(set);
          if (solve()) return true;
          sets.pop();
          return false;
        }
        for (let k = j; k < all.length; k++) {
          if (used[k] || sum + RANK[all[k]] > value) continue;
          const s2 = st + (stolen.includes(all[k]) ? 1 : 0);
          if (limitStolen && s2 > 1) continue;
          used[k] = true;
          if (grow(k + 1, sum + RANK[all[k]], [...set, all[k]], s2)) return true;
          used[k] = false;
        }
        return false;
      };
      if (grow(i + 1, RANK[all[i]], [all[i]], stolen.includes(all[i]) ? 1 : 0)) return true;
      used[i] = false;
      return false;
    };
    return solve() ? sets : null;
  };
  const sets = value > 0 ? (find(true) ?? find(false)) : null;
  if (!sets) return all;
  const rankOf = (set: number[]) => {
    if (set.some((c) => first.includes(c))) return -1;
    const k = stolen.findIndex((c) => set.includes(c));
    return k < 0 ? 0 : 1 + k;
  };
  return sets
    .map((set, i) => ({ set, i, r: rankOf(set) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .flatMap((x) => desc(x.set));
}

function pushPile(pile: number[], won: number[]): void {
  pileOrder(won);
  for (const c of won) pile.push(c);
}

function holdsAfter(hand: number[], played: number, value: number): boolean {
  let skipped = false;
  for (const c of hand) {
    if (c === played && !skipped) {
      skipped = true;
      continue;
    }
    if (RANK[c] === value) return true;
  }
  return false;
}

export function ownBuild(s: { builds: Build[] }, seat: number): Build | undefined {
  for (const b of s.builds) if (b.owner === seat) return b;
  return undefined;
}

// ---------------------------------------------------------------- loose-card tables (bitmasks)

interface Tab {
  cards: number[];
  ranks: number[];
  cls: number[];
  n: number;
  all: number;
}

function makeTab(loose: number[]): Tab {
  const cards = loose.slice().sort((a, b) => CLASS[a] - CLASS[b] || a - b);
  const n = Math.min(cards.length, MAX_LOOSE);
  const ranks: number[] = [];
  const cls: number[] = [];
  for (let j = 0; j < n; j++) {
    ranks.push(RANK[cards[j]]);
    cls.push(CLASS[cards[j]]);
  }
  return { cards, ranks, cls, n, all: n === 0 ? 0 : n >= 31 ? 0x7fffffff : (1 << n) - 1 };
}

function maskCards(t: Tab, m: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < t.n; j++) if (m & (1 << j)) out.push(t.cards[j]);
  return out;
}

function maskSum(t: Tab, m: number): number {
  let s = 0;
  for (let j = 0; j < t.n; j++) if (m & (1 << j)) s += t.ranks[j];
  return s;
}

export function popcount(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24);
}

/** Bitset (bit k = sum k reachable, k <= 10) of subset sums of the masked loose cards. */
function reachable(t: Tab, avail: number): number {
  let dp = 1;
  for (let j = 0; j < t.n; j++) if (avail & (1 << j)) dp |= (dp << t.ranks[j]) & 0x7ff;
  return dp;
}

function subRec(t: Tab, i: number, rem: number, mask: number, avail: number, out: number[], max: number): void {
  if (rem === 0) {
    out.push(mask);
    return;
  }
  for (let j = i; j < t.n; j++) {
    if (out.length >= max || budget <= 0) return;
    const bit = 1 << j;
    if (!(avail & bit)) continue;
    const rk = t.ranks[j];
    if (rk > rem) continue;
    // Skip choices equivalent to the previous (available, same-class) card at this level.
    if (j > i && t.cls[j] === t.cls[j - 1] && avail & (1 << (j - 1))) continue;
    budget--;
    subRec(t, j + 1, rem - rk, mask | bit, avail, out, max);
  }
}

/** Subsets (bitmasks) of the available loose cards summing exactly to target. */
function subsetsSum(t: Tab, target: number, avail: number, max: number): number[] {
  const out: number[] = [];
  if (target <= 0) return out;
  if (!((reachable(t, avail) >> target) & 1)) return out;
  subRec(t, 0, target, 0, avail, out, max);
  return out;
}

/** Extend a union until no remaining subset sums to x (guarantees full capture). */
function completeUnion(t: Tab, x: number, U: number, avail: number): number {
  for (;;) {
    const rest = avail & ~U;
    if (!((reachable(t, rest) >> x) & 1)) return U;
    const saved = budget;
    budget = 1e9;
    const s = subsetsSum(t, x, rest, 1);
    budget = saved;
    if (!s.length) return U;
    U |= s[0];
  }
}

/** Distinct unions of maximal families of disjoint subsets (from `sets`). First one is greedy. */
function maximalUnions(t: Tab, x: number, sets: number[], limit: number, avail: number = t.all): number[] {
  const res: number[] = [];
  const inRes = new Set<number>();
  let g = 0;
  for (const s of sets) if ((s & g) === 0) g |= s;
  g = completeUnion(t, x, g, avail);
  res.push(g);
  inRes.add(g);
  if (limit <= 1) return res;
  const seen = new Set<number>();
  const dfs = (U: number): void => {
    if (seen.has(U) || res.length >= limit || budget <= 0) return;
    seen.add(U);
    budget--;
    let ext = false;
    for (const s of sets) {
      if ((s & U) === 0) {
        ext = true;
        dfs(U | s);
        if (res.length >= limit) return;
      }
    }
    if (!ext) {
      const full = completeUnion(t, x, U, avail);
      if (!inRes.has(full)) {
        inRes.add(full);
        res.push(full);
      }
    }
  };
  dfs(0);
  return res;
}

interface Chain {
  steals: number[];
  mask: number;
  /** Some stolen card forms a set on its own. */
  alone: boolean;
  /** Cards taken from each pile, in the order of the piles given. */
  ks: number[];
  /** Piles closed by a lone stolen card (it uncovers nothing). */
  shut: boolean[];
}

/**
 * Steal options of value x from the opponents' piles (Alex, 2026-12-22: several piles in one turn),
 * pile i starting k0s[i] cards below its top: each step takes a pile's current top alone (if its rank is x
 * and aloneOk) or with loose cards summing to x. Piles are walked in order, which reaches every mix.
 * rules.stealChain decides whether a steal uncovers the next card of that pile (see Rules).
 * Returns only non-empty chains that cannot be extended.
 */
function stealChains(t: Tab, x: number, avail: number, piles: number[][], k0s: number[], limit: number, rules: Rules, aloneOk: boolean): Chain[] {
  const out: Chain[] = [];
  const loneStops = !loneUncovers(rules);
  const maxKs = piles.map((pile, i) => (rules.stealChain !== 'none' ? pile.length : Math.min(pile.length, k0s[i] === 0 ? 1 : 0)));
  const ks = piles.map(() => 0);
  const shut = piles.map(() => false);
  const rec = (p: number, k: number, av: number, steals: number[], mask: number, alone: boolean): void => {
    if (out.length >= limit) return;
    if (p >= piles.length) {
      if (steals.length > 0) out.push({ steals, mask, alone, ks: ks.slice(), shut: shut.slice() });
      return;
    }
    const pile = piles[p];
    let ext = false;
    if (k < maxKs[p] && budget > 0) {
      budget--;
      const top = pile[pile.length - 1 - k];
      const need = x - RANK[top];
      if (need === 0) {
        if (aloneOk) {
          ext = true;
          // Unless loneUncovers, a lone stolen card uncovers nothing: this pile is done.
          ks[p]++;
          if (loneStops) shut[p] = true;
          rec(loneStops ? p + 1 : p, loneStops ? (k0s[p + 1] ?? 0) : k + 1, av, [...steals, top], mask, true);
          ks[p]--;
          shut[p] = false;
        }
      } else if (need > 0) {
        for (const sub of subsetsSum(t, need, av, 3)) {
          ext = true;
          ks[p]++;
          rec(p, k + 1, av & ~sub, [...steals, top], mask | sub, alone);
          ks[p]--;
          if (out.length >= limit) return;
        }
      }
    }
    if (!ext) rec(p + 1, k0s[p + 1] ?? 0, av, steals, mask, alone);
  };
  // Two tops in view at the start of the turn may share a set, with or without table cards.
  if (inView(rules, piles, k0s)) {
    const [a, b] = [piles[0][piles[0].length - 1], piles[1][piles[1].length - 1]];
    const need = x - RANK[a] - RANK[b];
    if (need >= 0) {
      const from = k0s;
      k0s = [1, 1];
      for (const sub of need === 0 ? [0] : subsetsSum(t, need, avail, 2)) {
        ks.fill(1);
        rec(0, 1, avail & ~sub, [a, b], sub, false);
      }
      ks.fill(0);
      k0s = from;
    }
  }
  rec(0, k0s[0] ?? 0, avail, [], 0, false);
  return out;
}

/** Two opponents' piles still untouched this turn, whose tops may share a set (stealFromView). */
const inView = (rules: Rules, piles: number[][], k0s: number[]): boolean =>
  !!rules.stealFromView && rules.stealChain !== 'none' && piles.length === 2 && piles.every((p, i) => p.length > 0 && !k0s[i] && !UNCOVERED.has(p));

/** Piles as they stand after steals of the pre-step: their top was not in view at the start of the turn. */
const UNCOVERED = new WeakSet<number[]>();

/** k0s with one card already taken from pile i. */
const after = (piles: number[][], i: number): number[] => piles.map((_, j) => (j === i ? 1 : 0));
const zeros = (piles: number[][]): number[] => piles.map(() => 0);
const tops = (piles: number[][]): { i: number; top: number }[] => {
  const out: { i: number; top: number }[] = [];
  piles.forEach((p, i) => {
    if (p.length) out.push({ i, top: p[p.length - 1] });
  });
  return out;
};

// ---------------------------------------------------------------- move generation

interface View {
  rules: Rules;
  me: number;
  deal: number;
  hand: number[];
  tab: Tab;
  builds: Build[];
  /** Opponents' piles the mover may still steal from this turn (several in one turn). */
  piles: number[][];
  /** Seats on the mover's team (the mover included). */
  mates: number[];
  pre: number[];
  preValue: number;
  preSets: number;
  preSteals: number[];
}

function mk(type: MoveType, card: number, value: number, take: number[], steals: number[], sets: number, v: View): Move {
  return { type, card, value, take, steals, sets, pre: v.pre, preValue: v.preValue, preSets: v.preSets, preSteals: v.preSteals };
}

function canCaptureQuick(v: View, card: number): boolean {
  const x = RANK[card];
  for (const b of v.builds) if (b.value === x) return true;
  const reach = reachable(v.tab, v.tab.all);
  if ((reach >> x) & 1) return true;
  for (const { top } of tops(v.piles)) {
    const need = x - RANK[top];
    if (v.rules.directSteal && (need === 0 || (need > 0 && (reach >> need) & 1))) return true;
    if (v.rules.stealNoBase && need > 0 && (reach >> need) & 1) return true;
  }
  return false;
}

function genCaptures(v: View, card: number, out: Move[]): void {
  const x = RANK[card];
  if (v.preValue && x === v.preValue) return; // capturing the build just extended: same as no pre-step
  const t = v.tab;
  let build: Build | undefined;
  for (const b of v.builds) if (b.value === x) build = b;
  const sets = subsetsSum(t, x, t.all, 64);
  const unions = sets.length ? maximalUnions(t, x, sets, CAPTURE_CAP) : [0];
  let base = build !== undefined;
  if (!base) for (let j = 0; j < t.n; j++) if (t.ranks[j] === x) base = true;
  const canSteal = (base || v.rules.directSteal || !!v.rules.stealNoBase) && v.piles.some((p) => p.length > 0);
  // A stolen card on its own joins the base captured this turn (or is taken directly in pagat);
  // with no base, each stolen card must be combined with loose cards.
  const aloneOk = base || v.rules.directSteal;
  let count = 0;
  for (const U of unions) {
    const variants: Chain[] = [NO_CHAIN];
    if (canSteal) for (const ch of stealChains(t, x, t.all & ~U, v.piles, zeros(v.piles), 3 + v.piles.length - 1, v.rules, aloneOk)) variants.push(ch);
    for (const ch of variants) {
      if (U === 0 && !build && ch.steals.length === 0) continue;
      out.push(mk('capture', card, x, maskCards(t, U | ch.mask), ch.steals, 0, v));
      if (++count >= CAPTURE_CAP) return;
    }
  }
}

const NO_CHAIN: Chain = { steals: [], mask: 0, alone: false, ks: [], shut: [] };

function addBuildVariants(
  v: View, card: number, val: number, S1: number, steals0: number[], k0s: number[],
  creating: boolean, out: Move[], count: number,
): number {
  const t = v.tab;
  const rest = t.all & ~S1;
  const extras = [0];
  const extraSets = subsetsSum(t, val, rest, 32);
  if (extraSets.length) for (const u of maximalUnions(t, val, extraSets, 2, rest)) if (u) extras.push(u);
  for (const E of extras) {
    // A new build takes stolen cards only with stealOnCreate, or with a base (a loose card of its value) in it.
    let based = false;
    if (creating && v.rules.stealOnCreateWithBase) for (let j = 0; j < t.n; j++) if ((S1 | E) & (1 << j) && t.ranks[j] === val) based = true;
    const stealsOk = !creating || v.rules.stealOnCreate || based;
    if (steals0.length && !stealsOk) continue;
    const chains: Chain[] = [NO_CHAIN];
    if (stealsOk && v.piles.some((p, i) => p.length > k0s[i])) for (const ch of stealChains(t, val, rest & ~E, v.piles, k0s, 2 + v.piles.length - 1, v.rules, true)) chains.push(ch);
    for (const ch of chains) {
      const takeMask = S1 | E | ch.mask;
      // A new build must use at least one loose card, unless the lone played card is announced (declareBuild).
      if (creating && takeMask === 0 && !(v.rules.declareBuild && val === RANK[card] && steals0.length === 0 && ch.steals.length === 0)) continue;
      const steals = steals0.length ? steals0.concat(ch.steals) : ch.steals;
      let sum = RANK[card] + maskSum(t, takeMask);
      for (const c of steals) sum += RANK[c];
      out.push(mk('build', card, val, maskCards(t, takeMask), steals, sum / val, v));
      if (++count >= BUILD_CAP) return count;
    }
  }
  return count;
}

function genBuilds(v: View, card: number, out: Move[]): void {
  const r = RANK[card];
  const t = v.tab;
  const own = ownBuild(v, v.me);
  // Four players (Alex, 17:14Z): you may add sets to your partner's build too; its value never changes.
  // R16 still holds for your own build: keep a card of its value.
  if (!own || holdsAfter(v.hand, card, own.value)) {
    for (const b of v.builds) if (b.owner !== v.me && v.mates.includes(b.owner)) augment(v, card, b.value, out);
  }
  if (!own) {
    for (let val = Math.max(r, 2); val <= 10; val++) {
      let clash = false;
      for (const b of v.builds) if (b.value === val) clash = true;
      if (clash || !holdsAfter(v.hand, card, val)) continue;
      budget = BUILD_BUDGET;
      const firsts = val === r ? [0] : subsetsSum(t, val - r, t.all, 6);
      let count = 0;
      for (const S1 of firsts) {
        count = addBuildVariants(v, card, val, S1, [], zeros(v.piles), true, out, count);
        if (count >= BUILD_CAP) break;
      }
      // With a base on the table, the played card's set may hold the stolen top card.
      if (v.rules.stealOnCreateWithBase && count < BUILD_CAP) {
        for (const { i, top } of tops(v.piles)) {
          const need = val - r - RANK[top];
          if (need < 0) continue;
          const f2 = need === 0 ? [0] : subsetsSum(t, need, t.all, 4);
          for (const S1 of f2) {
            count = addBuildVariants(v, card, val, S1, [top], after(v.piles, i), true, out, count);
            if (count >= BUILD_CAP) break;
          }
        }
      }
    }
    return;
  }
  augment(v, card, own.value, out);
}

/** Sets added to a build of the mover's team, value val (R11): the played card's set, table sets, steals. */
function augment(v: View, card: number, val: number, out: Move[]): void {
  const r = RANK[card];
  const t = v.tab;
  if (r > val || !holdsAfter(v.hand, card, val)) return;
  budget = BUILD_BUDGET;
  let count = 0;
  const firsts = val === r ? [0] : subsetsSum(t, val - r, t.all, 6);
  for (const S1 of firsts) {
    count = addBuildVariants(v, card, val, S1, [], zeros(v.piles), false, out, count);
    if (count >= BUILD_CAP) return;
  }
  // The played card's set may also contain the stolen top card, in view at the start of the turn with stealFromView.
  for (const { i, top } of tops(v.piles)) {
    if (v.rules.stealFromView && UNCOVERED.has(v.piles[i])) continue;
    const need = val - r - RANK[top];
    if (need < 0) continue;
    const f2 = need === 0 ? [0] : subsetsSum(t, need, t.all, 4);
    for (const S1 of f2) {
      count = addBuildVariants(v, card, val, S1, [top], after(v.piles, i), false, out, count);
      if (count >= BUILD_CAP) return;
    }
  }
  // Or both tops.
  if (inView(v.rules, v.piles, zeros(v.piles))) {
    const both = v.piles.map((p) => p[p.length - 1]);
    const need = val - r - RANK[both[0]] - RANK[both[1]];
    for (const S1 of need < 0 ? [] : need === 0 ? [0] : subsetsSum(t, need, t.all, 4)) {
      count = addBuildVariants(v, card, val, S1, both, [1, 1], false, out, count);
      if (count >= BUILD_CAP) return;
    }
  }
}

function genTakeovers(v: View, card: number, out: Move[]): void {
  const r = RANK[card];
  const own = ownBuild(v, v.me);
  const t = v.tab;
  // Extras (stolen card in the raise, table sets, more steals) only without table sets moved first.
  const extrasOk = !!v.rules.takeoverExtras && v.pre.length === 0 && v.preSteals.length === 0;
  for (const b of v.builds) {
    if (v.mates.includes(b.owner) || b.sets !== 1) continue;
    const raises: { raise: number[]; k0s: number[] }[] = [{ raise: [], k0s: zeros(v.piles) }];
    if (extrasOk && !v.rules.takeoverStealNeedsJoin) for (const { i, top } of tops(v.piles)) raises.push({ raise: [top], k0s: after(v.piles, i) });
    for (const { raise, k0s } of raises) {
      const nv = b.value + r + (raise.length ? RANK[raise[0]] : 0);
      if (nv > 10) continue;
      // The new value may only meet a build of the mover's team (own or partner's), which it joins.
      let join: Build | undefined;
      for (const x of v.builds) if (x !== b && x.value === nv) join = x;
      if (join ? !v.mates.includes(join.owner) : own) continue;
      // After table sets, the take-over must reach the build they went into.
      if (v.preValue > 0 && join?.owner !== v.me) continue;
      // Joined to a partner's build, you still keep a card of your own build's value (R16).
      if (own && join !== own && !holdsAfter(v.hand, card, own.value)) continue;
      if (!holdsAfter(v.hand, card, nv)) continue;
      if (!extrasOk) {
        out.push(mk('takeover', card, nv, [], [], 0, v));
        continue;
      }
      budget = BUILD_BUDGET;
      const extras = [0];
      const extraSets = subsetsSum(t, nv, t.all, 32);
      if (extraSets.length) for (const u of maximalUnions(t, nv, extraSets, 2, t.all)) if (u) extras.push(u);
      const stealsOk = join !== undefined || !v.rules.takeoverStealNeedsJoin;
      let count = 0;
      for (const E of extras) {
        const chains: Chain[] = [NO_CHAIN];
        if (stealsOk && v.piles.some((p, i) => p.length > k0s[i])) for (const ch of stealChains(t, nv, t.all & ~E, v.piles, k0s, 2 + v.piles.length - 1, v.rules, true)) chains.push(ch);
        for (const ch of chains) {
          const takeMask = E | ch.mask;
          let sum = maskSum(t, takeMask);
          for (const c of ch.steals) sum += RANK[c];
          out.push(mk('takeover', card, nv, maskCards(t, takeMask), raise.concat(ch.steals), sum / nv, v));
          if (++count >= BUILD_CAP) break;
        }
        if (count >= BUILD_CAP) break;
      }
    }
  }
}

interface PreOption {
  mask: number;
  value: number;
  sets: number;
  steals: number[];
  /** Cards taken from each pile, and piles closed by a lone stolen card. */
  ks: number[];
  shut: boolean[];
}

function preOptions(s: State, t: Tab, piles: number[][]): PreOption[] {
  const me = s.toMove;
  const hand = s.hands[me];
  const own = ownBuild(s, me);
  const opts: PreOption[] = [];
  budget = PRE_BUDGET;
  if (own) {
    const v = own.value;
    const sets = subsetsSum(t, v, t.all, 32);
    const unions = [0];
    if (sets.length) {
      for (const u of maximalUnions(t, v, sets, 2)) {
        if (u) {
          unions.push(u);
          opts.push({ mask: u, value: v, sets: maskSum(t, u) / v, steals: [], ks: [], shut: [] });
        }
      }
    }
    // A table set may carry the stolen top card (only into a build owned before the turn).
    if (piles.some((p) => p.length)) {
      for (const u of unions) {
        const aloneOk = u !== 0 || !s.rules.stealAloneNeedsJoin;
        for (const ch of stealChains(t, v, t.all & ~u, piles, zeros(piles), 2 + piles.length - 1, s.rules, aloneOk)) {
          if (!(u | ch.mask) && s.rules.stealAloneNeedsJoin) continue; // two pile tops alone: the played card must join them
          let sum = maskSum(t, u | ch.mask);
          for (const c of ch.steals) sum += RANK[c];
          opts.push({ mask: u | ch.mask, value: v, sets: sum / v, steals: ch.steals, ks: ch.ks, shut: ch.shut });
        }
      }
    }
    return opts;
  }
  for (let val = 2; val <= 10; val++) {
    let clash = false;
    for (const b of s.builds) if (b.value === val) clash = true;
    if (clash) continue;
    let holds = false;
    for (const c of hand) if (RANK[c] === val) holds = true;
    if (!holds) continue;
    const sets = subsetsSum(t, val, t.all, 32);
    if (!sets.length) continue;
    const u = maximalUnions(t, val, sets, 1)[0];
    if (popcount(u) < 2) continue;
    opts.push({ mask: u, value: val, sets: maskSum(t, u) / val, steals: [], ks: [], shut: [] });
  }
  opts.sort((a, b) => popcount(b.mask) - popcount(a.mask));
  return opts.slice(0, MAX_PRE_OPTIONS);
}

function makeView(s: State, t: Tab, p: PreOption | undefined, piles: number[][]): View {
  const me = s.toMove;
  const mates: number[] = [];
  for (let q = 0; q < s.hands.length; q++) if (teamOf(s, q) === teamOf(s, me)) mates.push(q);
  const v: View = {
    rules: s.rules,
    me,
    deal: s.deal,
    hand: s.hands[me],
    tab: t,
    builds: s.builds,
    piles,
    mates,
    pre: [],
    preValue: 0,
    preSets: 0,
    preSteals: [],
  };
  if (!p) return v;
  const pre = maskCards(t, p.mask);
  v.pre = pre;
  v.preValue = p.value;
  v.preSets = p.sets;
  v.preSteals = p.steals;
  if (p.steals.length) {
    // What the pre-step steals uncovered may still be stolen this turn, per stealChain, pile by pile.
    v.piles = piles.map((pile, i) => {
      const k = p.ks[i] ?? 0;
      if (!k) return pile;
      const open = loneUncovers(s.rules) || (s.rules.stealChain === 'paired' && !p.shut[i]);
      const left = open ? pile.slice(0, pile.length - k) : [];
      UNCOVERED.add(left);
      return left;
    });
  }
  const joined = p.steals.length ? pre.concat(p.steals) : pre;
  v.tab = makeTab(maskCards(t, t.all & ~p.mask).concat(t.cards.slice(t.n)));
  const builds: Build[] = [];
  let found = false;
  for (const b of s.builds) {
    if (b.owner === me) {
      builds.push({ value: b.value, owner: me, cards: b.cards.concat(joined), sets: b.sets + p.sets });
      found = true;
    } else builds.push(b);
  }
  if (!found) builds.push({ value: p.value, owner: me, cards: joined, sets: p.sets });
  v.builds = builds;
  return v;
}

/**
 * Value of the opponent's build a take-over raises. A take-over's `sets` counts the extra sets it adds
 * (from take and steals); whatever take + steals hold beyond them is the stolen card raised with the played card.
 */
export function takeoverFrom(m: Move): number {
  let extra = 0;
  for (const c of m.take) extra += RANK[c];
  for (const c of m.steals) extra += RANK[c];
  return m.value - RANK[m.card] - (extra - m.sets * m.value);
}

export function moveKey(m: Move): string {
  const cls = (arr: number[]): string => arr.map((c) => CLASS[c]).sort((a, b) => a - b).join('.');
  return `${m.type[0]}${CLASS[m.card]}:${m.value}:${cls(m.take)}:${[...m.steals].sort((a, b) => a - b).join('.')}:${cls(m.pre)}:${m.preValue}:${[...m.preSteals].sort((a, b) => a - b).join('.')}`;
}

/** All legal whole turns for the side to move. Never empty while the game is running. */
export function legalMoves(s: State): Move[] {
  if (s.done) return [];
  // Steals may come from every opponent's pile in the same turn (Alex, 2026-12-22).
  return legalMovesVs(s, opponentsOf(s, s.toMove).map((q) => s.piles[q]));
}

/** Pre-step identity of a move, for matching a discard with captures of the same card after the same table sets. */
const preKey = (m: Move) => `${m.card}|${m.preValue}|${m.pre.slice().sort((a, b) => a - b)}|${m.preSteals}`;

export function dropDiscardsThatCouldCapture(moves: Move[]): Move[] {
  const capturing = new Set<string>();
  for (const m of moves) if (m.type === 'capture') capturing.add(preKey(m));
  return moves.filter((m) => m.type !== 'discard' || !capturing.has(preKey(m)));
}

function dedupeMoves(moves: Move[]): Move[] {
  const seen = new Set<string>();
  const out: Move[] = [];
  for (const m of moves) {
    const k = moveKey(m);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(m);
  }
  return out;
}

/** Legal turns when steals come from these piles. */
function legalMovesVs(s: State, piles: number[][]): Move[] {
  const me = s.toMove;
  const hand = s.hands[me];
  const t0 = makeTab(s.loose);
  const raw: Move[] = [];
  const base = makeView(s, t0, undefined, piles);
  for (const c of hand) genBuilds(base, c, raw);
  const views: View[] = [base];
  for (const p of preOptions(s, t0, piles)) views.push(makeView(s, t0, p, piles));
  for (const v of views) {
    const own = ownBuild(v, me);
    // R16: no discard while owning a build, in the first of the two deals of the two-player game.
    const discardForbidden = s.deal === 1 && s.hands.length === 2 && own !== undefined;
    for (const c of hand) {
      if (v.preValue && !holdsAfter(hand, c, v.preValue)) continue; // R16 for the pre-step build
      const before = raw.length;
      budget = CAPTURE_BUDGET;
      genCaptures(v, c, raw);
      let capturable = raw.length > before;
      if (!capturable && canCaptureQuick(v, c)) {
        capturable = true;
        if (!(v.preValue && RANK[c] === v.preValue)) {
          budget = 1e9;
          genCaptures(v, c, raw);
        }
      }
      genTakeovers(v, c, raw);
      // stealFromView: you steal only when the played card captures or joins a build.
      const stole = !!v.rules.stealFromView && v.preSteals.length > 0;
      if (!capturable && !discardForbidden && !stole && (!own || holdsAfter(hand, c, own.value))) {
        raw.push(mk('discard', c, RANK[c], [], [], 0, v));
      }
    }
  }
  return dedupeMoves(raw);
}

// ---------------------------------------------------------------- apply / score

/** Cards won by a capture move (before pile ordering), excluding steals. */
export function capturedCards(s: State, m: Move): number[] {
  const won = [m.card, ...m.take];
  for (const b of s.builds) if (b.value === m.value) won.push(...b.cards);
  return won;
}

/** Takes the stolen card off the top of the opponent pile it sits on. */
function takeTop(s: State, me: number, c: number): void {
  for (let p = 0; p < s.piles.length; p++) {
    if (teamOf(s, p) === teamOf(s, me)) continue;
    const pile = s.piles[p];
    if (pile.length && pile[pile.length - 1] === c) {
      pile.pop();
      return;
    }
  }
  throw new Error('vol invalide');
}

export function apply(s: State, m: Move): void {
  const me = s.toMove;
  removeOne(s.hands[me], m.card);
  if (m.pre.length || m.preSteals.length) {
    for (const c of m.pre) removeOne(s.loose, c);
    for (const c of m.preSteals) takeTop(s, me, c);
    const joined = orderBuildCards([...m.pre, ...m.preSteals], m.preValue, [], m.preSteals);
    const own = ownBuild(s, me);
    if (own) {
      for (const c of joined) own.cards.push(c);
      own.sets += m.preSets;
    } else s.builds.push({ value: m.preValue, owner: me, cards: joined, sets: m.preSets });
  }
  switch (m.type) {
    case 'capture': {
      const won = [m.card];
      for (const c of m.take) {
        removeOne(s.loose, c);
        won.push(c);
      }
      for (let i = 0; i < s.builds.length; i++) {
        if (s.builds[i].value === m.value) {
          for (const c of s.builds[i].cards) won.push(c);
          s.builds.splice(i, 1);
          break;
        }
      }
      for (const c of m.steals) {
        takeTop(s, me, c);
        won.push(c);
      }
      if (s.rules.pileKeepsOrder) {
        // The build as it stood, then the table sets high to low, then the capturing card on top.
        const build = won.filter((c) => c !== m.card && !m.take.includes(c) && !m.steals.includes(c));
        const sets = orderBuildCards([...m.take, ...m.steals], m.value, [], m.steals);
        for (const c of [...build, ...sets, m.card]) s.piles[me].push(c);
      } else pushPile(s.piles[me], won);
      s.lastCapturer = me;
      break;
    }
    case 'build': {
      for (const c of m.take) removeOne(s.loose, c);
      for (const c of m.steals) takeTop(s, me, c);
      const added = orderBuildCards([m.card, ...m.take, ...m.steals], m.value, [m.card], m.steals);
      // Your own build, or your partner's, of that value grows; otherwise the build is new and yours.
      const team = s.builds.find((b) => b.value === m.value && teamOf(s, b.owner) === teamOf(s, me));
      if (team) {
        for (const c of added) team.cards.push(c);
        team.sets += m.sets;
      } else s.builds.push({ value: m.value, owner: me, cards: added, sets: m.sets });
      break;
    }
    case 'takeover': {
      const old = takeoverFrom(m);
      let target: Build | undefined;
      for (const b of s.builds) if (b.value === old && teamOf(s, b.owner) !== teamOf(s, me)) target = b;
      if (!target) throw new Error('reprise invalide');
      // A build of the new value on the mover's team (own or partner's) joins the raised build.
      const join = s.builds.find((b) => b !== target && b.value === m.value && teamOf(s, b.owner) === teamOf(s, me));
      for (const c of m.take) removeOne(s.loose, c);
      for (const c of m.steals) takeTop(s, me, c);
      // The raise (played card, and the stolen card raised with it) goes on top, then any extra sets.
      const raiseSteals = old + RANK[m.card] < m.value ? m.steals.slice(0, 1) : [];
      const extraSteals = m.steals.slice(raiseSteals.length);
      target.cards.push(...orderBuildCards([m.card, ...raiseSteals], 0), ...orderBuildCards([...m.take, ...extraSteals], m.value, [], extraSteals));
      target.value = m.value;
      target.owner = me;
      target.sets += m.sets;
      if (join) {
        for (const c of join.cards) target.cards.push(c);
        target.sets += join.sets;
        target.owner = join.owner; // joined to a partner's build, it stays the partner's
        s.builds.splice(s.builds.indexOf(join), 1);
      }
      break;
    }
    case 'discard':
      s.loose.push(m.card);
      break;
  }
  s.ply++;
  s.toMove = (me + 1) % s.hands.length;
  if (s.hands.every((h) => h.length === 0)) {
    if (s.stock.length > 0) {
      for (let p = 0; p < s.hands.length; p++) s.hands[p] = s.stock.slice(p * 10, (p + 1) * 10);
      s.stock = s.stock.slice(s.hands.length * 10);
      s.deal++;
      // Whoever played the last card is the one who did not open this deal.
      if (s.rules.dealsAlternate) s.toMove = me;
    } else {
      if (s.loose.length && s.lastCapturer >= 0) {
        if (s.rules.pileKeepsOrder) for (const c of s.loose) s.piles[s.lastCapturer].push(c);
        else pushPile(s.piles[s.lastCapturer], s.loose);
        s.loose = [];
      }
      s.done = true;
    }
  }
}

export interface ScoreDetail {
  points: number[];
  cards: number[];
  spades: number[];
  aces: number[];
  tenDiamonds: number;
  twoSpades: number;
}

/** Score per side (a seat, or a team of partners): R19. Indexed by side, see teamOf. */
export function scoreDetail(s: State): ScoreDetail {
  const n = sideCount(s);
  const zeros = () => new Array<number>(n).fill(0);
  const d: ScoreDetail = { points: zeros(), cards: zeros(), spades: zeros(), aces: zeros(), tenDiamonds: -1, twoSpades: -1 };
  for (let seat = 0; seat < s.piles.length; seat++) {
    const p = teamOf(s, seat);
    for (const c of s.piles[seat]) {
      d.cards[p]++;
      d.spades[p] += SPADE[c];
      d.points[p] += POINTS[c];
      if (RANK[c] === 1) d.aces[p]++;
      if (c === 29) d.tenDiamonds = p;
      if (c === 1) d.twoSpades = p;
    }
  }
  // Majorities score 2; sides tied for the most share them, 1 each.
  const majority = (count: number[]) => {
    const best = Math.max(...count);
    const leaders = count.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
    if (leaders.length === 1) d.points[leaders[0]] += 2;
    else if (leaders.length === 2) for (const i of leaders) d.points[i]++;
  };
  const majorities = n !== 3 || !!s.rules.threeWayMajorities;
  if (majorities) majority(d.cards);
  if (s.rules.spadesFivePlus) {
    for (let p = 0; p < n; p++) if (d.spades[p] >= 5) d.points[p]++;
  } else if (majorities) majority(d.spades);
  return d;
}

/** Points of each seat's side, indexed by seat. */
export function score(s: State): number[] {
  const pts = scoreDetail(s).points;
  return s.hands.map((_, seat) => pts[teamOf(s, seat)]);
}

// ---------------------------------------------------------------- hidden information

/** Cards the seat cannot see (the other hands + stock), as a sorted list. */
export function unseenCards(s: State, seat: number): number[] {
  const out: number[] = [...s.stock];
  for (let p = 0; p < s.hands.length; p++) if (p !== seat) out.push(...s.hands[p]);
  return out.sort((a, b) => a - b);
}

/**
 * A copy of the state where everything the seat cannot see is re-dealt at random:
 * the opponent's hand and the stock. Keeps R16: an opponent build owner holds a card of its value.
 */
export function determinize(s: State, seat: number, rng: Rng): State {
  const unseen = unseenCards(s, seat);
  rng.shuffle(unseen);
  const d = clone(s);
  const others: number[] = [];
  for (let p = 0; p < s.hands.length; p++) if (p !== seat) others.push(p);
  // First a card of each owned build's value for its owner (R16), then fill the hands.
  for (const p of others) {
    d.hands[p] = [];
    for (const b of s.builds) {
      if (b.owner !== p) continue;
      const i = unseen.findIndex((c) => RANK[c] === b.value);
      if (i >= 0) {
        d.hands[p].push(unseen[i]);
        unseen.splice(i, 1);
      }
    }
  }
  for (const p of others) while (d.hands[p].length < s.hands[p].length) d.hands[p].push(unseen.pop() as number);
  d.stock = unseen;
  return d;
}
