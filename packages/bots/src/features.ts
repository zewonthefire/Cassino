// Move features for the linear "regular" bot. Computed from (state, move) without cloning the state.

import { POINTS, RANK, SPADE } from '../../engine/src/cards.ts';
import { takeoverFrom, teamOf, type Move, type State } from '../../engine/src/engine.ts';

export const FEATURES = [
  'cap_cards', 'cap_spades', 'cap_points',
  'steal_cards', 'steal_spades', 'steal_points',
  'cap_opp_build', 'cap_own_build', 'table_cleared', 'late_capture',
  'build_new', 'build_augment', 'takeover',
  'build_cards', 'build_points', 'build_spades', 'build_spare', 'build_safe',
  'discard', 'discard_points', 'discard_spade', 'discard_rank',
  'threat_cards', 'threat_points', 'threat_spades',
  'setup_cards', 'setup_points',
  'top_points', 'top_spade',
  // Four players only (0 otherwise): what the whole team stands to lose or to collect before I play again.
  'last_cards', 'last_points', 'last_spades',
  'mate_cards', 'mate_points', 'mate_spades',
  'risk_cards', 'risk_points', 'raise_points',
  'team_top_points', 'team_top_spades',
] as const;

export type FeatureName = (typeof FEATURES)[number];
export const NF = FEATURES.length;
/** The features that can differ from 0 with this number of players: the team's come last. */
export const activeFeatures = (players: number): number => (players === 4 ? NF : FEATURES.indexOf('last_cards'));
const F: Record<string, number> = {};
FEATURES.forEach((n, i) => (F[n] = i));

/** Hand-set default weights. */
export const DEFAULT_WEIGHTS: Record<FeatureName, number> = {
  cap_cards: 1.0, cap_spades: 0.6, cap_points: 2.5,
  steal_cards: 1.4, steal_spades: 0.8, steal_points: 3.0,
  cap_opp_build: 0.5, cap_own_build: 0.2, table_cleared: 0.3, late_capture: 0.5,
  build_new: 0.2, build_augment: 0.3, takeover: 0.4,
  build_cards: 0.7, build_points: 1.6, build_spades: 0.4, build_spare: 0.3, build_safe: 0.5,
  discard: 0, discard_points: -2.5, discard_spade: -0.5, discard_rank: 0.2,
  threat_cards: -0.8, threat_points: -2.2, threat_spades: -0.5,
  setup_cards: 0.25, setup_points: 0.6,
  top_points: -0.8, top_spade: -0.3,
  last_cards: 0, last_points: 0, last_spades: 0,
  mate_cards: 0, mate_points: 0, mate_spades: 0,
  risk_cards: 0, risk_points: 0, raise_points: 0,
  team_top_points: 0, team_top_spades: 0,
};

export function weightsToArray(w: Partial<Record<string, number>>): Float64Array {
  const a = new Float64Array(NF);
  FEATURES.forEach((n, i) => (a[i] = w[n] ?? 0));
  return a;
}

export function weightsToObject(a: ArrayLike<number>): Record<string, number> {
  const o: Record<string, number> = {};
  FEATURES.forEach((n, i) => (o[n] = Math.round(a[i] * 1e6) / 1e6));
  return o;
}

export const DEFAULT_ARRAY = weightsToArray(DEFAULT_WEIGHTS);

/** Per-decision context: P(opponent holds at least one card of rank t), from the unseen cards. */
export interface Ctx {
  seat: number;
  p: Float64Array;
  /** Four players: the same for the player before me, for my partner, and for either opponent. */
  team?: { last: Float64Array; mate: Float64Array; either: Float64Array };
}

