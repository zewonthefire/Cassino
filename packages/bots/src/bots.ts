// Bots. A bot only ever receives a determinized view of the game (see match.ts), never the real state.

import { POINTS, RANK, SPADE } from '../../engine/src/cards.ts';
import { apply, clone, determinize, legalMoves, score, teamOf } from '../../engine/src/engine.ts';
import type { Move, State } from '../../engine/src/engine.ts';
import { DEFAULT_ARRAY, NF, dot, features, makeCtx, partnerBuildRisk } from './features.ts';
import { encodingFor } from './encoding.ts';
import type { Encoding } from './encoding.ts';
import { NetEvaluator } from './net.ts';
import type { Net } from './net.ts';
import { careful, choice, obey, shortlist } from './orders.ts';
import type { Said } from './orders.ts';
import { Rng, mix } from '../../engine/src/rng.ts';

export interface Bot {
  name: string;
  /** `said`: what a player asked of its partner aloud (four players). The partner follows, the opponents take it into account. */
  choose(view: State, seat: number, rng: Rng, said?: Said): Move;
}

/** A bot specification: "name:key=val,key=val", or the same with inline weights. */
export interface BotSpec {
  name: string;
  opts: Record<string, string>;
  weights?: number[];
  /** Value network of the neural bot. */
  net?: Net;
  label?: string;
}

export function parseSpec(text: string): BotSpec {
  const i = text.indexOf(':');
  const name = (i < 0 ? text : text.slice(0, i)).trim();
  const opts: Record<string, string> = {};
  if (i >= 0) {
    for (const kv of text.slice(i + 1).split(',')) {
      if (!kv.trim()) continue;
      const j = kv.indexOf('=');
      if (j < 0) opts[kv.trim()] = '1';
      else opts[kv.slice(0, j).trim()] = kv.slice(j + 1).trim();
    }
  }
  if (!BOT_NAMES.includes(name)) throw new Error(`Bot inconnu : ${name} (${BOT_NAMES.join(', ')})`);
  return { name, opts, label: text };
}

export const BOT_NAMES = ['random', 'rookie', 'casual', 'regular', 'sharp', 'neural'];

export function specLabel(spec: BotSpec): string {
  return spec.label ?? spec.name;
}

export function makeBot(spec: BotSpec): Bot {
  const w = spec.weights ? Float64Array.from(spec.weights) : DEFAULT_ARRAY;
  switch (spec.name) {
    case 'random':
      return new RandomBot();
    case 'rookie':
      return new RookieBot();
    case 'casual':
      return new CasualBot();
    case 'regular':
      return new RegularBot(w, spec.opts.lite === '1' || spec.opts.lite === 'true');
    case 'sharp':
      return new SharpBot(w, Number(spec.opts.worlds ?? 20), Number(spec.opts.top ?? 6));
    case 'neural':
      if (!spec.net) throw new Error('neural : il faut un réseau (neural:net=fichier.json)');
      return new NeuralBot(spec.net, w, {
        worlds: Number(spec.opts.worlds ?? 20),
        top: Number(spec.opts.top ?? 4),
        depth: Number(spec.opts.depth ?? 4),
        nodes: Number(spec.opts.nodes ?? 400),
        look: Number(spec.opts.look ?? 0),
        tree: Number(spec.opts.tree ?? 0),
      });
    default:
      throw new Error(`Bot inconnu : ${spec.name}`);
  }
}

// ---------------------------------------------------------------- simple bots

export class RandomBot implements Bot {
  name = 'random';
  choose(view: State, _seat: number, rng: Rng): Move {
    return rng.pick(legalMoves(view));
  }
}

/** Immediate value of a capture for the casual bot. */
function grabValue(view: State, m: Move): number {
  let v = 0;
  const add = (c: number): void => {
    v += 0.1 + 0.2 * SPADE[c] + POINTS[c];
  };
  add(m.card);
  for (const c of m.take) add(c);
  for (const c of m.steals) add(c);
  for (const b of view.builds) if (b.value === m.value) for (const c of b.cards) add(c);
  return v;
}

