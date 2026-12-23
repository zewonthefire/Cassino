// The table's layout, worked out from its size alone: room for two rows of loose cards is kept from the deal,
// so a card never changes place. Pure function, tested without a browser (test/partie.test.ts).
import type { Build } from '@kassino/engine';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TablePlan {
  cols: number;
  /** How many loose cards have a place. */
  room: number;
  card: { w: number; h: number };
  /** Vertical step between two rows of loose cards; below the card's height the rows overlap. */
  step: number;
  buildH: number;
  /** The opponent's build at the top and yours at the bottom, loose cards between; or side by side when the table is short. */
  stacked: boolean;
  loose: (slot: number) => Box;
  /** row 0: the opponent's build, row 1: yours. Its left edge is fixed; it grows to the right. */
  build: (row: 0 | 1, count: number) => BuildPlan;
  /** The free place of your own build: a note can stand there. */
  note: Box;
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

const PAD = 8;
/** Least space between a row of builds and the loose cards. */
const AIR = 9;
/** Beyond this many cards a build is summed up. */
export const FAN_MAX = 6;
export const BAND_MIN = 20;

/** Loose cards that fit at the size of the deal. One more, and the table shrinks once, until the next deal. */
export const roomOf = (W: number) => (W >= 560 ? 14 : 10);

/** `most`: the highest number of places used since the deal. */
export function planTable(W: number, H: number, most: number): TablePlan {
  const w = W - 2 * PAD;
  const h = H - 2 * PAD;
  const wide = w >= 620;
  const tight = most > roomOf(W);
  const bh = wide ? (h >= 250 ? 92 : 74) : h >= 380 ? 84 : 64;
  const cols = W >= 560 ? (tight ? 10 : 7) : tight ? 6 : 5;
  const rows = tight ? Math.max(W >= 560 ? 2 : 3, Math.ceil(most / cols)) : 2;
  const gap = wide ? 12 : tight ? 5 : 8;
  // Builds each in a row when the loose cards keep a readable band; the same choice before and after shrinking.
  const free = (stacked: boolean) => h - (stacked ? 2 : 1) * (bh + AIR);
  const stacked = !wide && free(true) >= 78 + 36;
  const room = free(stacked);
  const cw = Math.min(wide ? 88 : 80, Math.floor((w - (cols - 1) * gap) / cols));
  // Tall enough to look like a card, short enough to leave every row its rank and suit.
  const least = tight ? 26 : 30;
  const ch = Math.round(Math.max(Math.min(52, room - (rows - 1) * 20), Math.min(cw * 1.38, room - (rows - 1) * least, Math.max((room - (rows - 1) * gap) / rows, room * 0.72))));
  const step = Math.min(ch + gap, (room - ch) / (rows - 1));
  const looseH = ch + (rows - 1) * step;
  const spare = Math.max(0, room - looseH);
  const between = AIR + Math.min(26, spare / (stacked ? 4 : 3));
  const top = PAD + Math.max(0, (h - (stacked ? 2 : 1) * (bh + between) - looseH) / 2);
  const looseTop = top + bh + between;
  const bottom = looseTop + looseH + between;

  // From the centre outwards, so that a few cards look centred.
  const order: number[] = [];
  for (let i = 0; i < cols; i++) order.push(Math.floor((cols - 1) / 2) + (i % 2 ? (i + 1) / 2 : -i / 2));
  const left = (W - (cols * cw + (cols - 1) * gap)) / 2;

  const head = wide ? 72 : bh >= 84 ? 58 : 52;
  const half = stacked ? w : (w - 10) / 2;
  /** Builds up to this width start at the same place whatever they hold. */
  const usual = Math.min(half, 250);

  const at = (row: 0 | 1) => ({ x: PAD + (stacked ? 0 : row * (half + 10)) + (half - usual) / 2, y: stacked && row === 1 ? bottom : top });

  return {
    cols,
    room: cols * rows,
    card: { w: cw, h: ch },
    step,
    buildH: bh,
    stacked,
    loose: (slot) => ({ x: left + order[slot % cols] * (cw + gap), y: looseTop + Math.floor(slot / cols) * step, w: cw, h: ch }),
    build: (row, count) => {
      const { x, y } = at(row);
      const most = Math.min(460, half - (half - usual) / 2);
      const card = { w: Math.round((bh - 12) * 0.74), h: bh - 12 };
      const inner = most - head - 12;
      let band = 0;
      let last = card.w;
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
      const width = band ? head + 12 + (count - 1) * band + last : Math.min(most, head + 160);
      return { x, y, w: width, h: bh, head, card, band, last };
    },
    note: { ...at(1), w: stacked ? W - 2 * at(1).x : Math.min(460, W - PAD - at(1).x), h: bh },
  };
}

/** Rows of the two builds: the opponent's above (or on the left), yours below (or on the right). */
export const rowOf = (b: Pick<Build, 'owner'>, me: number): 0 | 1 => (b.owner === me ? 1 : 0);
