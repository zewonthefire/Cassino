// The table's layout, worked out from its size alone: room for two rows of loose cards is kept from the deal,
// so a card never changes place. Pure function, tested without a browser (test/partie.test.ts).
import type { Place } from './convives.ts';

/** A computer's window: same limits as the "large" rules of style.css. */
export const isWide = () => typeof innerWidth !== 'undefined' && innerWidth >= 1024 && innerHeight >= 480;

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
  /** Three and four players: a place for each, with the owner's name. */
  titled: boolean;
  loose: (slot: number) => Box;
  /** One place per seat, the same all game long. Its left edge is fixed; it grows to the right. */
  build: (place: Place, count: number) => BuildPlan;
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
  /** Four places: the owner's name above the fan, this high. 0 with two players, whose sides cannot be mistaken. */
  title: number;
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
export function planTable(W: number, H: number, most: number, players = 2): TablePlan {
  if (players > 2) return round(W, H, most);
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
  const cw = Math.min(wide ? 100 : 80, Math.floor((w - (cols - 1) * gap) / cols));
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

  const spot = (row: 0 | 1) => {
    const x = PAD + (stacked ? 0 : row * (half + 10)) + (half - usual) / 2;
    return stacked && row === 1 ? { x: Math.max(x, corner.x + corner.w + 6), y: bottom } : { x, y: top };
  };
  const place = (cell: number): Box => ({ x: left + order[cell % cols] * (cw + gap), y: looseTop + Math.floor(cell / cols) * step, w: cw, h: ch });
  // Places in the order they are used, without those that would touch the corner.
  const cells = Array.from({ length: cols * rows }, (_, i) => place(i)).filter((b) => !meets(b, corner, 2));
  /** Never reached in play: past the last place, cards go on below. */
  const loose = (slot: number) => cells[slot] ?? place(slot + cols * rows - cells.length);

  return {
    cols,
    room: cells.length,
    card: { w: cw, h: ch },
    step,
    buildH: bh,
    stacked,
    titled: false,
    loose,
    build: (place, count) => {
      const row = place === 'moi' ? 1 : 0;
      const { x, y } = spot(row);
      const most = Math.min(460, PAD + (stacked ? 0 : row * (half + 10)) + half - x);
      return { x, y, h: bh, ...fan(most, head, count, FAN_MAX, { w: Math.round((bh - 12) * 0.74), h: bh - 12 }), title: 0 };
    },
    note: { ...spot(1), w: stacked ? W - 2 * spot(1).x : Math.min(460, W - PAD - spot(1).x), h: bh },
    corner,
    props: propsAt(W, H, wide),
  };
}