function cardValue(c: number): number {
  return 0.1 + 0.2 * SPADE[c] + POINTS[c];
}

export class RookieBot implements Bot {
  name = 'rookie';
  choose(view: State, _seat: number, rng: Rng, said?: Said): Move {
    const moves = leavePartnerBuild(view, careful(view, obey(view, legalMoves(view), said), said), said);
    const captures = moves.filter((m) => m.type === 'capture' && (m.pre.length === 0 && m.preSteals.length === 0));
    const noticed: Move[] = [];
    for (const m of captures) {
      let sumCards = 0;
      for (const c of m.take) if (RANK[c] !== m.value) sumCards++;
      let p = 1;
      if (m.steals.length) p = 0.1;
      else if (sumCards === 2) p = 0.5;
      else if (sumCards > 2) p = 0.1;
      if (p >= 1 || rng.float() < p) noticed.push(m);
    }
    if (noticed.length) {
      let best = noticed[0];
      for (const m of noticed) if (m.take.length + m.steals.length > best.take.length + best.steals.length) best = m;
      return best;
    }
    const discards = moves.filter((m) => m.type === 'discard' && (m.pre.length === 0 && m.preSteals.length === 0));
    if (discards.length) return rng.pick(discards);
    if (captures.length) return rng.pick(captures);
    return rng.pick(moves);
  }
}

export class CasualBot implements Bot {
  name = 'casual';
  choose(view: State, _seat: number, rng: Rng, said?: Said): Move {
    const moves = leavePartnerBuild(view, careful(view, obey(view, legalMoves(view), said), said), said);
    let best: Move | undefined;
    let bestV = -1;
    for (const m of moves) {
      if (m.type !== 'capture' || m.pre.length || m.preSteals.length) continue;
      const v = grabValue(view, m) + rng.float() * 1e-6;
      if (v > bestV) {
        bestV = v;
        best = m;
      }
    }
    if (best) return best;
    let low: Move | undefined;
    let lowV = Infinity;
    for (const m of moves) {
      if (m.type !== 'discard' || m.pre.length || m.preSteals.length) continue;
      const v = cardValue(m.card) + RANK[m.card] * 0.001 + rng.float() * 1e-6;
      if (v < lowV) {
        lowV = v;
        low = m;
      }
    }
    return low ?? rng.pick(moves);
  }
}

// ---------------------------------------------------------------- linear bot

const FBUF = new Float64Array(NF);

/** What "about as good" means when the partner asks to protect the points: on the linear score, and on `outcome`. */
const SLACK_LINEAR = 1;
const SLACK_OUTCOME = 0.1;

/**
 * Four players: leave the partner's build alone when no opponent can capture it or take it over. The partner will
 * collect it, and my card of that value stays useful. Drops those captures, unless there is nothing else to play.
 */
export function leavePartnerBuild(view: State, moves: Move[], said?: Said): Move[] {
  const me = view.toMove;
  if (said?.order === 'take' && teamOf(view, said.by) === teamOf(view, me)) return moves;
  const pb = view.builds.find((b) => b.owner !== me && teamOf(view, b.owner) === teamOf(view, me));
  if (!pb || (pb.sets < 2 && pb.value !== 10) || partnerBuildRisk(view, me, pb.owner, pb.value) > 0) return moves;
  const kept = moves.filter((m) => m.type !== 'capture' || m.value !== pb.value);
  return kept.length ? kept : moves;
}

export class RegularBot implements Bot {
  name = 'regular';
  w: Float64Array;
  lite: boolean;

  constructor(w: Float64Array, lite = false) {
    this.w = w;
    this.lite = lite;
  }

  scoreMoves(view: State, moves: Move[], rng: Rng): number[] {
    const ctx = this.lite ? null : makeCtx(view, view.toMove);
    const out: number[] = [];
    for (const m of moves) {
      features(view, m, ctx, FBUF);
      out.push(dot(this.w, FBUF) + rng.float() * 1e-6);
    }
    return out;
  }

