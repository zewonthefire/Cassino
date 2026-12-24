// The turn being composed: one hand card and any number of table items, touched in any order.
// Pure logic, no React. The engine's exhaustive list of legal moves is the only source of truth:
// a step is accepted when at least one legal move still holds every touched item, and only moves of
// that list ever reach a Confirm button.
import { POINTS, RANK, apply, clone, exactMoveKey, legalMovesExhaustive, ownBuild, teamOf, type Move, type State } from '@kassino/engine';
import { implicitItems, moveItems } from '../../../web/src/game/describe.ts';
import { factsOf } from './regles.ts';

/** Table items: L:<card> a loose card, B:<value> a build, P:<card> a card of somebody else's pile. */
export type Item = string;

export interface Turn {
  card: number | null;
  /** What the person touched, in order. What the game completed is worked out by read(). */
  touched: Item[];
  /** Answers given when one choice of cards allows more than three moves (see buttonsFor). */
  path: string[];
}

export const EMPTY: Turn = { card: null, touched: [], path: [] };

export interface Position {
  s: State;
  moves: Move[];
  items: Map<Move, Set<Item>>;
  implicit: Map<Move, Set<Item>>;
}

/** Everything the turn needs to know about a position, worked out once. */
export function prepare(s: State): Position {
  const moves = legalMovesExhaustive(s);
  const items = new Map<Move, Set<Item>>();
  const implicit = new Map<Move, Set<Item>>();
  for (const m of moves) {
    items.set(m, moveItems(s, m));
    implicit.set(m, implicitItems(s, m));
  }
  return { s, moves, items, implicit };
}

/** The legal moves that hold this card (any card when null) and all these items. */
export function poolOf(p: Position, card: number | null, touched: readonly Item[]): Move[] {
  return p.moves.filter((m) => {
    if (card !== null && m.card !== card) return false;
    const it = p.items.get(m)!;
    return touched.every((k) => it.has(k));
  });
}

export interface View {
  /** Moves still open. */
  pool: Move[];
  /** Items in the turn: touched by the person or completed by the game. */
  done: Set<Item>;
  /** The part of `done` the game added: every open move needs it, for its main step. */
  completed: Set<Item>;
  /** Items that can still join the turn. */
  possible: Set<Item>;
  /** Hand cards that go with what is touched. */
  hand: Set<number>;
  /** Moves these cards make as they stand: what Confirm plays. */
  options: Move[];
  /** Yellow button: the cards were pointed at, or the card has nothing else to do. */
  full: boolean;
  /** One option, and a bigger move of the same kind that keeps these cards. */
  bigger: Move | null;
}

export function read(p: Position, t: Turn): View {
  const pool = poolOf(p, t.card, t.touched);
  const touched = new Set(t.touched);
  const completed = new Set<Item>();
  const hand = new Set(poolOf(p, null, t.touched).map((m) => m.card));
  let options: Move[] = [];
  let full = false;
  if (t.card !== null && pool.length) {
    if (touched.size === 0) {
      // Only the hand card. A single main move is prepared; table sets moved first stay optional extras.
      const plain = pool.filter((m) => m.preValue === 0);
      const main = plain.length ? plain : pool;
      if (main.length === 1) {
        for (const k of p.items.get(main[0])!) completed.add(k);
        options = main;
        full = true;
      } else {
        options = main.filter((m) => p.items.get(m)!.size === 0);
        full = options.length === main.length;
      }
    } else {
      // What every open move needs comes along by itself, never a second step the person did not ask for.
      for (const k of p.items.get(pool[0])!) {
        if (!touched.has(k) && pool.every((m) => p.items.get(m)!.has(k)) && !pool.some((m) => movedBefore(m, k))) completed.add(k);
      }
      options = pool.filter((m) => {
        const free = p.implicit.get(m)!;
        for (const k of p.items.get(m)!) if (!touched.has(k) && !completed.has(k) && !free.has(k)) return false;
        return true;
      });
      full = options.length > 0;
    }
  }
  const done = new Set([...touched, ...completed]);
  const bigger = options.length === 1 ? biggerThan(p, pool, options[0]) : null;
  // Cards that would only be moved before the main step are not lit: the sentence has no room to say why.
  // They can still be touched, and light up when it is the step the sentence offers (`bigger`).
  const possible = new Set<Item>();
  if (t.card !== null || touched.size) {
    const main = pool.filter((m) => !m.preValue);
    for (const m of [...(main.length ? main : pool), ...(bigger && full ? [bigger] : [])]) for (const k of p.items.get(m)!) if (!done.has(k)) possible.add(k);
  }
  return { pool, done, completed, possible, hand, options: sortOptions(p.s, options), full, bigger };
}