/** The cards of a build next to its value: a fan while every rank shows, a summary past that. */
function fan(most: number, head: number, count: number, max: number, card: { w: number; h: number }): Pick<BuildPlan, 'w' | 'head' | 'card' | 'band' | 'last'> {
  const inner = most - head - 12;
  let band = 0;
  let last = card.w;
  if (count <= max) {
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
  return { w: band ? head + 12 + (count - 1) * band + last : Math.min(most, head + 190), head, card, band, last };
}

function propsAt(W: number, H: number, wide: boolean): TablePlan['props'] {
  const size = wide ? 1.7 : 1;
  const glass = { w: 50 * size, h: 60 * size };
  const ashtray = { w: 54 * size, h: 40 * size };
  return { glass: { x: W - 9 * size - glass.w, y: 9 * size, ...glass }, ashtray: { x: W - 10 * size - ashtray.w, y: H - 10 * size - ashtray.h, ...ashtray } };
}

// ---------------------------------------------------------------- three and four players

/** Beyond this many cards a build is summed up, when four of them share the table. */
export const FAN_ROUND = 4;
/** Loose cards: this many places from the deal, then this many; an eighth card, very rare, narrows them once more. */
const FEW = 5;
const MANY = 7;

/** One place per seat, two by two: the opponents above, on their own side; your partner below on the left, you on the right. */
const SPOTS: Record<Place, [col: 0 | 1, row: 0 | 1]> = { gauche: [0, 0], droite: [1, 0], face: [0, 1], moi: [1, 1] };

function round(W: number, H: number, most: number): TablePlan {
  const wide = W >= 560;
  const corner: Box = { x: EDGE, y: H - EDGE - CORNER, w: CORNER, h: CORNER };
  const bh = H < 236 ? 52 : H < 290 ? 64 : H < 400 ? (wide ? 84 : 72) : wide ? 100 : 84;
  const gap = 6;
  // On a wide table the four places stay close to the middle.
  const half = Math.min((W - 2 * PAD - 8) / 2, 380);
  const edge = (W - 2 * half - 8) / 2;
  const looseTop = PAD + 2 * bh + gap + AIR;
  const room = H - PAD - looseTop;
  // A second row of loose cards when it keeps its height; the corner then only takes a place of the lower one.
  // A wide table keeps one row of larger cards until it is full.
  const few = wide ? 8 : FEW;
  const rows = room >= 150 && !(wide && most <= few) ? 2 : 1;
  const left = rows === 1 ? corner.x + corner.w + 7 : PAD;
  const free = W - PAD - left;
  const lost = rows === 2 ? 1 : 0;
  const cols = most <= few * rows - lost ? few : Math.max(MANY + (wide ? 2 : 0), Math.ceil((most + lost) / rows));
  const air = cols > few ? 4 : 6;
  const cw = Math.min(wide ? 108 : 78, Math.floor((free - (cols - 1) * air) / cols));
  const ch = Math.floor(Math.min((room - (rows - 1) * 8) / rows, cw * 1.4));
  const step = ch + Math.min(14, rows > 1 ? (room - rows * ch) / (rows - 1) : 0);
  const top = looseTop + Math.max(0, (room - ch - (rows - 1) * step) / 2);
  const x0 = left + (free - (cols * cw + (cols - 1) * air)) / 2;
  const place = (i: number): Box => ({ x: x0 + (i % cols) * (cw + air), y: top + Math.floor(i / cols) * step, w: cw, h: ch });
  const cells = Array.from({ length: cols * rows }, (_, i) => place(i)).filter((b) => !meets(b, corner, 2));
  const head = wide ? 70 : bh < 60 ? 42 : bh < 80 ? 48 : 56;
  const title = bh < 60 ? 14 : 16;
  const at = (p: Place): Box => ({ x: edge + SPOTS[p][0] * (half + 8), y: PAD + SPOTS[p][1] * (bh + gap), w: half, h: bh });
  const card = { w: Math.round((bh - 10 - title) * 0.74), h: bh - 10 - title };
  return {
    cols,
    room: cells.length,
    card: { w: cw, h: ch },
    step,
    buildH: bh,
    stacked: false,
    titled: true,
    loose: (slot) => cells[slot] ?? place(slot + cols * rows - cells.length),
    // On a phone every build fills its place. On a wide table its band ends with its cards: the start is what never moves.
    build: (p, count) => {
      const f = fan(Math.min(half, 460), head, count, wide ? FAN_MAX : FAN_ROUND, { w: Math.max(card.w, 26), h: card.h });
      return { ...at(p), ...f, w: wide ? Math.max(f.w, head + 130) : half, title };
    },
    note: at('moi'),
    corner,
    props: propsAt(W, H, wide),
  };
}

// ---------------------------------------------------------------- the card an opponent shows

/**
 * Where an opponent shows its card before playing it: always on the side of whoever plays, so that nobody else seems
 * to have played it. There, never over what it is about to take (`avoid`), and rather away from the other cards too.
 */
export function showAt(plan: TablePlan, W: number, H: number, size: { w: number; h: number }, avoid: readonly Box[], others: readonly Box[], side: Place): Box {
  const middle = (W - size.w) / 2;
  const duel = plan.titled ? null : [plan.stacked ? W - PAD - size.w : middle, middle, W - PAD - size.w, PAD, W * 0.3 - size.w / 2, W * 0.7 - size.w / 2];
  // Side by side, the two halves of the table never overlap.
  const xs = duel ?? { gauche: [PAD, W * 0.25 - size.w / 2], face: [middle, W * 0.42 - size.w / 2, W * 0.58 - size.w / 2], droite: [W - PAD - size.w, W * 0.75 - size.w / 2], moi: [W - PAD - size.w] }[side];
  // Six pixels above the loose cards first; else wherever it hides nothing it takes.
  const ys = [plan.loose(0).y - 6 - size.h, PAD, H - PAD - size.h, (H - size.h) / 2, 0].map((y) => Math.max(0, Math.min(H - size.h, y)));
  const over = (b: Box, list: readonly Box[]) => list.reduce((n, o) => n + Math.max(0, Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x)) * Math.max(0, Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y)), 0);
  let best: Box | null = null;
  let least = Infinity;
  for (const y of ys) {
    for (const x of xs) {
      const b = { x, y, ...size };
      const cost = over(b, avoid) * 100 + over(b, others) + (duel ? 0 : over(b, [plan.corner])) + (y === ys[0] ? 0 : 1);
      if (cost < least - 0.5) [best, least] = [b, cost];
    }
  }
  return best!;
}
