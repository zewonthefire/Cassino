// The cards of a build, the same way in the three looks: whole cards, as large as the pocket allows, side by side as long as
// they stay 34 px wide, else each one covers a little of the one before. A figure is never under 14 px high, never cut:
// where the strip left in sight is too narrow for it, it is drawn narrower. The looks only say how their typeface is made.
import { CH, CW, lire, type Carte, type Cle } from './contrat.ts';

/** The figures of a typeface, in parts of its size. */
export interface Chiffres {
  /** How high they are, and how far below the top of a line their own top is. */
  haut: number;
  dessus: number;
  /** How wide: a digit, the ace, the ten (its two digits a little closer than usual: `.dix`). */
  large: { chiffre: number; as: number; dix: number };
  /** The size of a figure with room around it, for a card drawn 84 x 118. */
  usuel: number;
}
export interface Rangee {
  /** The scale of the cards, and the top of them all. */
  s: number;
  y: number;
  cartes: { c: Carte; x: number; style: string }[];
}

const LEAST = 14.3;

/** Down to where something lies over the top of the cards: the stars at the corner, the label "Toi" (css/table.css). */
export const cachee = (points: number, perso: Cle, serre: boolean) => (perso === 'moi' ? (serre ? 18 : 13.5) : points > 2 ? 14 : points ? 12 : 0);

/**
 * `z`: the room of the cards inside the build. They are in its middle or, when something hides their last `foot` px, on its lower edge.
 * `hidden`: see `cachee`.
 */
export function rangee(cartes: Carte[], z: { x0: number; x1: number; y0: number; y1: number }, p: Chiffres, foot: number, hidden: number): Rangee {
  const n = cartes.length;
  const room = z.x1 - z.x0;
  const width = (c: Carte) => (lire(c).v === '10' ? p.large.dix : lire(c).v === 'A' ? p.large.as : p.large.chiffre);
  const tallest = Math.min((z.y1 - z.y0) / CH, 0.62);
  // Side by side, with 3 px between two cards; else 12 px at least in sight of each card covered, 16 of a ten, and a smaller card if it helps.
  const beside = (room - 3 * (n - 1)) / (n * CW);
  const strips = cartes.slice(0, -1).reduce((a, c) => a + (lire(c).v === '10' ? 16 : 12), 0);
  const s = Math.min(tallest, beside >= 0.4 ? beside : Math.max(0.36, Math.min(0.4, (room - strips) / CW)));
  const cw = CW * s;
  const ch = CH * s;
  // The strips share what the last card leaves, a wide figure having more of it.
  const part = (c: Carte) => width(c) ** 0.7;
  const parts = cartes.slice(0, -1).reduce((a, c) => a + part(c), 0);
  const steps = cartes.slice(0, -1).map((c) => Math.min(cw + 3, ((room - cw) * part(c)) / parts));
  const y = foot ? z.y1 - ch : (z.y0 + z.y1 - ch) / 2;
  // One card alone stands against the value: nothing between them.
  let x = z.x0 + (n > 1 ? (room - cw - steps.reduce((a, b) => a + b, 0)) / 2 : 0);

  // One line for all the figures, one for all the suits.
  const size = (c: Carte, seen: number) => Math.max(LEAST / p.haut, Math.min(p.usuel * s, seen / width(c)));
  const drawn = cartes.map((c, i) => {
    const over = i < n - 1 && steps[i] < cw - 3;
    const seen = i < n - 1 ? Math.min(cw - 4, steps[i] - 2.5) : cw - 4;
    const f = size(c, seen);
    const k = Math.min(1, seen / (width(c) * f));
    return { c, over, seen, f, k, left: (over ? 1.5 : 2) + (seen - width(c) * f * k) / 2 };
  });
  const high = Math.max(...drawn.map((d) => d.f)) * p.haut;
  const gap = Math.min(0.05 * ch, 3);
  const least = Math.max(1.5, hidden - y);
  const suit = Math.min(0.42 * CW * s, Math.max(8, ch - foot - 1 - least - high - gap));
  const free = ch - foot - high - suit - gap;
  const top = Math.max(free * 0.45, Math.min(least, free - 1));
  return {
    s,
    y,
    cartes: drawn.map((d, i) => {
      const at = x;
      x += steps[i] ?? 0;
      const e = Math.min(suit, d.seen - (d.over ? 0.5 : 0));
      const u = (v: number) => `${(v / s).toFixed(1)}px`;
      const own = { '--rang': u(d.f), '--serre': d.k.toFixed(3), '--fx': u(d.left), '--fy': u(top + high - d.f * (p.haut + p.dessus)), '--signe': u(e), '--sx': u((d.over ? 1.5 : 2) + (d.seen - e) / 2), '--sy': u(top + high + gap + (suit - e) / 2), '--bande': u(top + high + gap / 2) };
      return { c: d.c, x: at, style: `${Object.entries(own).map(([a, b]) => `${a}:${b}`).join(';')};left:${at.toFixed(2)}px;top:${y.toFixed(2)}px;transform:scale(${s.toFixed(4)})` };
    }),
  };
}