/** Does this item only belong to the sets moved before the main step? */
const movedBefore = (m: Move, k: Item) => k[0] !== 'B' && [...m.pre, ...m.preSteals].includes(Number(k.slice(2)));

const VERB_ORDER = { discard: 0, capture: 1, takeover: 2, build: 3 };
/** Laying first, then taking, taking over, building; plain moves before those that move table sets first. */
function sortOptions(s: State, moves: Move[]): Move[] {
  void s;
  return moves.slice().sort((a, b) => a.preValue - b.preValue || VERB_ORDER[a.type] - VERB_ORDER[b.type] || a.value - b.value);
}

/** Number of cards of the pile a move digs through: 1 when it only takes the visible top. */
const visibleSteals = (p: Position, m: Move, base: Move) => {
  const extra = [...m.steals, ...m.preSteals].filter((c) => !base.steals.includes(c) && !base.preSteals.includes(c));
  return extra.length <= 1;
};

function biggerThan(p: Position, pool: Move[], m: Move): Move | null {
  const mine = p.items.get(m)!;
  let best: Move | null = null;
  for (const x of pool) {
    if (x === m || x.type !== m.type || x.value !== m.value) continue;
    const its = p.items.get(x)!;
    if (its.size <= mine.size || ![...mine].every((k) => its.has(k)) || !visibleSteals(p, x, m)) continue;
    // The table cards this move already uses must keep their use.
    if (!m.take.every((c) => x.take.includes(c))) continue;
    if (!best || rate(x) > rate(best)) best = x;
  }
  return best;
}
/** Simplest addition first: no table sets moved before, then the fewest cards. */
const rate = (m: Move) => -(m.preValue ? 100 : 0) - m.take.length - m.steals.length - m.pre.length;

// ---------------------------------------------------------------- touches

export type Refusal =
  | { why: 'keep'; value: number; card: number }
  | { why: 'noLay'; value: number; card: number }
  | { why: 'tooHigh'; terms: number[]; card: number }
  /** A build of `value` needs a card of that value kept in hand. */
  | { why: 'needCard'; value: number; card: number }
  /** `idle`: the card has no move at all, and could build without that build. */
  | { why: 'haveBuild'; value: number; card: number; idle?: boolean }
  | { why: 'valueTaken'; value: number; card: number }
  | { why: 'ownBuild'; value: number; card: number }
  | { why: 'locked'; value: number; card: number }
  /** Four players: the partner's build never changes value, and their pile is not stolen from. */
  | { why: 'partnerBuild'; value: number; card: number; owner: number }
  /** Added up to the partner's build, without the card that would take it. */
  | { why: 'partnerNeeds'; value: number; card: number; /** The cards touched add up to it. */ sum: boolean }
  | { why: 'partnerPile' }
  /** The stolen card does not make the value by itself, and has nothing to go with. */
  | { why: 'steal'; top: number; value: number; card: number }
  /** Uncovered during the turn: it goes neither with another stolen card nor with the played one. */
  | { why: 'stealHidden'; top: number; card: number }
  /** The rules allow it alone, but it is not of the card's value. */
  | { why: 'stealValue'; top: number; card: number }
  /** One card per pile and per turn. */
  | { why: 'stealOnce'; card: number }
  /** A take-over is raised with the played card alone. */
  | { why: 'stealRaise'; card: number }
  /** A capture with stolen cards needs a card or a build of its value already on the table. */
  | { why: 'stealBase'; value: number; card: number }
  /** A stolen card never goes into a new build. */
  | { why: 'stealNew'; card: number }
  | { why: 'stealSum'; terms: number[]; value: number; card: number }
  | { why: 'together'; card: number }
  /** Table cards touched first that no hand card goes with. */
  | { why: 'noHand'; count: number };

/** `way`: a legal move of the same card, to show the way out. `held`: it is the turn as it stands, its cards still ticked. */
export type Refused = Refusal & { way: Move | null; held?: boolean };

export interface Answer {
  turn: Turn;
  /** The step was not possible and is undone. */
  refusal?: Refused;
  /** A card the game completed was touched: it stays. */
  pulse?: Item;
  /** With pulse: the move as it stands, to confirm that the touched card is in it. */
  yes?: Move;
}

