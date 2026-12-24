// Exhaustive legal-move generator. It tries every subset of the table, so it never misses a legal turn.
// Two jobs: it validates free-form human input in the game (the fast generator used by bots may cap
// rare variants), and it is the brute-force oracle the fast generator is cross-checked against.
//
// Every rule below cites the rules document (R1 to R19).

import { RANK } from './cards.ts';
import { loneUncovers, opponentsOf, ownBuild, teamOf, type Build, type Move, type Rules, type State } from './engine.ts';

interface PreOption {
  value: number;
  pre: number[];
  preSteals: number[];
  preSets: number;
  /** Cards stolen from each pile (piles in the order given to the generator). */
  ks: number[];
  /** Per pile: the last stolen card formed a set alone, which ends stealing from that pile (R15). */
  lastLone: boolean[];
}

/** True if some subset of cards adds up to x. */
export function hasSubsetSum(cards: readonly number[], x: number): boolean {
  let reach = 1; // bit i set = sum i reachable
  const mask = (1 << (x + 1)) - 1;
  for (const c of cards) {
    reach |= (reach << RANK[c]) & mask;
    if (reach & (1 << x)) return true;
  }
  return (reach & (1 << x)) !== 0;
}

/**
 * Can these cards be split into sets that each add up to v?
 * stolen: cards taken from a pile. A set holds at most one stolen card (R15), except cards of `view`.
 * needPair: stolen cards that must share their set with a table or hand card (their steal uncovered the next card).
 * view: with stealFromView, what the player saw at the start of the turn: the pile tops, which may share a set, and
 * the played card, whose set holds no stolen card uncovered during the turn.
 */
export function partitionable(
  items: readonly number[], v: number, stolen: readonly number[] = [], needPair: readonly number[] = [], view?: { tops: readonly number[]; card?: number },
): boolean {
  const n = items.length;
  let total = 0;
  for (const c of items) total += RANK[c];
  if (n === 0 || total % v !== 0) return false;
  const rank = items.map((c) => RANK[c]);
  const isStolen = items.map((c) => stolen.includes(c));
  const pair = items.map((c) => needPair.includes(c));
  const hidden = items.map((c, i) => !!view && isStolen[i] && !view.tops.includes(c));
  const played = items.map((c) => !!view && c === view.card);
  // Quick refusal: every uncovered card that is not a set alone needs a table card of its own.
  if (view && items.filter((_, i) => hidden[i] && rank[i] !== v).length > items.filter((_, i) => !isStolen[i] && !played[i]).length) return false;
  const full = (1 << n) - 1;
  const failed = new Set<number>();

  const solve = (used: number): boolean => {
    if (used === full) return true;
    if (failed.has(used)) return false;
    let i = 0;
    while (used & (1 << i)) i++;
    // Build the set containing card i from cards after it.
    const extend = (j: number, sum: number, set: number, size: number, stolenCount: number, needsPair: boolean, uncovered: boolean, own: boolean): boolean => {
      if (sum === v) {
        if (needsPair && size < 2) return false;
        return solve(used | set);
      }
      for (let k = j; k < n; k++) {
        if (used & (1 << k) || set & (1 << k)) continue;
        if (sum + rank[k] > v) continue;
        const st = stolenCount + (isStolen[k] ? 1 : 0);
        const un = uncovered || hidden[k];
        const pl = own || played[k];
        if (st > 1 && (!view || un)) continue;
        if (pl && un) continue;
        if (extend(k + 1, sum + rank[k], set | (1 << k), size + 1, st, needsPair || pair[k], un, pl)) return true;
      }
      return false;
    };
    const ok = extend(i + 1, rank[i], 1 << i, 1, isStolen[i] ? 1 : 0, pair[i], hidden[i], played[i]);
    if (!ok) failed.add(used);
    return ok;
  };
  return solve(0);
}

function subsetOf(cards: readonly number[], mask: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < cards.length; i++) if (mask & (1 << i)) out.push(cards[i]);
  return out;
}

function sumOf(cards: readonly number[]): number {
  let t = 0;
  for (const c of cards) t += RANK[c];
  return t;
}

/** Stolen cards that must be combined with a table or hand card, given the whole steal sequence of the move. */
function needPairFor(rules: Rules, sequence: readonly number[]): number[] {
  if (rules.stealChain !== 'paired' || loneUncovers(rules)) return [];
  return sequence.slice(0, -1);
}

/** Top-first list of the k cards a move may take from a pile. */
function pileTop(pile: readonly number[], k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < k; i++) out.push(pile[pile.length - 1 - i]);
  return out;
}

/**
 * Every way to take some cards off the top of each pile (Alex, 2026-12-22: several piles in one turn),
 * at most kMax(i) from pile i. S lists the stolen cards pile by pile, top first; ks the count per pile.
 */