  choose(view: State, _seat: number, rng: Rng, said?: Said): Move {
    const moves = leavePartnerBuild(view, obey(view, legalMoves(view), said), said);
    if (moves.length === 1) return moves[0];
    const sc = this.scoreMoves(view, moves, rng);
    return moves[choice(view, moves, sc, SLACK_LINEAR, said)];
  }
}

// ---------------------------------------------------------------- search bot

/** Win or loss plus a little of the margin, from seat's side: its points minus the best other side's. */
export function outcome(s: State, seat: number): number {
  const p = score(s);
  const mine = teamOf(s, seat);
  let other = -Infinity;
  for (let q = 0; q < p.length; q++) if (teamOf(s, q) !== mine) other = Math.max(other, p[q]);
  const d = p[seat] - other;
  return Math.sign(d) + 0.05 * d;
}

/** Fast playout policy: lite regular argmax, with probability eps a random move. A partner given an order follows it. */
function playout(s: State, w: Float64Array, rng: Rng, eps: number, said?: Said): void {
  while (!s.done) {
    const moves = obey(s, legalMoves(s), said);
    let m: Move;
    if (moves.length === 1) m = moves[0];
    else if (rng.float() < eps) m = moves[rng.int(moves.length)];
    else {
      let best = -Infinity;
      m = moves[0];
      for (const mv of moves) {
        features(s, mv, null, FBUF);
        const v = dot(w, FBUF);
        if (v > best) {
          best = v;
          m = mv;
        }
      }
    }
    apply(s, m);
  }
}

/**
 * Endgame small enough for an exact search, with nothing hidden: the stock is empty, so the unseen cards are the
 * other hands. With three or four players that holds only once a single other player still has cards (otherwise
 * their split is unknown).
 */
function exactEndgame(view: State, seat: number): boolean {
  let left = 0;
  let holders = 0;
  for (let q = 0; q < view.hands.length; q++) {
    left += view.hands[q].length;
    if (q !== seat && view.hands[q].length) holders++;
  }
  return view.stock.length === 0 && left <= 8 && holders <= 1;
}

export class SharpBot implements Bot {
  name = 'sharp';
  regular: RegularBot;
  w: Float64Array;
  worlds: number;
  top: number;
  eps = 0.1;
  nodeLimit = 150000;
  nodes = 0;

  constructor(w: Float64Array, worlds = 20, top = 6) {
    this.w = w;
    this.regular = new RegularBot(w, false);
    this.worlds = worlds;
    this.top = top;
  }

  choose(view: State, seat: number, rng: Rng, said?: Said): Move {
    const moves = obey(view, legalMoves(view), said);
    if (moves.length === 1) return moves[0];
    const sc = this.regular.scoreMoves(view, moves, rng);
    const idx = moves.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);

    if (exactEndgame(view, seat)) {
      this.nodes = 0;
      let best = idx[0];
      let alpha = -Infinity;
      let ok = true;
      for (const i of idx) {
        const c = clone(view);
        apply(c, moves[i]);
        const v = this.search(c, seat, alpha, Infinity);
        if (this.nodes > this.nodeLimit) {
          ok = false;
          break;
        }
        if (v > alpha) {
          alpha = v;
          best = i;
        }
      }
      if (ok) return moves[best];
    }