/** Touches a card of the hand: chooses it, replaces the chosen one, or cancels the turn. */
export function touchHand(p: Position, t: Turn, card: number): Answer {
  if (t.card === card) return { turn: EMPTY };
  if (!poolOf(p, card, []).length) return { turn: t, refusal: { ...stuck(p, card), way: null } };
  if (t.card === null && t.touched.length && !poolOf(p, card, t.touched).length) {
    return { turn: t, refusal: { ...explain(p, card, { card, touched: t.touched.slice(0, -1), path: [] }, t.touched[t.touched.length - 1]), way: wayOut(p, card) } };
  }
  // Replacing: the table cards that still fit stay.
  const keep: Item[] = [];
  for (const k of t.touched) if (poolOf(p, card, [...keep, k]).length) keep.push(k);
  return { turn: { card, touched: keep, path: [] } };
}

/** Touches a loose card, a build or a pile card: adds it to the turn or takes it back. */
export function touchItem(p: Position, t: Turn, key: Item): Answer {
  if (t.touched.includes(key)) {
    const next: Turn = { card: t.card, touched: t.touched.filter((k) => k !== key && !under(p, key, k)), path: [] };
    if (next.card !== null && read(p, next).completed.has(key)) return { turn: next, pulse: key, yes: only(p, next) };
    return { turn: next };
  }
  if (partnerPile(p.s, key)) return { turn: t, refusal: { why: 'partnerPile', way: null } };
  const before = read(p, t);
  const next: Turn = { card: t.card, touched: [...t.touched, key], path: [] };
  if (!poolOf(p, t.card, next.touched).length) {
    if (t.card === null) return { turn: t, refusal: { why: 'noHand', count: next.touched.length, way: null } };
    // Cards stay ticked: only the move they make may be named, whole.
    const held = t.touched.length > 0;
    return { turn: t, refusal: { ...explain(p, t.card, t, key), way: held ? (only(p, t) ?? null) : wayOut(p, t.card), held } };
  }
  if (before.completed.has(key)) return { turn: next, pulse: key, yes: only(p, next) };
  return { turn: next };
}

/** A card of the partner's pile: never part of any move. */
function partnerPile(s: State, key: Item): boolean {
  if (key[0] !== 'P') return false;
  const owner = s.piles.findIndex((pile) => pile.includes(Number(key.slice(2))));
  return owner >= 0 && owner !== s.toMove && teamOf(s, owner) === teamOf(s, s.toMove);
}

/** The turn that shows a given legal move, for the hint. */
export function turnOf(p: Position, move: Move): Turn {
  const key = exactMoveKey(move);
  const m = p.moves.find((x) => exactMoveKey(x) === key);
  if (!m) return EMPTY;
  const items = [...p.items.get(m)!];
  const free = p.implicit.get(m)!;
  const t: Turn = { card: m.card, touched: items.filter((k) => !free.has(k)), path: [] };
  return read(p, t).options.includes(m) ? t : { ...t, touched: items };
}

/** Is pile card b below pile card a? Putting the upper card back puts the lower one back too. */
function under(p: Position, a: Item, b: Item): boolean {
  if (a[0] !== 'P' || b[0] !== 'P') return false;
  const ca = Number(a.slice(2));
  const cb = Number(b.slice(2));
  return p.s.piles.some((pile) => pile.includes(ca) && pile.includes(cb) && pile.indexOf(cb) < pile.indexOf(ca));
}

/** The move the turn makes, when there is just one. */
function only(p: Position, t: Turn): Move | undefined {
  const { options } = read(p, t);
  return options.length === 1 ? options[0] : undefined;
}

/** A good legal move of this card, the one a refusal points to: the largest plain capture, else a build, a raise, laying it. */
export function wayOut(p: Position, card: number): Move | null {
  const score = (m: Move) =>
    ({ capture: 300, takeover: 200, build: 100, discard: 0 })[m.type] - (m.preValue ? 1000 : 0) - 10 * m.steals.length + (m.type === 'capture' ? m.take.length : -m.take.length);
  let best: Move | null = null;
  for (const m of p.moves) if (m.card === card && (!best || score(m) > score(best))) best = m;
  return best;
}