function stealCombos(piles: readonly (readonly number[])[], kMax: (i: number) => number): { S: number[]; ks: number[] }[] {
  const out: { S: number[]; ks: number[] }[] = [];
  const ks = piles.map(() => 0);
  const rec = (i: number) => {
    if (i === piles.length) {
      const S: number[] = [];
      piles.forEach((p, j) => S.push(...pileTop(p, ks[j])));
      out.push({ S, ks: ks.slice() });
      return;
    }
    const m = kMax(i);
    for (let k = 0; k <= m; k++) {
      ks[i] = k;
      rec(i + 1);
    }
    ks[i] = 0;
  };
  rec(0);
  return out;
}

/** Stolen cards of S that must share their set with a table or hand card: per pile, all but the last of its steal sequence. */
function pairsFor(rules: Rules, piles: readonly (readonly number[])[], ks: readonly number[], before: readonly (readonly number[])[] = []): number[] {
  const out: number[] = [];
  piles.forEach((p, i) => {
    const taken = pileTop(p, ks[i]);
    for (const c of needPairFor(rules, [...(before[i] ?? []), ...taken])) if (taken.includes(c)) out.push(c);
  });
  return out;
}

/** Most cards worth trying from this pile for sets of value v, `tableCards` counting the played card if it joins them. */
function maxSteals(rules: Rules, pile: readonly number[], tableCards: number, alreadyStolen: number, v: number): number {
  const pileLen = pile.length;
  if (rules.stealChain === 'none') return Math.max(0, Math.min(pileLen, 1 - alreadyStolen));
  if (loneUncovers(rules)) {
    // Cards of value v go alone; any other needs a table card, or the top of the other pile (once).
    let k = 0;
    for (let others = 0; k < pileLen; k++) {
      const r = RANK[pile[pileLen - 1 - k]];
      if (r > v || (r !== v && ++others > tableCards + 1)) break;
    }
    return k;
  }
  // Each stolen card sits in its own set; every set except a final lone one also needs a table or hand card.
  return Math.min(pileLen, tableCards + 1);
}

function holds(hand: readonly number[], rank: number): boolean {
  return hand.some((c) => RANK[c] === rank);
}

function move(type: Move['type'], card: number, value: number, take: number[], steals: number[], sets: number, pre?: PreOption): Move {
  return {
    type,
    card,
    value,
    take,
    steals,
    sets,
    pre: pre ? pre.pre : [],
    preValue: pre ? pre.value : 0,
    preSets: pre ? pre.preSets : 0,
    preSteals: pre ? pre.preSteals : [],
  };
}

/** The pile tops in view at the start of the turn, when the rules make them matter. */
function viewOf(rules: Rules, piles: readonly (readonly number[])[]): { tops: number[] } | undefined {
  return rules.stealFromView && rules.stealChain !== 'none' ? { tops: piles.filter((p) => p.length).map((p) => p[p.length - 1]) } : undefined;
}

/** Table sets the mover may move into their own build before playing a card (R6, R11, R14). */
function preOptions(s: State, me: number, piles: readonly (readonly number[])[]): PreOption[] {
  const rules = s.rules;
  const mine = ownBuild(s, me);
  const L = s.loose;
  const out: PreOption[] = [];
  const view = viewOf(rules, piles);
  const values = mine ? [mine.value] : [2, 3, 4, 5, 6, 7, 8, 9, 10].filter((v) => !s.builds.some((b) => b.value === v));
  for (const v of values) {
    for (let mask = 0; mask < 1 << L.length; mask++) {
      const T = subsetOf(L, mask);
      const combos = mine || rules.stealOnCreate ? stealCombos(piles, (i) => maxSteals(rules, piles[i], T.length, 0, v)) : stealCombos(piles, () => 0);
      for (const { S, ks } of combos) {
        const k = S.length;
        if (T.length === 0 && (k === 0 || rules.stealAloneNeedsJoin)) continue;
        if (!mine && T.length + k < 2) continue; // a build holds at least two cards
        const items = [...T, ...S];
        const total = sumOf(items);
        if (total % v !== 0) continue;
        const sets = total / v;
        if (!mine && k > 0 && sets <= k) continue; // a new build's first set has no stolen card
        const pairs = pairsFor(rules, piles, ks);
        if (!partitionable(items, v, S, pairs, view)) continue;
        // lastLone: a pile's last stolen card can only sit alone in its set, so nothing more comes from that pile.
        const lastLone = piles.map((p, i) => ks[i] > 0 && !partitionable(items, v, S, [...pairs, pileTop(p, ks[i])[ks[i] - 1]], view));
        out.push({ value: v, pre: T, preSteals: S, preSets: sets, ks, lastLone });
      }
    }
  }
  return out;
}

