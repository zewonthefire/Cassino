// Position encodings for the value network: version 1 for two players, version 2 for three and four.
//
// A position is seen from one seat ("me"). Every hidden card has a place: during training the state is the real
// one, during play it is a sampled world (determinize), so the bot never reads a card it could not know.
// The order of the stock is not encoded.
//
// Change anything here = bump the version of that encoding: shards and networks carry it with the number of players,
// and are refused when either differs.

import { CLASS, POINTS, SPADE } from '../../engine/src/cards.ts';
import { teamOf } from '../../engine/src/engine.ts';
import type { State } from '../../engine/src/engine.ts';

export type Players = 2 | 3 | 4;

/** One position encoding and its training record. */
export interface Encoding extends RecordOffsets {
  version: number;
  players: Players;
  /** Blocks of 40 card inputs at the start of the encoding. */
  locations: readonly string[];
  /** Number of 0/1 inputs, then small integers stored as bytes and divided by `scale` as network inputs. */
  nbits: number;
  scalars: readonly { name: string; scale: number }[];
  /** Network input size. */
  ninputs: number;
  /** Plies of a whole game. */
  plies: number;
  /** Fill `out` (length ninputs) with the position seen from seat `me`. */
  encode(s: State, me: number, out: Float32Array): void;
}

// ---------------------------------------------------------------- version 1: two players

export const ENCODING_VERSION = 1;

/** Per-card locations, 40 inputs each. */
export const LOCATIONS = ['my_hand', 'opp_hand', 'loose', 'my_build', 'opp_build', 'my_pile', 'opp_pile', 'stock'] as const;

const NCLASS = 21; // CLASS runs 1..21: plain ranks, spades, 10 of diamonds
const TOPS = LOCATIONS.length * 40; // my top, opp top, my second, opp second (one-hot card class)
const BUILD_VALUE = TOPS + 4 * NCLASS; // my build value 1..10, opp build value 1..10
const LOCKED = BUILD_VALUE + 20; // my build has 2+ sets, opp build has 2+ sets
const DEAL2 = LOCKED + 2;
const MY_TURN = DEAL2 + 1;
const LAST_CAPTURER = MY_TURN + 1; // me, opponent
/** Number of 0/1 inputs. */
export const NBITS = LAST_CAPTURER + 2;

/** Small integers, stored as bytes and divided by `scale` as network inputs. */
export const SCALARS = [
  { name: 'my_build_sets', scale: 4 },
  { name: 'opp_build_sets', scale: 4 },
  { name: 'my_points', scale: 7 },
  { name: 'opp_points', scale: 7 },
  { name: 'my_cards', scale: 40 },
  { name: 'opp_cards', scale: 40 },
  { name: 'my_spades', scale: 10 },
  { name: 'opp_spades', scale: 10 },
  { name: 'my_hand_size', scale: 10 },
  { name: 'opp_hand_size', scale: 10 },
] as const;

/** Network input size. */
export const NINPUTS = NBITS + SCALARS.length;

/** Fill `out` (length NINPUTS) with the position seen from seat `me`. */
export function encode(s: State, me: number, out: Float32Array): void {
  if (s.hands.length !== 2) throw new Error('encode: two players only');
  out.fill(0);
  const opp = 1 - me;
  const place = (cards: readonly number[], loc: number): void => {
    for (const c of cards) out[loc * 40 + c] = 1;
  };
  place(s.hands[me], 0);
  place(s.hands[opp], 1);
  place(s.loose, 2);
  place(s.stock, 7);
  for (let side = 0; side < 2; side++) {
    const seat = side === 0 ? me : opp;
    const pile = s.piles[seat];
    place(pile, 5 + side);
    if (pile.length > 0) out[TOPS + side * NCLASS + CLASS[pile[pile.length - 1]] - 1] = 1;
    if (pile.length > 1) out[TOPS + (2 + side) * NCLASS + CLASS[pile[pile.length - 2]] - 1] = 1;
    let points = 0;
    let spades = 0;
    for (const c of pile) {
      points += POINTS[c];
      spades += SPADE[c];
    }
    out[NBITS + 2 + side] = points / SCALARS[2].scale;
    out[NBITS + 4 + side] = pile.length / SCALARS[4].scale;
    out[NBITS + 6 + side] = spades / SCALARS[6].scale;
    out[NBITS + 8 + side] = s.hands[seat].length / SCALARS[8].scale;
    if (s.lastCapturer === seat) out[LAST_CAPTURER + side] = 1;
  }
  // A seat owns at most one build.
  for (const b of s.builds) {
    const side = b.owner === me ? 0 : 1;
    place(b.cards, 3 + side);
    out[BUILD_VALUE + side * 10 + b.value - 1] = 1;
    if (b.sets >= 2) out[LOCKED + side] = 1;
    out[NBITS + side] = b.sets / SCALARS[side].scale;
  }
  if (s.deal >= 2) out[DEAL2] = 1;
  if (s.toMove === me) out[MY_TURN] = 1;
}