/** Why a hand card has no legal move at all. */
function stuck(p: Position, card: number): Refusal {
  const mine = ownBuild(p.s, p.s.toMove);
  const value = mine?.value ?? 0;
  const others = p.s.hands[p.s.toMove].filter((c) => c !== card && RANK[c] === value);
  if (mine && RANK[card] === value && !others.length) return { why: 'keep', value, card };
  if (mine) {
    // Would it build, were that build not there? Then that is the reason, not the ban on laying.
    const without = clone(p.s);
    without.builds = without.builds.filter((b) => b.owner !== p.s.toMove);
    if (legalMovesExhaustive(without).some((m) => m.card === card && m.type === 'build' && m.take.length > 0)) return { why: 'haveBuild', value, card, idle: true };
  }
  return { why: 'noLay', value, card };
}

/** Why `key` cannot join the turn, by the first rule that forbids it. */
function explain(p: Position, card: number, t: Turn, key: Item): Refusal {
  const s = p.s;
  const me = s.toMove;
  const x = RANK[card];
  const others = t.touched.filter((k) => k !== key);
  const mine = ownBuild(s, me);
  const holds = (v: number) => s.hands[me].some((c) => c !== card && RANK[c] === v);
  const n = Number(key.slice(2));
  const rank = (k: Item) => (k[0] === 'B' ? Number(k.slice(2)) : RANK[Number(k.slice(2))]);
  const open = openCards(p, t, x);
  if (key[0] === 'P') return explainSteal(p, t, card, open, n);
  if (others.length && poolOf(p, card, [key]).length) {
    // Each goes with the card, but not both: say the sum when there is one, else that they do not go together.
    if (key[0] === 'B' || others.some((k) => k[0] !== 'L')) return { why: 'together', card };
  }
  if (key[0] === 'B') {
    const b = s.builds.find((y) => y.value === n)!;
    if (b.owner === me) return { why: 'ownBuild', value: n, card };
    if (teamOf(s, b.owner) === teamOf(s, me)) return !holds(n) ? { why: 'partnerNeeds', value: n, card, sum: total([x, ...open.map(rank)]) === n } : { why: 'partnerBuild', value: n, card, owner: b.owner };
    if (b.sets > 1) return { why: 'locked', value: n, card };
  }
  const terms = [x, ...open.map(rank), rank(key)];
  const sum = total(terms);
  if (sum > 10) return { why: 'tooHigh', terms, card };
  if (mine) return { why: 'haveBuild', value: mine.value, card };
  const there = s.builds.find((y) => y.value === sum);
  if (there && teamOf(s, there.owner) === teamOf(s, me) && !holds(sum)) return { why: 'partnerNeeds', value: sum, card, sum: true };
  if (there) return { why: 'valueTaken', value: sum, card };
  if (!holds(sum) && wouldDo(p, card, sum, [...t.touched, key])) return { why: 'needCard', value: sum, card };
  return { why: 'together', card };
}

/** With a card of `value` in hand, could the card played go with all of these? Else that card is not what is missing. */
function wouldDo(p: Position, card: number, value: number, keys: readonly Item[]): boolean {
  const s = clone(p.s);
  const hand = s.hands[s.toMove];
  const other = Array.from({ length: 4 }, (_, suit) => suit * 10 + value - 1).find((c) => !hand.includes(c) && !s.loose.includes(c) && !s.builds.some((b) => b.cards.includes(c)) && !s.piles.some((x) => x.includes(c)));
  // All four are out: only what the person can see decides.
  if (other === undefined) return true;
  s.hands = s.hands.map((h) => h.filter((c) => c !== other));
  s.hands[s.toMove].push(other);
  return poolOf(prepare(s), card, keys).length > 0;
}

const total = (a: readonly number[]) => a.reduce((q, r) => q + r, 0);

/** Table and pile cards of the turn that still count in a sum: not those of a finished group the card takes. */
function openCards(p: Position, t: Turn, value: number): Item[] {
  const cards = [...read(p, t).done].filter((k) => k[0] !== 'B');
  return unfinished(cards, value, (k) => RANK[Number(k.slice(2))]);
}

/** What is left once every complete group of `value` is set aside, as little as possible. */
export function unfinished<T = number>(items: readonly T[], value: number, rank: (x: T) => number = Number): T[] {
  let best = [...items];
  const drop = (left: T[]) => {
    if (left.length < best.length) best = left;
    // Every group that holds the first card, then the groups without it.
    const from = (i: number, sum: number, kept: T[]): void => {
      if (sum === value) return drop([...kept, ...left.slice(i)]);
      if (i === left.length || sum > value) return;
      from(i + 1, sum + rank(left[i]), kept);
      from(i + 1, sum, [...kept, left[i]]);
    };
    if (left.length) from(0, 0, []);
  };
  drop([...items]);
  return best;
}