export function makeCtx(s: State, seat: number): Ctx {
  const seen = new Uint8Array(40);
  for (const c of s.hands[seat]) seen[c] = 1;
  for (const c of s.loose) seen[c] = 1;
  for (const b of s.builds) for (const c of b.cards) seen[c] = 1;
  for (const pile of s.piles) for (const c of pile) seen[c] = 1;
  const k = new Int32Array(11);
  let U = 0;
  for (let c = 0; c < 40; c++) {
    if (!seen[c]) {
      k[RANK[c]]++;
      U++;
    }
  }
  // The threat comes from the next player, an opponent in every mode.
  const p = holds(k, U, s.hands[(seat + 1) % s.hands.length].length);
  if (s.hands.length !== 4) return { seat, p };
  const [next, mate, last] = [1, 2, 3].map((d) => s.hands[(seat + d) % 4].length);
  // A build's owner keeps a card of its value: the partner's is not in an opponent's hand, nor the reverse.
  const theirs = k.slice(), ours = k.slice();
  let away = 0, kept = 0;
  for (const b of s.builds) {
    if (b.owner === (seat + 2) % 4 && k[b.value]) {
      theirs[b.value]--;
      away++;
    } else if (b.owner !== seat && b.owner !== (seat + 2) % 4 && k[b.value]) {
      ours[b.value]--;
      kept++;
    }
  }
  return {
    seat, p,
    team: { last: holds(theirs, U - away, last), mate: holds(ours, U - kept, mate), either: holds(theirs, U - away, next + last) },
  };
}

/** For each value, the chance that h of the U unseen cards hold at least one of it, k[t] being unseen. */
function holds(k: Int32Array, U: number, h: number): Float64Array {
  const p = new Float64Array(11);
  for (let t = 1; t <= 10; t++) {
    if (k[t] <= 0 || h === 0) continue;
    // Every unseen card is in that hand. An empty stock is not enough with three or four players.
    if (h >= U) {
      p[t] = 1;
      continue;
    }
    let q = 1;
    for (let i = 0; i < h; i++) q *= Math.max(0, U - k[t] - i) / (U - i);
    p[t] = 1 - q;
  }
  return p;
}

/**
 * Four players: chance that an opponent can capture the partner's build of value v, from what `seat` knows. The
 * partner holds one card of that value; the others not seen may be in any hidden hand. 0 when all four are placed.
 */
export function partnerBuildRisk(s: State, seat: number, partner: number, v: number): number {
  let free = 3; // four cards of the value, one of them in the partner's hand
  const count = (cards: number[]): void => {
    for (const c of cards) if (RANK[c] === v) free--;
  };
  count(s.hands[seat]);
  count(s.loose);
  for (const b of s.builds) count(b.cards);
  for (const pile of s.piles) count(pile);
  let theirs = 0, hidden = s.stock.length - 1;
  for (let q = 0; q < s.hands.length; q++) {
    if (q === seat) continue;
    hidden += s.hands[q].length;
    if (q !== partner) theirs += s.hands[q].length;
  }
  if (free <= 0 || theirs === 0 || hidden <= 0) return 0;
  return 1 - Math.max(0, 1 - theirs / hidden) ** free;
}

interface LightBuild {
  value: number;
  owner: number;
  cards: number[];
  sets: number;
}

function conv(a: number, b: number): number {
  let r = 0;
  for (let i = 0; i <= 10; i++) if ((a >> i) & 1) r |= b << i;
  return r & 0x7ff;
}

// Scratch buffers (single-threaded per worker).
const GC = new Float64Array(11);
const GP = new Float64Array(11);
const GS = new Float64Array(11);
const HAS = new Uint8Array(11);
const BV = new Int8Array(11); // owner+1 of the build of value t, 0 if none
const PRE = new Int32Array(32);
const SUF = new Int32Array(32);
const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * For each value t: cards/points/spades a t-card would take from this table
 * (union of all loose subsets summing to t, plus the t-build). Returns the reachable-sum bitset.
 */