    const left = new Set(leavePartnerBuild(view, moves, said));
    const cand = shortlist(view, idx.filter((i) => left.has(moves[i])), this.top, (i) => moves[i], said);
    const totals = new Float64Array(cand.length);
    for (let w = 0; w < this.worlds; w++) {
      const world = determinize(view, seat, rng);
      const seed = rng.next();
      for (let k = 0; k < cand.length; k++) {
        const s = clone(world);
        apply(s, moves[cand[k]]);
        playout(s, this.w, new Rng(mix(seed, w)), this.eps, said);
        totals[k] += outcome(s, seat);
      }
    }
    const shown = cand.map((i) => moves[i]);
    return shown[choice(view, shown, totals, SLACK_OUTCOME * this.worlds, said)];
  }

  /** Alpha-beta on the exact endgame, value from `seat`'s point of view. */
  search(s: State, seat: number, alpha: number, beta: number): number {
    if (s.done) return outcome(s, seat);
    if (++this.nodes > this.nodeLimit) return 0;
    const moves = legalMoves(s);
    const maxing = teamOf(s, s.toMove) === teamOf(s, seat);
    // Order by the lite heuristic to help pruning.
    const keyed = moves.map((m) => {
      features(s, m, null, FBUF);
      return { m, v: dot(this.w, FBUF) };
    });
    keyed.sort((a, b) => b.v - a.v);
    if (maxing) {
      let v = -Infinity;
      for (const { m } of keyed) {
        const c = clone(s);
        apply(c, m);
        v = Math.max(v, this.search(c, seat, alpha, beta));
        alpha = Math.max(alpha, v);
        if (alpha >= beta) break;
      }
      return v;
    }
    let v = Infinity;
    for (const { m } of keyed) {
      const c = clone(s);
      apply(c, m);
      v = Math.min(v, this.search(c, seat, alpha, beta));
      beta = Math.min(beta, v);
      if (alpha >= beta) break;
    }
    return v;
  }
}

// ---------------------------------------------------------------- neural bot (the game's Master level)

export interface NeuralOptions {
  /** Sampled worlds per decision while something is hidden. */
  worlds: number;
  /** Candidate moves kept after the regular bot's ranking. */
  top: number;
  /** Second deal of two players: moves looked ahead, the candidate included. */
  depth: number;
  /** Second deal of two players: positions visited at most per decision. */
  nodes: number;
  /**
   * While something is hidden: moves imagined after the candidate, in turn order, before the network judges the
   * position. With three or four players, a multiple of the number of players (the network only knows positions
   * seen by the seat that has just moved). 0 = judge the candidate's own position.
   */
  look: number;
  /**
   * Second deal of two players: with a number above 0, a search that keeps its tree from one depth to the next, with
   * at most this many positions judged by the network per decision. It replaces `depth` and `nodes`.
   */
  tree: number;
}

/** Looking ahead: candidates examined further, and moves weighed at each imagined turn. */
const FINALISTS = 3;
const REPLIES = 3;

/** A position of the kept search tree. `v` is its value for the bot as of the last visit, exact or a bound. */
interface TreeNode {
  m: Move;
  v: number;
  /** Not judged yet: `v` means nothing. */
  fresh: boolean;
  done: boolean;
  /** The network's own judgement of the position. */
  leaf: number;
  s: State | null;
  kids: TreeNode[] | null;
}

const freshNode = (m: Move): TreeNode => ({ m, v: 0, leaf: 0, fresh: true, done: false, s: null, kids: null });

/**
 * Sharp with its playouts replaced by a value network. While something is hidden, each candidate is scored by the
 * network on the position it leads to, averaged over sampled worlds. Second deal of two players: the stock is
 * empty, so the unseen cards are the opponent's hand; alpha-beta a few moves deep with the network at the leaves,
 * then sharp's exact search from 8 cards. With three or four players the split of the unseen cards stays unknown
 * until one other hand is left, and only then is the search exact.
 *
 * With `look`, the best candidates are examined further: in each sampled world the next players, then the bot, play
 * the move the network likes best for them, and the network judges the position reached. Everything is played in
 * the sampled worlds, so nothing hidden is read.
 */
export class NeuralBot implements Bot {
  name = 'neural';
  o: NeuralOptions;
  w: Float64Array;
  regular: RegularBot;
  exact: SharpBot;
  net: NetEvaluator;
  visited = 0;
  private e: Encoding;
  private x: Float32Array;

  constructor(net: Net, w: Float64Array, o: NeuralOptions) {
    this.net = new NetEvaluator(net);
    this.e = encodingFor(net.players);
    this.x = new Float32Array(this.e.ninputs);
    this.w = w;
    this.o = o;
    if (net.players > 2 && o.look % net.players !== 0) throw new Error(`neural : look doit être un multiple de ${net.players} avec ${net.players} joueurs (pas ${o.look})`);
    this.regular = new RegularBot(w, false);
    this.exact = new SharpBot(w);
  }