/** A pile card was refused. `open`: cards of the turn still without a group; `top`: the pile card. The rules in use decide the reason. */
function explainSteal(p: Position, t: Turn, card: number, open: readonly Item[], top: number): Refusal {
  const { s } = p;
  const others = t.touched;
  const rules = factsOf(s.rules);
  const x = RANK[card];
  const me = s.toMove;
  const pile = s.piles.find((p) => p.includes(top)) ?? [];
  if (!rules.stealNext && others.some((k) => k[0] === 'P' && pile.includes(Number(k.slice(2))))) return { why: 'stealOnce', card };
  const theirs = others.find((k) => k[0] === 'B' && Number(k.slice(2)) !== x && s.builds.some((b) => b.value === Number(k.slice(2)) && teamOf(s, b.owner) !== teamOf(s, me)));
  // Raised to join one's own build, the turn can steal: each stolen card has to make the value of that build.
  const mine = ownBuild(s, me)?.value;
  const joins = rules.raiseMore && mine !== undefined && read(p, t).pool.some((m) => m.type === 'takeover' && m.value === mine);
  if (theirs && !rules.stealRaise && !joins) return { why: 'stealRaise', card };
  const hidden = (c: number) => s.piles.some((q) => q.includes(c) && q[q.length - 1] !== c);
  const robbed = others.filter((k) => k[0] === 'P').map((k) => Number(k.slice(2)));
  if (joins) return RANK[top] === mine ? { why: 'together', card } : { why: 'steal', top, value: mine, card };
  const base = s.loose.some((c) => RANK[c] === x) || s.builds.some((b) => b.value === x);
  // The cards already there only make a new build: a stolen one never goes into it.
  const pool = others.length ? poolOf(p, card, others).filter((m) => !m.preValue) : [];
  if (!rules.stealNew && pool.length && !ownBuild(s, me) && pool.every((m) => m.type === 'build')) return { why: 'stealNew', card };
  const chosen = open.map((k) => RANK[Number(k.slice(2))]);
  // The person may be adding up to a build with what was touched, whatever the game completed.
  const meant = others.some((k) => k[0] !== 'L') ? [] : unfinished(others.map((k) => RANK[Number(k.slice(2))]), x);
  const aim = x + total(meant) + RANK[top];
  if (!rules.stealNew && meant.length && !ownBuild(s, me) && aim !== 2 * x && aim <= 10 && s.hands[me].some((c) => c !== card && RANK[c] === aim)) return { why: 'stealNew', card };
  const sum = total(chosen) + RANK[top];
  if (rules.stealBase && !base && (chosen.length || RANK[top] === x)) return { why: 'stealBase', value: x, card };
  if (!chosen.length && RANK[top] !== x) return rules.stealAlone ? { why: 'stealValue', top, card } : { why: 'steal', top, value: x, card };
  if (sum === x && !rules.stealHidden && robbed.some((c) => open.includes(`P:${c}`) && (hidden(c) || hidden(top)))) return { why: 'stealHidden', top: hidden(top) ? top : robbed.find(hidden)!, card };
  return sum === x ? { why: 'together', card } : { why: 'stealSum', terms: [...chosen, RANK[top]], value: x, card };
}

// ---------------------------------------------------------------- buttons

export type Button =
  | { kind: 'play'; key: string; move: Move }
  /** More than three moves for the same cards: the first question is which verb, then which value. */
  | { kind: 'ask'; key: string; by: 'verb' | 'value' | 'pre' | 'rest'; moves: Move[] };

const MAX = 3;

/** One button per move, three at most. Beyond that the buttons ask first; `path` holds the answers so far. */
export function buttonsFor(options: Move[], path: readonly string[]): Button[] {
  const row = split(options);
  if (!path.length) return row;
  const picked = row.find((b) => b.key === path[0]);
  return picked && picked.kind === 'ask' ? buttonsFor(picked.moves, path.slice(1)) : row;
}

