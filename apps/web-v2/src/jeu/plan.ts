// The table's layout, worked out from its size alone: a card keeps its place whatever else is on the table.
// Pure function, tested without a browser (test/plan.test.ts).
import type { Build } from '@kassino/engine';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TablePlan {
  cols: number;
  card: { w: number; h: number };
  /** Vertical step between two rows of loose cards; below the card's height the rows overlap. */
  step: number;
  buildH: number;
  /** The opponent's build at the top and yours at the bottom, loose cards between; or side by side when the table is short. */
  stacked: boolean;
  loose: (slot: number) => Box;
  /** row 0: the opponent's build, row 1: yours. `alone`: the other row is empty. */
  build: (row: 0 | 1, count: number, alone: boolean) => BuildPlan;
}

export interface BuildPlan extends Box {
  /** Width of the value block. */
  head: number;
  /** Card size in the fan. */
  card: { w: number; h: number };
  /** Visible band of each card but the last, 0 when the build is summed up. */
  band: number;
  /** Visible width of the last card. */
  last: number;
}

const GAP = 10;
const PAD = 8;
/** Least space between a row of builds and the loose cards. */
const ROW = 12;
/** Beyond this many cards a build is summed up. */
export const FAN_MAX = 6;
export const BAND_MIN = 20;
const SIZES = [
  { w: 92, h: 124 },
  { w: 84, h: 114 },
  { w: 74, h: 100 },
  { w: 66, h: 90 },
  { w: 58, h: 78 },
  { w: 50, h: 66 },
  { w: 44, h: 56 },
];

export function planTable(W: number, H: number, slots: number): TablePlan {
  const w = W - 2 * PAD;
  const h = H - 2 * PAD;
  const wide = w >= 620;
  const bh = wide ? 96 : h >= 380 ? 84 : h >= 270 ? 74 : 64;
  const colsOf = (cw: number) => Math.min(wide ? 9 : 6, Math.floor((w + GAP) / (cw + GAP)));
  let best: { size: (typeof SIZES)[number]; stacked: boolean; cols: number; step: number } | null = null;
  // Prefer a row for each build, then the largest cards that hold every slot.
  for (const stacked of wide ? [false] : [true, false]) {
    const room = h - (stacked ? 2 * (bh + ROW) : bh + ROW);
    for (const size of SIZES) {
      if (size.h > (wide ? 124 : h >= 380 ? 114 : 90)) continue;
      const cols = colsOf(size.w);
      const rows = Math.max(1, Math.ceil(slots / cols));
      const step = rows > 1 ? Math.min(size.h + GAP, (room - size.h) / (rows - 1)) : size.h + GAP;
      if (size.h > room || step < Math.min(34, size.h * 0.5)) continue;
      best = { size, stacked, cols, step };
      break;
    }
    if (best) break;
  }
  if (!best) {
    // Tiny window or crowded table: the smallest cards, their rows as far apart as they can be.
    const size = SIZES[SIZES.length - 1];
    const cols = colsOf(size.w);
    const rows = Math.max(1, Math.ceil(slots / cols));
    best = { size, stacked: false, cols, step: rows > 1 ? (h - bh - ROW - size.h) / (rows - 1) : size.h };
  }
  const { size, stacked, cols, step } = best;
  const rows = Math.max(1, Math.ceil(slots / cols));
  const looseH = size.h + (rows - 1) * step;
  const air = Math.max(0, h - (stacked ? 2 * bh : bh) - looseH);
  const between = Math.min(wide ? 44 : 34, Math.max(ROW, air / (stacked ? 4 : 3)));
  const top = PAD + Math.max(0, (air - between * (stacked ? 2 : 1)) / 2);
  const looseTop = top + bh + between;
  const bottom = looseTop + looseH + between;

  // From the centre outwards, so that a few cards look centred and none ever moves.
  const order: number[] = [];
  for (let i = 0; i < cols; i++) order.push(Math.floor((cols - 1) / 2) + (i % 2 ? (i + 1) / 2 : -i / 2));
  const rowW = cols * size.w + (cols - 1) * GAP;
  const left = (W - rowW) / 2;

  return {
    cols,
    card: size,
    step,
    buildH: bh,
    stacked,
    loose: (slot) => ({ x: left + order[slot % cols] * (size.w + GAP), y: looseTop + Math.floor(slot / cols) * step, w: size.w, h: size.h }),
    build: (row, count, alone) => {
      const full = Math.min(w, 460);
      const room = stacked || alone ? full : (w - GAP) / 2;
      const head = wide ? 72 : bh >= 74 ? 58 : 52;
      const card = { w: Math.round((bh - 12) * 0.74), h: bh - 12 };
      const inner = room - head - 12;
      let band = 0;
      let last = card.w;
      let width: number;
      if (count <= FAN_MAX) {
        if (count > 1) {
          band = Math.min(card.w + 4, Math.floor((inner - card.w) / (count - 1)));
          if (band < 26) {
            // Tight: the last card shows a little less of its paper, never less than a full rank and suit.
            last = Math.min(card.w, 30);
            band = Math.min(26, Math.floor((inner - last) / (count - 1)));
          }
          if (band < BAND_MIN) band = 0;
        } else band = card.w;
      }
      if (band) width = head + 12 + (count - 1) * (count > 1 ? band : 0) + last;
      else width = Math.min(room, head + 160);
      const y = stacked && row === 1 ? bottom : top;
      const x = stacked || alone ? (W - width) / 2 : row === 0 ? PAD + (room - width) / 2 : PAD + room + GAP + (room - width) / 2;
      return { x, y, w: width, h: bh, head, card, band, last };
    },
  };
}

/** Rows of the two builds: the opponent's above (or on the left), yours below (or on the right). */
export const rowOf = (b: Build, me: number): 0 | 1 => (b.owner === me ? 1 : 0);
