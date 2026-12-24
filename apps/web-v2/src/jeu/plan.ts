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
  /** The corner of the button that talks: nothing else is ever laid there. */
  corner: Box;
  /** Where the glass and the ashtray of the old table stand, when no card needs the place. */
  props: { glass: Box; ashtray: Box };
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

/** The button that talks, at the bottom left. */
export const CORNER = 44;
const EDGE = 5;

export const meets = (a: Box, b: Box, air = 0) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;

/**
 * `most`: the highest number of places used since the deal. Past what fits at the size of the deal, the table
 * shrinks once, until the next deal.
 */
export function planTable(W: number, H: number, most: number): TablePlan {
  const usual = layout(W, H, most, false);
  return most <= usual.room ? usual : layout(W, H, most, true);
}

function layout(W: number, H: number, most: number, tight: boolean): TablePlan {
  const w = W - 2 * PAD;
  const h = H - 2 * PAD;
  const wide = w >= 620;
  const corner: Box = { x: EDGE, y: H - EDGE - CORNER, w: CORNER, h: CORNER };
  const bh = wide ? (h >= 250 ? 92 : 74) : h >= 380 ? 84 : 64;
  const cols = W >= 560 ? (tight ? 10 : 7) : tight ? 6 : 5;
  // Tight: two places more than needed, since the corner may take them.
  const rows = tight ? Math.max(W >= 560 ? 2 : 3, Math.ceil((most + 2) / cols)) : 2;
  const gap = wide ? 12 : tight ? 5 : 8;
  // Builds each in a row when the loose cards keep a readable band; the same choice before and after shrinking.
  const free = (stacked: boolean) => h - (stacked ? 2 : 1) * (bh + AIR);
  const stacked = !wide && free(true) >= 78 + 36;
  const room = free(stacked);
  const cw = Math.min(wide ? 88 : 80, Math.floor((w - (cols - 1) * gap) / cols));
  // Tall enough to look like a card, short enough to leave every row its rank and suit.
  // Builds side by side: the first row also stays clear of the corner.
  const least = tight ? 26 : stacked ? 30 : Math.max(30, EDGE + CORNER + 2 - PAD);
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

  const at = (row: 0 | 1) => {
    const x = PAD + (stacked ? 0 : row * (half + 10)) + (half - usual) / 2;
    return stacked && row === 1 ? { x: Math.max(x, corner.x + corner.w + 6), y: bottom } : { x, y: top };
  };
  const place = (cell: number): Box => ({ x: left + order[cell % cols] * (cw + gap), y: looseTop + Math.floor(cell / cols) * step, w: cw, h: ch });
  // Places in the order they are used, without those that would touch the corner.
  const cells = Array.from({ length: cols * rows }, (_, i) => place(i)).filter((b) => !meets(b, corner, 2));
  /** Never reached in play: past the last place, cards go on below. */
  const loose = (slot: number) => cells[slot] ?? place(slot + cols * rows - cells.length);

  const size = wide ? 1.7 : 1;
  const glass = { w: 50 * size, h: 60 * size };
  const ashtray = { w: 54 * size, h: 40 * size };

  return {
    cols,
    room: cells.length,
    card: { w: cw, h: ch },
    step,
    buildH: bh,
    stacked,
    loose,
    build: (row, count) => {
      const { x, y } = at(row);
      const most = Math.min(460, PAD + (stacked ? 0 : row * (half + 10)) + half - x);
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
    corner,
    props: { glass: { x: W - 9 * size - glass.w, y: 9 * size, ...glass }, ashtray: { x: W - 10 * size - ashtray.w, y: H - 10 * size - ashtray.h, ...ashtray } },
  };
}

/** Rows of the two builds: the opponent's above (or on the left), yours below (or on the right). */
export const rowOf = (b: Pick<Build, 'owner'>, me: number): 0 | 1 => (b.owner === me ? 1 : 0);