function tableGains(loose: number[], builds: LightBuild[]): number {
  GC.fill(0);
  GP.fill(0);
  GS.fill(0);
  HAS.fill(0);
  BV.fill(0);
  const n = Math.min(loose.length, 30);
  PRE[0] = 1;
  for (let j = 0; j < n; j++) PRE[j + 1] = PRE[j] | ((PRE[j] << RANK[loose[j]]) & 0x7ff);
  SUF[n] = 1;
  for (let j = n - 1; j >= 0; j--) SUF[j] = SUF[j + 1] | ((SUF[j + 1] << RANK[loose[j]]) & 0x7ff);
  for (let j = 0; j < n; j++) {
    const c = loose[j];
    const r = RANK[c];
    HAS[r] = 1;
    const o = conv(PRE[j], SUF[j + 1]);
    for (let t = r; t <= 10; t++) {
      if ((o >> (t - r)) & 1) {
        GC[t]++;
        GP[t] += POINTS[c];
        GS[t] += SPADE[c];
      }
    }
  }
  for (const b of builds) {
    BV[b.value] = b.owner + 1;
    for (const c of b.cards) {
      GC[b.value]++;
      GP[b.value] += POINTS[c];
      GS[b.value] += SPADE[c];
    }
  }
  return PRE[n];
}