  /** Expected outcome of the position for `seat`; with three or four players, only for the seat that has just moved. */
  value(s: State, seat: number): number {
    if (s.done) return outcome(s, seat);
    if (this.e.players > 2 && s.toMove !== (seat + 1) % this.e.players) throw new Error('neural : position vue par un autre siège que celui qui vient de jouer');
    this.e.encode(s, seat, this.x);
    return this.net.forward(this.x);
  }

  choose(view: State, seat: number, rng: Rng, said?: Said): Move {
    if (view.hands.length !== this.e.players) throw new Error(`neural : réseau entraîné à ${this.e.players} joueurs, la partie en a ${view.hands.length}`);
    const moves = obey(view, legalMoves(view), said);
    if (moves.length === 1) return moves[0];
    const sc = this.regular.scoreMoves(view, moves, rng);
    const ranked = moves.map((_, i) => i).sort((a, b) => sc[b] - sc[a]).map((i) => moves[i]);
    const cand = shortlist(view, leavePartnerBuild(view, ranked, said), Math.max(1, this.o.top), (m) => m, said);

    const exact = exactEndgame(view, seat) ? this.solve(view, seat, ranked) : null;
    if (exact) return exact;
    if (this.e.players === 2 && view.stock.length === 0) return this.o.tree ? this.grow(view, seat, ranked) : this.lookahead(view, seat, cand);

    const worlds: State[] = [];
    for (let w = 0; w < this.o.worlds; w++) worlds.push(determinize(view, seat, rng));
    const totals = new Float64Array(cand.length);
    const after = worlds.map((world) => cand.map((m, k) => {
      const s = clone(world);
      apply(s, m);
      totals[k] += this.value(s, seat);
      return s;
    }));
    const byValue = cand.map((_, k) => k).sort((a, b) => totals[b] - totals[a] || a - b);
    if (!this.o.look) return cand[choice(view, cand, totals, SLACK_OUTCOME * worlds.length, said)];

    const finalists = byValue.slice(0, FINALISTS);
    const deep = new Float64Array(cand.length);
    for (const states of after) {
      for (const k of finalists) {
        const s = states[k];
        for (let d = 0; d < this.o.look && !s.done; d++) this.imagine(s, rng, said);
        deep[k] += this.value(s, seat);
      }
    }
    finalists.sort((a, b) => deep[b] - deep[a] || totals[b] - totals[a] || a - b);
    const shown = finalists.map((k) => cand[k]);
    return shown[choice(view, shown, finalists.map((k) => deep[k]), SLACK_OUTCOME * worlds.length, said)];
  }

  /** Play the move that the network likes best for the seat to move, among the regular bot's first choices. */
  private imagine(s: State, rng: Rng, said?: Said): void {
    const seat = s.toMove;
    const moves = obey(s, legalMoves(s), said);
    let best = moves[0];
    if (moves.length > 1) {
      const sc = this.regular.scoreMoves(s, moves, rng);
      const idx = moves.map((_, i) => i).sort((a, b) => sc[b] - sc[a]).slice(0, REPLIES);
      let top = -Infinity;
      for (const i of idx) {
        const c = clone(s);
        apply(c, moves[i]);
        const v = this.value(c, seat);
        if (v > top) {
          top = v;
          best = moves[i];
        }
      }
    }
    apply(s, best);
  }

  /** Exact endgame, as sharp does it; null when it is too large. */
  private solve(view: State, seat: number, ranked: Move[]): Move | null {
    this.exact.nodes = 0;
    let best = ranked[0];
    let alpha = -Infinity;
    for (const m of ranked) {
      const c = clone(view);
      apply(c, m);
      const v = this.exact.search(c, seat, alpha, Infinity);
      if (this.exact.nodes > this.exact.nodeLimit) return null;
      if (v > alpha) {
        alpha = v;
        best = m;
      }
    }
    return best;
  }