// ---------------------------------------------------------------- version 2: three and four players

/**
 * Seats are seen in turn order from "me": me, next, previous with three players; me, next, partner, previous with
 * four. Every seat has its own hand, build and pile; points, cards and spades are totals of a side (three sides
 * with three players, my team then theirs with four). The stock is always empty.
 */
function multiEncoding(players: 3 | 4): Encoding {
  const seats = players === 3 ? ['my', 'next', 'prev'] : ['my', 'next', 'partner', 'prev'];
  const sides = players === 3 ? seats : ['my_side', 'their_side'];
  const n = players;
  const hand = 0; // locations, one block of 40 per seat
  const build = n;
  const pile = 2 * n;
  const loose = 3 * n;
  const locations = [...seats.map((q) => `${q}_hand`), ...seats.map((q) => `${q}_build`), ...seats.map((q) => `${q}_pile`), 'loose'];
  const top = locations.length * 40; // pile top of each seat, then the card under it (one-hot card class)
  const under = top + n * NCLASS;
  const value = under + n * NCLASS; // build value 1..10 of each seat
  const locked = value + n * 10; // the seat's build has 2+ sets
  const turn = locked + n; // seat to move
  const last = turn + n; // seat of the last capture, none before the first
  const nbits = last + n;
  const scalars = [
    ...seats.map((q) => ({ name: `${q}_build_sets`, scale: 4 })),
    ...seats.map((q) => ({ name: `${q}_hand_size`, scale: 13 })),
    ...sides.map((q) => ({ name: `${q}_points`, scale: 7 })),
    ...sides.map((q) => ({ name: `${q}_cards`, scale: 40 })),
    ...sides.map((q) => ({ name: `${q}_spades`, scale: 10 })),
  ];
  const ns = sides.length;
  const sets = nbits;
  const size = sets + n;
  const points = size + n;
  const cards = points + ns;
  const spades = cards + ns;

  return {
    version: 2, players, locations, nbits, scalars, ninputs: nbits + scalars.length, plies: players === 3 ? 39 : 40,
    ...recordOffsets(nbits, scalars.length),
    encode(s, me, out) {
      if (s.hands.length !== n) throw new Error(`encode : ${n} joueurs attendus, la partie en a ${s.hands.length}`);
      for (let r = 1; r < n; r++) {
        if ((teamOf(s, me) === teamOf(s, (me + r) % n)) !== (n === 4 && r === 2)) throw new Error('encode : équipes inattendues');
      }
      out.fill(0);
      const place = (cs: readonly number[], loc: number): void => {
        for (const c of cs) out[loc * 40 + c] = 1;
      };
      place(s.loose, loose);
      for (let r = 0; r < n; r++) {
        const seat = (me + r) % n;
        const side = r % ns; // with four players: 0 and 2 are my team
        const p = s.piles[seat];
        place(s.hands[seat], hand + r);
        place(p, pile + r);
        if (p.length > 0) out[top + r * NCLASS + CLASS[p[p.length - 1]] - 1] = 1;
        if (p.length > 1) out[under + r * NCLASS + CLASS[p[p.length - 2]] - 1] = 1;
        let pts = 0;
        let sp = 0;
        for (const c of p) {
          pts += POINTS[c];
          sp += SPADE[c];
        }
        out[points + side] += pts;
        out[cards + side] += p.length;
        out[spades + side] += sp;
        out[size + r] = s.hands[seat].length / 13;
        if (s.toMove === seat) out[turn + r] = 1;
        if (s.lastCapturer === seat) out[last + r] = 1;
      }
      for (let side = 0; side < ns; side++) {
        out[points + side] /= 7;
        out[cards + side] /= 40;
        out[spades + side] /= 10;
      }
      // A seat owns at most one build.
      for (const b of s.builds) {
        const r = (b.owner - me + n) % n;
        place(b.cards, build + r);
        out[value + r * 10 + b.value - 1] = 1;
        if (b.sets >= 2) out[locked + r] = 1;
        out[sets + r] = b.sets / 4;
      }
    },
  };
}