/** Fill `out` with the features of move m in state s (s.toMove is the mover). */
export function features(s: State, m: Move, ctx: Ctx | null, out: Float64Array): void {
  out.fill(0);
  const me = s.toMove;
  const opp = (me + 1) % s.hands.length; // the next player, always an opponent
  const myTeam = teamOf(s, me);
  const r = RANK[m.card];

  // --- resulting builds and loose cards
  const builds: LightBuild[] = [];
  let own: LightBuild | undefined;
  let toPartner: number[] | undefined;
  for (const b of s.builds) {
    const lb = { value: b.value, owner: b.owner, cards: b.cards, sets: b.sets };
    if (b.owner === me) own = lb;
    builds.push(lb);
  }
  let loose = s.loose;
  if (m.pre.length || m.preSteals.length) {
    loose = loose.filter((c) => !m.pre.includes(c));
    const joined = m.pre.concat(m.preSteals);
    if (own) {
      own.cards = own.cards.concat(joined);
      own.sets += m.preSets;
    } else {
      own = { value: m.preValue, owner: me, cards: joined, sets: m.preSets };
      builds.push(own);
    }
    for (const c of m.preSteals) {
      out[F.steal_cards]++;
      out[F.steal_spades] += SPADE[c];
      out[F.steal_points] += POINTS[c];
    }
  }
  if (m.take.length) loose = loose.filter((c) => !m.take.includes(c));
  const myPile = s.piles[me];
  let myTop = myPile.length ? myPile[myPile.length - 1] : -1;

  if (m.type === 'capture') {
    let cards = 1, spades = SPADE[m.card], points = POINTS[m.card];
    let lowest = m.card;
    const consider = (c: number): void => {
      if (RANK[c] < RANK[lowest] || (RANK[c] === RANK[lowest] && POINTS[c] * 2 + SPADE[c] < POINTS[lowest] * 2 + SPADE[lowest])) lowest = c;
    };
    for (const c of m.take) {
      cards++;
      spades += SPADE[c];
      points += POINTS[c];
      consider(c);
    }
    for (let i = 0; i < builds.length; i++) {
      const b = builds[i];
      if (b.value !== m.value) continue;
      // The partner's build comes to the team anyway: taking it only gains what an opponent could have captured.
      const partners = b.owner !== me && teamOf(s, b.owner) === myTeam;
      const share = partners ? partnerBuildRisk(s, me, b.owner, b.value) : 1;
      for (const c of b.cards) {
        cards += share;
        spades += share * SPADE[c];
        points += share * POINTS[c];
        consider(c);
      }
      if (b.owner === me) {
        out[F.cap_own_build] = 1;
        own = undefined;
      } else if (!partners) out[F.cap_opp_build] = 1;
      builds.splice(i, 1);
      break;
    }
    let sc = 0, ss = 0, sp = 0;
    for (const c of m.steals) {
      sc++;
      ss += SPADE[c];
      sp += POINTS[c];
      consider(c);
    }
    out[F.cap_cards] = cards;
    out[F.cap_spades] = spades;
    out[F.cap_points] = points;
    out[F.steal_cards] += sc;
    out[F.steal_spades] += ss;
    out[F.steal_points] += sp;
    if (loose.length === 0) out[F.table_cleared] = 1;
    if (s.deal >= 2) out[F.late_capture] = 1 / s.hands[me].length;
    myTop = s.rules.pileKeepsOrder ? m.card : lowest;
  } else if (m.type === 'build') {
    const added = [m.card, ...m.take, ...m.steals];
    const pb = builds.findIndex((b) => b.owner !== me && b.value === m.value && teamOf(s, b.owner) === myTeam);
    if (pb >= 0) {
      // Four players: sets added to the partner's build, which stays the partner's.
      const b = builds[pb];
      toPartner = added;
      builds[pb] = { value: b.value, owner: b.owner, cards: b.cards.concat(added), sets: b.sets + m.sets };
      out[F.build_augment] = 1;
    } else if (own) {
      own.cards = own.cards.concat(added);
      own.sets += m.sets;
      out[F.build_augment] = 1;
    } else {
      own = { value: m.value, owner: me, cards: added, sets: m.sets };
      builds.push(own);
      out[F.build_new] = 1;
    }
    for (const c of m.steals) {
      out[F.steal_cards]++;
      out[F.steal_spades] += SPADE[c];
      out[F.steal_points] += POINTS[c];
    }
  } else if (m.type === 'takeover') {
    out[F.takeover] = 1;
    const old = takeoverFrom(m);
    const idx = builds.findIndex((b) => teamOf(s, b.owner) !== myTeam && b.value === old);
    const t = builds[idx];
    const nb: LightBuild = { value: m.value, owner: me, cards: t.cards.concat([m.card], m.take, m.steals), sets: t.sets + m.sets };
    for (const c of m.steals) {
      out[F.steal_cards]++;
      out[F.steal_spades] += SPADE[c];
      out[F.steal_points] += POINTS[c];
    }
    builds[idx] = nb;
    const join = builds.find((b) => b !== nb && b.value === m.value && teamOf(s, b.owner) === myTeam);
    if (join) {
      nb.cards = nb.cards.concat(join.cards);
      nb.sets += join.sets;
      nb.owner = join.owner;
      builds.splice(builds.indexOf(join), 1);
    }
    if (!join || join === own) own = nb;
  } else {
    out[F.discard] = 1;
    out[F.discard_points] = POINTS[m.card];
    out[F.discard_spade] = SPADE[m.card];
    out[F.discard_rank] = r / 10;
    loose = loose.concat([m.card]);
  }

  // --- my build after the move
  if (own) {
    let pts = 0, sp = 0;
    for (const c of own.cards) {
      pts += POINTS[c];
      sp += SPADE[c];
    }
    out[F.build_cards] = own.cards.length;
    out[F.build_points] = pts;
    out[F.build_spades] = sp;
    let spare = -1;
    let skipped = false;
    for (const c of s.hands[me]) {
      if (c === m.card && !skipped) {
        skipped = true;
        continue;
      }
      if (RANK[c] === own.value) spare++;
    }
    out[F.build_spare] = Math.max(0, spare);
    if (own.sets >= 2 || own.value === 10) out[F.build_safe] = 1;
  }

  if (toPartner) for (const c of toPartner) {
    out[F.build_cards]++;
    out[F.build_points] += POINTS[c];
    out[F.build_spades] += SPADE[c];
  }
  if (myTop >= 0) {
    out[F.top_points] = POINTS[myTop];
    out[F.top_spade] = SPADE[myTop];
  }

  if (!ctx) return;

  // --- THREAT: expected best capture of the opponent next turn
  const reach = tableGains(loose, builds);
  const val = (t: number): number => GC[t] + 3 * GP[t] + GS[t];
  const tc = new Float64Array(11), tp = new Float64Array(11), ts = new Float64Array(11);
  for (let t = 1; t <= 10; t++) {
    tc[t] = GC[t];
    tp[t] = GP[t];
    ts[t] = GS[t];
    if (myTop >= 0) {
      const rt = RANK[myTop];
      const base = BV[t] !== 0 || HAS[t] === 1 || s.rules.directSteal;
      // The opponent may steal my top card into a capture of value t that has a base.
      if (base && (rt === t || (rt < t && (reach >> (t - rt)) & 1))) {
        tc[t]++;
        tp[t] += POINTS[myTop];
        ts[t] += SPADE[myTop];
      }
    }
  }
  // Ties by value: ORDER keeps the order of the previous call, which must not show in the result.
  ORDER.sort((a, b) => tc[b] + 3 * tp[b] + ts[b] - (tc[a] + 3 * tp[a] + ts[a]) || a - b);
  let remaining = 1, ec = 0, ep = 0, es = 0;
  for (const t of ORDER) {
    if (tc[t] === 0) continue;
    const p = BV[t] === opp + 1 ? 1 : ctx.p[t];
    if (p <= 0) continue;
    const w = remaining * p;
    ec += w * tc[t];
    ep += w * tp[t];
    es += w * ts[t];
    remaining *= 1 - p;
    if (remaining <= 1e-6) break;
  }
  out[F.threat_cards] = ec;
  out[F.threat_points] = ep;
  out[F.threat_spades] = es;
  if (ctx.team) teamFeatures(s, me, ctx.team, builds, myTop, reach, out);

  // --- SETUP: my own best capture next turn on the resulting table
  let best = 0, bc = 0, bp = 0;
  let skipped = false;
  for (const c of s.hands[me]) {
    if (c === m.card && !skipped) {
      skipped = true;
      continue;
    }
    const t = RANK[c];
    const v = val(t);
    if (v > best) {
      best = v;
      bc = GC[t];
      bp = GP[t];
    }
  }
  out[F.setup_cards] = bc;
  out[F.setup_points] = bp;
}