  /** Iterative deepening; the answer is that of the deepest search finished within the budget. */
  private lookahead(view: State, seat: number, cand: Move[]): Move {
    this.visited = 0;
    let best = cand[0];
    for (let d = 0; d < Math.max(1, this.o.depth); d++) {
      let alpha = -Infinity;
      let top = best;
      for (const m of [best, ...cand.filter((c) => c !== best)]) {
        const c = clone(view);
        apply(c, m);
        const v = this.search(c, seat, d, alpha, Infinity);
        // The first pass always finishes: one evaluation per candidate.
        if (d > 0 && this.visited > this.o.nodes) return best;
        if (v > alpha) {
          alpha = v;
          top = m;
        }
      }
      best = top;
    }
    return best;
  }

  /**
   * Same search as `lookahead`, one move deeper at each pass, but positions, their moves and the network's judgements
   * are kept between passes, and each pass tries first the moves that looked best in the one before.
   */
  grow(view: State, seat: number, ranked: Move[]): Move {
    this.visited = 0;
    const kids = ranked.map((m) => freshNode(m));
    let best = kids[0];
    const depthMax = view.hands[0].length + view.hands[1].length;
    for (let d = 0; d < depthMax && this.visited <= this.o.tree; d++) {
      let alpha = -Infinity;
      let top = best;
      for (const k of kids) {
        const v = this.visit(view, k, seat, d, alpha, Infinity);
        if (this.visited > this.o.tree) break; // the moves already compared at this depth still count
        if (v > alpha) {
          alpha = v;
          top = k;
        }
      }
      best = top;
      kids.sort((a, b) => (a === best ? -1 : b === best ? 1 : b.v - a.v));
    }
    return best.m;
  }

  private visit(parent: State, n: TreeNode, seat: number, depth: number, alpha: number, beta: number): number {
    if (n.done) return n.v;
    if (n.fresh || (depth > 0 && !n.s)) {
      const s = clone(parent);
      apply(s, n.m);
      if (n.fresh) {
        this.visited++;
        n.fresh = false;
        n.done = s.done;
        n.v = n.leaf = this.value(s, seat);
        if (depth === 0 || n.done || this.visited > this.o.tree) return n.v;
      }
      n.s = s;
    }
    if (depth === 0) return n.leaf;
    const s = n.s!;
    const mine = s.toMove === seat;
    if (!n.kids) {
      n.kids = legalMoves(s).map((m) => {
        features(s, m, null, FBUF);
        const k = freshNode(m);
        k.v = dot(this.w, FBUF);
        return k;
      });
      n.kids.sort((a, b) => b.v - a.v);
    }
    let best = mine ? -Infinity : Infinity;
    for (const k of n.kids) {
      const v = this.visit(s, k, seat, depth - 1, alpha, beta);
      if (this.visited > this.o.tree) return 0;
      if (mine) alpha = Math.max(alpha, (best = Math.max(best, v)));
      else beta = Math.min(beta, (best = Math.min(best, v)));
      if (alpha >= beta) break;
    }
    // Moves skipped by the cut stay behind the ones just looked at.
    n.kids.sort((a, b) => (a.fresh || b.fresh ? Number(a.fresh) - Number(b.fresh) : mine ? b.v - a.v : a.v - b.v));
    n.v = best;
    return best;
  }

  private search(s: State, seat: number, depth: number, alpha: number, beta: number): number {
    this.visited++;
    if (depth === 0 || s.done) return this.value(s, seat);
    if (this.visited > this.o.nodes) return 0; // out of budget: this pass is thrown away
    const sign = s.toMove === seat ? 1 : -1;
    // Order by the lite heuristic to help pruning.
    const keyed = legalMoves(s).map((m) => {
      features(s, m, null, FBUF);
      return { m, v: dot(this.w, FBUF) };
    });
    keyed.sort((a, b) => b.v - a.v);
    let best = -Infinity; // from the mover's side
    for (const { m } of keyed) {
      const c = clone(s);
      apply(c, m);
      const v = this.search(c, seat, depth - 1, alpha, beta);
      if (this.visited > this.o.nodes) return 0;
      best = Math.max(best, sign * v);
      if (sign > 0) alpha = Math.max(alpha, v);
      else beta = Math.min(beta, v);
      if (alpha >= beta) break;
    }
    return sign * best;
  }
}