function split(moves: Move[]): Button[] {
  const plays = (list: Move[]): Button[] => list.map((move, i) => ({ kind: 'play', key: `${move.type}${move.value}.${move.preValue}.${i}`, move }));
  if (moves.length <= MAX) return plays(moves);
  const by = (name: 'verb' | 'value' | 'pre', of: (m: Move) => string): Button[] | null => {
    const groups = new Map<string, Move[]>();
    for (const m of moves) groups.set(of(m), [...(groups.get(of(m)) ?? []), m]);
    if (groups.size < 2) return null;
    const row: Button[] = [...groups].map(([k, list]) => (list.length === 1 ? { ...plays(list)[0], key: `${name}-${k}` } : { kind: 'ask', key: `${name}-${k}`, by: name, moves: list }));
    if (row.length <= MAX) return row;
    const rest = row.slice(MAX - 1).flatMap((b) => (b.kind === 'play' ? [b.move] : b.moves));
    return [...row.slice(0, MAX - 1), { kind: 'ask', key: `${name}-rest`, by: 'rest', moves: rest }];
  };
  return (
    by('verb', (m) => m.type) ??
    by('value', (m) => String(m.value)) ??
    by('pre', (m) => `${m.preValue}`) ?? [...plays(moves.slice(0, MAX - 1)), { kind: 'ask', key: 'rest', by: 'rest', moves: moves.slice(MAX - 1) }]
  );
}

// ---------------------------------------------------------------- what a hand card can do (the tabs above it)

/** Neither: the card can only be laid. */
export interface Tabs {
  take: boolean;
  /** Build or take over. */
  build: boolean;
}

export function tabsOf(p: Position): Map<number, Tabs> {
  const out = new Map<number, Tabs>();
  for (const m of p.moves) {
    if (m.preValue) continue;
    const old = out.get(m.card) ?? { take: false, build: false };
    out.set(m.card, { take: old.take || m.type === 'capture', build: old.build || m.type === 'build' || m.type === 'takeover' });
  }
  return out;
}

/** What stands on the table and can be taken now, alone or with others, by a card of the hand: the tabs of the table. */
export function takeableOf(p: Position): Set<Item> {
  const out = new Set<Item>();
  for (const m of p.moves) {
    if (m.type !== 'capture' || m.preValue) continue;
    for (const c of m.take) out.add(`L:${c}`);
    for (const c of m.steals) out.add(`P:${c}`);
    if (p.s.builds.some((b) => b.value === m.value)) out.add(`B:${m.value}`);
  }
  return out;
}

/** Cards a move wins, points included: used by the end sheet and the talk. */
export function cardsOf(s: State, m: Move): number[] {
  if (m.type !== 'capture') return [];
  const b = s.builds.find((x) => x.value === m.value);
  return [m.card, ...m.take, ...m.steals, ...(b ? b.cards : []), ...(m.preValue === m.value ? [...m.pre, ...m.preSteals] : [])];
}
export const pointsIn = (cards: readonly number[]) => cards.reduce((n, c) => n + POINTS[c], 0);

// ---------------------------------------------------------------- the hint's reason

/** Why a move is worth playing, from what the person can see, and what could go wrong. */
export interface Why {
  reason: { kind: 'points' | 'cards'; n: number } | { kind: 'keeps'; card: number } | { kind: 'nothing' | 'worthless' } | null;
  /** Another card of the value may still come out; or the build may be raised; or nothing threatens it. */
  risk: { kind: 'card'; value: number } | { kind: 'raise' } | { kind: 'none' } | null;
}

export function whyOf(p: Position, m: Move): Why {
  const { s } = p;
  if (m.type === 'capture') {
    const won = cardsOf(s, m);
    const n = pointsIn(won);
    return { reason: n ? { kind: 'points', n } : { kind: 'cards', n: won.length }, risk: null };
  }
  if (m.type === 'discard') return { reason: !p.moves.some((x) => x.type === 'capture') ? { kind: 'nothing' } : POINTS[m.card] ? null : { kind: 'worthless' }, risk: null };
  const kept = s.hands[s.toMove].find((c) => c !== m.card && RANK[c] === m.value);
  // Cards not seen yet: other hands and the stock, without telling which.
  const unseen = [...s.hands.flatMap((h, seat) => (seat === s.toMove ? [] : h)), ...s.stock].filter((c) => RANK[c] === m.value).length;
  const after = clone(s);
  apply(after, m);
  const locked = (after.builds.find((b) => b.value === m.value)?.sets ?? 1) > 1;
  return { reason: kept === undefined ? null : { kind: 'keeps', card: kept }, risk: unseen ? { kind: 'card', value: m.value } : locked || m.value === 10 ? { kind: 'none' } : { kind: 'raise' } };
}