// ---------------------------------------------------------------- training records

/**
 * One training position, little-endian: packed 0/1 inputs (bit i = byte i >> 3, bit i & 7), scalar bytes (before
 * scaling), target (float32), deck seed (uint32, identifies the game), ply (uint8), padding.
 */
export interface RecordOffsets {
  bitBytes: number;
  targetOffset: number;
  deckOffset: number;
  plyOffset: number;
  recordBytes: number;
}

function recordOffsets(nbits: number, nscalars: number): RecordOffsets {
  const bitBytes = Math.ceil(nbits / 8);
  const targetOffset = Math.ceil((bitBytes + nscalars) / 4) * 4;
  return { bitBytes, targetOffset, deckOffset: targetOffset + 4, plyOffset: targetOffset + 8, recordBytes: targetOffset + 12 };
}

const V1: Encoding = {
  version: ENCODING_VERSION, players: 2, locations: LOCATIONS, nbits: NBITS, scalars: SCALARS, ninputs: NINPUTS, plies: 40,
  ...recordOffsets(NBITS, SCALARS.length), encode,
};

const ENCODINGS: Record<Players, Encoding> = { 2: V1, 3: multiEncoding(3), 4: multiEncoding(4) };

/** The encoding for a number of players. */
export function encodingFor(players: number): Encoding {
  const e = ENCODINGS[players as Players];
  if (!e) throw new Error(`Nombre de joueurs : 2, 3 ou 4 (pas ${players})`);
  return e;
}

// Record of the two-player encoding.
export const BIT_BYTES = V1.bitBytes;
export const TARGET_OFFSET = V1.targetOffset;
export const DECK_OFFSET = V1.deckOffset;
export const PLY_OFFSET = V1.plyOffset;
export const RECORD_BYTES = V1.recordBytes;

export function packRecord(x: Float32Array, target: number, deck: number, ply: number, out: DataView, at: number, e: Encoding = V1): void {
  for (let b = 0; b < e.bitBytes; b++) {
    let v = 0;
    for (let k = 0; k < 8; k++) {
      const i = b * 8 + k;
      if (i < e.nbits && x[i] !== 0) v |= 1 << k;
    }
    out.setUint8(at + b, v);
  }
  for (let k = 0; k < e.scalars.length; k++) out.setUint8(at + e.bitBytes + k, Math.round(x[e.nbits + k] * e.scalars[k].scale));
  out.setFloat32(at + e.targetOffset, target, true);
  out.setUint32(at + e.deckOffset, deck >>> 0, true);
  out.setUint8(at + e.plyOffset, ply);
}

/** The inputs of a packed record (inverse of packRecord). */
export function unpackInputs(rec: DataView, at: number, out: Float32Array, e: Encoding = V1): void {
  for (let i = 0; i < e.nbits; i++) out[i] = (rec.getUint8(at + (i >> 3)) >> (i & 7)) & 1;
  for (let k = 0; k < e.scalars.length; k++) out[e.nbits + k] = rec.getUint8(at + e.bitBytes + k) / e.scalars[k].scale;
}

/** Everything a reader of the records needs, written in the dataset manifest. */
export function recordLayout(e: Encoding = V1) {
  return {
    encoding: e.version,
    players: e.players,
    inputs: e.ninputs,
    bits: e.nbits,
    locations: e.locations.length,
    scalars: e.scalars.map((x) => ({ name: x.name, scale: x.scale })),
    record: { bytes: e.recordBytes, bitBytes: e.bitBytes, target: e.targetOffset, deck: e.deckOffset, ply: e.plyOffset },
  };
}
export type RecordLayout = ReturnType<typeof recordLayout>;
