// Bots. A bot only ever receives a determinized view of the game (see match.ts), never the real state.

import { POINTS, RANK, SPADE } from '../../engine/src/cards.ts';
import { apply, clone, determinize, legalMoves, score, teamOf } from '../../engine/src/engine.ts';
import type { Move, State } from '../../engine/src/engine.ts';
import { DEFAULT_ARRAY, NF, dot, features, makeCtx } from './features.ts';
import { Rng, mix } from '../../engine/src/rng.ts';

export interface Bot {
  name: string;
  choose(view: State, seat: number, rng: Rng): Move;
}

/** A bot specification: "name:key=val,key=val", or the same with inline weights. */
export interface BotSpec {
  name: string;
  opts: Record<string, string>;
  weights?: number[];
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

export const BOT_NAMES = ['random', 'rookie', 'casual', 'regular', 'sharp'];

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
  choose(view: State, _seat: number, rng: Rng): Move {
    const moves = legalMoves(view);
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
  choose(view: State, _seat: number, rng: Rng): Move {
    const moves = legalMoves(view);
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

  choose(view: State, _seat: number, rng: Rng): Move {
    const moves = legalMoves(view);
    if (moves.length === 1) return moves[0];
    const sc = this.scoreMoves(view, moves, rng);
    let bi = 0;
    for (let i = 1; i < sc.length; i++) if (sc[i] > sc[bi]) bi = i;
    return moves[bi];
  }
}

// ---------------------------------------------------------------- search bot

/** Win or loss plus a little of the margin, from seat's side: its points minus the best other side's. */
function outcome(s: State, seat: number): number {
  const p = score(s);
  const mine = teamOf(s, seat);
  let other = -Infinity;
  for (let q = 0; q < p.length; q++) if (teamOf(s, q) !== mine) other = Math.max(other, p[q]);
  const d = p[seat] - other;
  return Math.sign(d) + 0.05 * d;
}

/** Fast playout policy: lite regular argmax, with probability eps a random move. */
function playout(s: State, w: Float64Array, rng: Rng, eps: number): void {
  while (!s.done) {
    const moves = legalMoves(s);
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

  choose(view: State, seat: number, rng: Rng): Move {
    const moves = legalMoves(view);
    if (moves.length === 1) return moves[0];
    const sc = this.regular.scoreMoves(view, moves, rng);
    const idx = moves.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);

    // Endgame: perfect information in the last deal (stock empty), exact search. With three or four players
    // that holds only once a single other player still has cards (otherwise their split is unknown).
    let left = 0;
    let holders = 0;
    for (let q = 0; q < view.hands.length; q++) {
      left += view.hands[q].length;
      if (q !== seat && view.hands[q].length) holders++;
    }
    if (view.stock.length === 0 && left <= 8 && holders <= 1) {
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

    const cand = idx.slice(0, Math.min(this.top, idx.length));
    const totals = new Float64Array(cand.length);
    for (let w = 0; w < this.worlds; w++) {
      const world = determinize(view, seat, rng);
      const seed = rng.next();
      for (let k = 0; k < cand.length; k++) {
        const s = clone(world);
        apply(s, moves[cand[k]]);
        playout(s, this.w, new Rng(mix(seed, w)), this.eps);
        totals[k] += outcome(s, seat);
      }
    }
    let bk = 0;
    for (let k = 1; k < cand.length; k++) if (totals[k] > totals[bk]) bk = k;
    return moves[cand[bk]];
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