/** Every legal turn for the player to move. Slow but complete. */
export function legalMovesExhaustive(s: State): Move[] {
  if (s.done) return [];
  // Steals may come from every opponent's pile in the same turn (Alex, 2026-12-22).
  return movesVs(s, opponentsOf(s, s.toMove).map((q) => s.piles[q]));
}

const exactKey = (m: Move) =>
  `${m.type}|${m.card}|${m.value}|${m.take.slice().sort((a, b) => a - b)}|${m.steals.slice().sort((a, b) => a - b)}|${m.preValue}|${m.pre.slice().sort((a, b) => a - b)}|${m.preSteals.slice().sort((a, b) => a - b)}`;

/** Every legal turn whose steals come from these piles. */
function movesVs(s: State, piles: readonly (readonly number[])[]): Move[] {
  const rules = s.rules;
  const me = s.toMove;
  const myTeam = teamOf(s, me);
  const hand = s.hands[me];
  const mine = ownBuild(s, me);
  const moves: Move[] = [];
  const view = viewOf(rules, piles);
  const seen = new Set<string>();
  const push = (m: Move) => {
    const key = exactKey(m);
    if (!seen.has(key)) {
      seen.add(key);
      moves.push(m);
    }
  };
  const pres: (PreOption | undefined)[] = [undefined, ...preOptions(s, me, piles)];

  for (const card of hand) {
    const x = RANK[card];
    const rest = hand.filter((c) => c !== card);

    // Build: augment your own build or your partner's, or create one (R10, R11, R12, R14, R16).
    // R16: adding to a partner's build, you still keep a card of your own build's value.
    const keepsMine = !mine || holds(rest, mine.value);
    const targets = s.builds.filter((b) => b === mine || (keepsMine && b.owner !== me && teamOf(s, b.owner) === myTeam));
    for (const target of targets) {
      const v = target.value;
      if (x <= v && holds(rest, v)) {
        const L = s.loose;
        for (let mask = 0; mask < 1 << L.length; mask++) {
          const T = subsetOf(L, mask);
          for (const { S, ks } of stealCombos(piles, (i) => maxSteals(rules, piles[i], T.length + 1, 0, v))) {
            const items = [card, ...T, ...S];
            if (!partitionable(items, v, S, pairsFor(rules, piles, ks), view && { ...view, card })) continue;
            push(move('build', card, v, T, S, sumOf(items) / v));
          }
        }
      }
    }
    if (!mine) {
      for (let v = Math.max(2, x); v <= 10; v++) {
        if (s.builds.some((b) => b.value === v) || !holds(rest, v)) continue;
        // declareBuild: the lone played card, announced as a build of its value.
        if (rules.declareBuild && v === x) push(move('build', card, v, [], [], 1));
        const L = s.loose;
        for (let mask = 1; mask < 1 << L.length; mask++) {
          const T = subsetOf(L, mask);
          // Steals into a new build: with stealOnCreate, or with a base (a loose card of its value) in it.
          const based = !!rules.stealOnCreateWithBase && T.some((c) => RANK[c] === v);
          const stealOk = rules.stealOnCreate || based;
          for (const { S, ks } of stealCombos(piles, (i) => (stealOk ? maxSteals(rules, piles[i], T.length + 1, 0, v) : 0))) {
            const k = S.length;
            const items = [card, ...T, ...S];
            const total = sumOf(items);
            if (total % v !== 0) continue;
            if (k > 0 && total / v <= k) continue;
            if (!partitionable(items, v, S, pairsFor(rules, piles, ks), view && { ...view, card })) continue;
            push(move('build', card, v, T, S, total / v));
          }
        }
      }
    }

    // Take over an opponent's single build (R13). Never your own or your partner's; augmented builds are locked.
    // With takeoverExtras (khasino), the raise may carry the pile top with the played card, and table sets
    // of the new value plus further stolen cards may join, as when augmenting. With takeoverStealNeedsJoin, the
    // raise never carries a stolen card, and stolen sets need a build of your team that the take-over joins.
    for (const b of s.builds) {
      if (teamOf(s, b.owner) === myTeam || b.sets !== 1) continue;
      const extrasOk = !!rules.takeoverExtras;
      // The raise carries no stolen card (r = -1) or the top of one pile r.
      const raiseFrom = [-1, ...(extrasOk && !rules.takeoverStealNeedsJoin ? piles.map((p, i) => (p.length ? i : -1)).filter((i) => i >= 0) : [])];
      for (const r of raiseFrom) {
        const raise = r >= 0 ? pileTop(piles[r], 1) : [];
        const nv = b.value + x + sumOf(raise);
        if (nv > 10) continue;
        // The new value may only meet a build of your team (yours or your partner's), which it joins.
        const join = s.builds.find((o) => o !== b && o.value === nv);
        if (join ? teamOf(s, join.owner) !== myTeam : mine) continue;
        if (!holds(rest, nv)) continue;
        if (mine && join !== mine && !holds(rest, mine.value)) continue; // R16 for your own build
        if (!extrasOk) {
          push(move('takeover', card, nv, [], [], 0));
          continue;
        }
        const P = piles.map((p, i) => (i === r ? p.slice(0, p.length - 1) : p));
        const before = piles.map((_, i) => (i === r ? raise : []));
        const stealsOk = join !== undefined || !rules.takeoverStealNeedsJoin;
        const L = s.loose;
        for (let mask = 0; mask < 1 << L.length; mask++) {
          const T = subsetOf(L, mask);
          for (const { S, ks } of stealCombos(P, (i) => (stealsOk ? maxSteals(rules, P[i], T.length + 1, i === r ? 1 : 0, nv) : 0))) {
            const items = [...T, ...S];
            if (items.length && !partitionable(items, nv, S, pairsFor(rules, P, ks, before), view)) continue;
            push(move('takeover', card, nv, T, [...raise, ...S], sumOf(items) / nv));
          }
        }
      }
    }

    for (const pre of pres) {
      if (pre && !holds(rest, pre.value)) continue; // R16 for the build the table sets go to
      const L = pre ? s.loose.filter((c) => !pre.pre.includes(c)) : s.loose;
      const P = piles.map((p, i) => (pre ? p.slice(0, p.length - (pre.ks[i] ?? 0)) : p));
      const preKs = piles.map((_, i) => (pre ? pre.ks[i] ?? 0 : 0));
      const before = piles.map((p, i) => pileTop(p, preKs[i]));
      // Per pile: after pre steals, more may come from it only if the chain goes on (R15).
      const canStealOn = (i: number) => preKs[i] === 0 || loneUncovers(rules) || (rules.stealChain === 'paired' && !pre!.lastLone[i]);
      const myAfter: Build | undefined = mine ?? (pre ? { value: pre.value, owner: me, cards: [], sets: 1 } : undefined);
      const builds = myAfter && !mine ? [...s.builds, myAfter] : s.builds;

      // Capture (R7, R8, R15, R16).
      let captured = false;
      if (!(pre && pre.value === x)) {
        const bx = builds.find((b) => b.value === x);
        const keepOk = !myAfter || myAfter.value === x || holds(rest, myAfter.value);
        if (keepOk) {
          for (let mask = 0; mask < 1 << L.length; mask++) {
            const T = subsetOf(L, mask);
            const left = subsetOf(L, ~mask & ((1 << L.length) - 1));
            if (hasSubsetSum(left, x)) continue; // a capture takes everything it can
            const base = !!bx || T.some((c) => RANK[c] === x);
            const steal = base || rules.directSteal || rules.stealNoBase;
            const combos = stealCombos(P, (i) => (steal && canStealOn(i) ? maxSteals(rules, P[i], T.length, preKs[i], x) : 0));
            for (const { S, ks } of combos) {
              const k = S.length;
              if (!bx && T.length === 0 && k === 0) continue;
              if (k > 0) {
                const items = [...T, ...S];
                // With no base (stealNoBase), every stolen card must sit in a set with loose cards.
                const pairs = !base && !rules.directSteal ? S : pairsFor(rules, P, ks, before);
                if (!partitionable(items, x, S, pairs, view)) continue;
              } else if (T.length > 0 && !partitionable(T, x)) continue;
              push(move('capture', card, x, T, S, sumOf([...T, ...S]) / x, pre));
              captured = true;
            }
          }
        }
      }

      // Take over after table sets: the build fed by the table sets must have the new value, and the two merge (R13).
      if (pre && myAfter) {
        for (const b of s.builds) {
          if (teamOf(s, b.owner) === myTeam || b.sets !== 1) continue;
          const nv = b.value + x;
          if (nv !== myAfter.value) continue;
          if (s.builds.some((o) => o !== b && o !== mine && o.value === nv)) continue;
          push(move('takeover', card, nv, [], [], 0, pre));
        }
      }

      // Discard (R17): only if the card cannot capture (with the Pagat direct steal, a pile top it could take
      // counts too), and not while owning a build in the first of the two deals of the two-player game.
      if (!captured && !builds.some((b) => b.value === x) && !hasSubsetSum(L, x)) {
        // stealFromView: you steal only when the played card captures or joins a build.
        if (rules.stealFromView && pre?.preSteals.length) continue;
        if (!(s.deal === 1 && s.hands.length === 2 && myAfter) && (!myAfter || holds(rest, myAfter.value))) {
          push(move('discard', card, x, [], [], 0, pre));
        }
      }
    }
  }
  return moves;
}
