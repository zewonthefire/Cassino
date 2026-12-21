// Position encoding for the value network (two players only).
//
// A position is seen from one seat ("me"). Every hidden card has a place: during training the state is the real
// one, during play it is a sampled world (determinize), so the bot never reads a card it could not know.
// The order of the stock is not encoded.
//
// Change anything here = bump ENCODING_VERSION: shards and networks carry it, and are refused when it differs.

import { CLASS, POINTS, SPADE } from '../../engine/src/cards.ts';
import type { State } from '../../engine/src/engine.ts';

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

// ---------------------------------------------------------------- training records

/**
 * One training position, RECORD_BYTES bytes, little-endian:
 * packed 0/1 inputs (bit i = byte i >> 3, bit i & 7), scalar bytes (before scaling), target (float32),
 * deck seed (uint32, identifies the game), ply (uint8), padding.
 */
export const BIT_BYTES = Math.ceil(NBITS / 8);
export const TARGET_OFFSET = Math.ceil((BIT_BYTES + SCALARS.length) / 4) * 4;
export const DECK_OFFSET = TARGET_OFFSET + 4;
export const PLY_OFFSET = TARGET_OFFSET + 8;
export const RECORD_BYTES = TARGET_OFFSET + 12;

export function packRecord(x: Float32Array, target: number, deck: number, ply: number, out: DataView, at: number): void {
  for (let b = 0; b < BIT_BYTES; b++) {
    let v = 0;
    for (let k = 0; k < 8; k++) {
      const i = b * 8 + k;
      if (i < NBITS && x[i] !== 0) v |= 1 << k;
    }
    out.setUint8(at + b, v);
  }
  for (let k = 0; k < SCALARS.length; k++) out.setUint8(at + BIT_BYTES + k, Math.round(x[NBITS + k] * SCALARS[k].scale));
  out.setFloat32(at + TARGET_OFFSET, target, true);
  out.setUint32(at + DECK_OFFSET, deck >>> 0, true);
  out.setUint8(at + PLY_OFFSET, ply);
}

/** The inputs of a packed record (inverse of packRecord). */
export function unpackInputs(rec: DataView, at: number, out: Float32Array): void {
  for (let i = 0; i < NBITS; i++) out[i] = (rec.getUint8(at + (i >> 3)) >> (i & 7)) & 1;
  for (let k = 0; k < SCALARS.length; k++) out[NBITS + k] = rec.getUint8(at + BIT_BYTES + k) / SCALARS[k].scale;
}

/** Everything a reader of the records needs, written in the dataset manifest. */
export function recordLayout() {
  return {
    encoding: ENCODING_VERSION,
    inputs: NINPUTS,
    bits: NBITS,
    scalars: SCALARS.map((x) => ({ name: x.name, scale: x.scale })),
    record: { bytes: RECORD_BYTES, bitBytes: BIT_BYTES, target: TARGET_OFFSET, deck: DECK_OFFSET, ply: PLY_OFFSET },
  };
}
export type RecordLayout = ReturnType<typeof recordLayout>;