/** Expected capture of the player `who` from the current table gains (GC, GP, GS), added to `out` from index `at`. */
function expected(p: Float64Array, who: number, out: Float64Array, at: number): void {
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].sort((a, b) => GC[b] + 3 * GP[b] + GS[b] - (GC[a] + 3 * GP[a] + GS[a]) || a - b);
  let remaining = 1;
  for (const t of order) {
    if (GC[t] === 0) continue;
    const w = remaining * (BV[t] === who + 1 ? 1 : p[t]);
    out[at] += w * GC[t];
    out[at + 1] += w * GP[t];
    out[at + 2] += w * GS[t];
    remaining *= BV[t] === who + 1 ? 0 : 1 - p[t];
    if (remaining <= 1e-6) break;
  }
}

/** Four players: captures within reach of the last opponent and of my partner, and what our builds and pile tops risk. */
function teamFeatures(s: State, me: number, p: NonNullable<Ctx['team']>, builds: LightBuild[], myTop: number, reach: number, out: Float64Array): void {
  const mate = (me + 2) % 4;
  expected(p.last, (me + 3) % 4, out, F.last_cards);
  expected(p.mate, mate, out, F.mate_cards);
  for (const b of builds) {
    if (b.owner !== me && b.owner !== mate) continue;
    let pts = 0;
    for (const c of b.cards) pts += POINTS[c];
    out[F.risk_cards] += p.either[b.value] * b.cards.length;
    out[F.risk_points] += p.either[b.value] * pts;
    if (b.sets < 2 && b.value < 10) out[F.raise_points] += pts;
  }
  // A pile top is in danger when a value an opponent may hold has a base on the table that the top can join.
  const pile = s.piles[mate];
  for (const top of [myTop, pile.length ? pile[pile.length - 1] : -1]) {
    if (top < 0) continue;
    const r = RANK[top];
    let danger = 0;
    for (let t = r; t <= 10; t++) {
      const base = BV[t] !== 0 || HAS[t] === 1 || s.rules.directSteal;
      if (base && (r === t || (reach >> (t - r)) & 1)) danger = Math.max(danger, p.either[t]);
    }
    out[F.team_top_points] += danger * POINTS[top];
    out[F.team_top_spades] += danger * SPADE[top];
  }
}

export function dot(w: ArrayLike<number>, f: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < f.length; i++) s += w[i] * f[i];
  return s;
}
