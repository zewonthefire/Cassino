// Every place on screen, worked out from the size of the game and the number of players alone. Pure functions, tested
// without a browser (test/plan.test.ts), and the same for the three looks: nothing here depends on a drawing.
// Phone: two drawings, 360x560 and 390x844, and a slide between them. Computer: one drawing of 1180x760, enlarged as
// a block (`cadre`). Ported from the validated mock-up (livraison-2/maquettes/complete/commun/geometrie.js): names are
// kept, so that the two can be compared line by line.
// The seats are moi, droite, face, gauche: the order of play. The rule of the mat: in the middle, the play area with
// what can be taken; against each person, outside of it, what they won.
import { CH, CW } from '../styles/contrat.ts';
import type { Place } from './convives.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Where something drawn at its own size stands, and how much it is reduced. */
export interface Pose {
  x: number;
  y: number;
  s: number;
}
/** A card: `h` is its height before `s`, `r` its tilt in degrees. */
export interface PoseCarte extends Pose {
  r: number;
  h: number;
}
type Point = { x: number; y: number };
type Autre = Exclude<Place, 'moi'>;
/** The trace of a move: from `x` to the right, up to `droite`, or centred on `milieu` and never past `max`. */
export interface PlaceTrace {
  x?: number;
  droite?: number;
  milieu?: number;
  max?: number;
  large?: number;
  y: number;
}

export interface Geometrie {
  W: number;
  H: number;
  /** 0 on the lowest phone, 1 from 844 high. */
  k: number;
  /** The middle. */
  c: number;
  n: number;
  grand: boolean;
  /** Between two sizes: the lowest phone, the high one, the computer. */
  L: (a: number, b: number, d?: number) => number;
  /** The case of what each one won. `devant`: the height of its front. */
  etui: { w: number; h: number; devant: number };
  mainY: number;
  phrase: Box;
  /** Width of a bust, and its height. */
  B: number;
  Bh: number;
  bustes: Record<Autre, Point>;
  etuis: Record<Place, Point>;
  /** Scale of the pile in a case. */
  sp: number;
  tas: Record<Place, Point>;
  noms: Record<Autre, Point> & { moi: { droite: number; y: number } };
  traces: Record<Autre, PlaceTrace>;
  tracesDeux: { droite: number; y: number }[];
  /** Where a capture gathers, on the side of whoever takes. */
  prises: Record<Place, Pose> & { largeur: number };
  /** The play area. */
  zone: Box;
  blocs: Record<Place, Box>;
  /** Places of `n` loose cards. */
  libres: (n: number) => PoseCarte[];
  /** Your own build, which makes room when `n` loose cards need your row. */
  rangMoi: (n: number) => Box;
  main: (n: number) => PoseCarte[];
  valider: Box;
  message: Point;
  choix: Box[];
  feuille: Box;
  menu: Point;
  indice: Box;
  scores: { x: number; y: number; pas: number; gain: number; max: number };
  perdus: { bloc: Box; carte: { droite: number; y: number } };
  table: { y: number; x1: number; x2: number; epaule: number; bas: number; r: number };
  objets: { verre: Pose; cendrier: Pose };
  sieges: Autre[];
  foyers: { r: number; moi: Point & { rx: number; ry: number } } & Record<Autre, Point>;
  lumieres: Record<Place | 'centre', { x: number; y: number; rx: number; ry: number; a: number }>;
}

/** The round buttons, menu and bubble (.rond in css/partie.css): larger on a computer, where the game may be reduced. */
export const rond = (grand: boolean) => (grand ? 56 : 48);

const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** The game in the window: its size as drawn, how much it is enlarged, and which of the two drawings it is. */
export interface Cadre {
  W: number;
  H: number;
  z: number;
  grand: boolean;
}
/** A computer: drawn in 1180x760 at least, then enlarged or reduced as a block, so that nothing is stretched. */
export const ecranLarge = (w: number, h: number) => w >= 1000 && h >= 560;
export function cadre(w: number, h: number): Cadre {
  if (ecranLarge(w, h)) {
    const z = borne(Math.min(w / 1180, h / 760), 0.8, 1.7);
    return { W: w / z, H: h / z, z, grand: true };
  }
  // A tablet: the high phone, enlarged. Below 560 high the game keeps its height and the page scrolls.
  const z = w >= 600 && h > 844 ? borne(Math.min(w / 480, h / 844), 1, 1.7) : 1;
  return { W: Math.min(w / z, 480), H: Math.max(560, h / z), z, grand: false };
}
export const isWide = () => typeof innerWidth !== 'undefined' && ecranLarge(innerWidth, innerHeight);

export const meets = (a: Box, b: Box, air = 0) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;

export function geometrie(W: number, H: number, n = 4, grand = false): Geometrie {
  const k = grand ? 1 : borne((H - 560) / 284, 0, 1), L = (a: number, b: number, d = b) => (grand ? d : a + (b - a) * k), c = W / 2;
  // Filled field by field, in the order of the mock-up.
  const g = { W, H, k, c, n, grand, L } as Geometrie, seul = n === 2, trois = n === 3, haut = grand ? Math.max(0, (H - 760) / 2) : 0, bas = grand ? H - haut : H;
  // The bottom, from your chair to the middle: your hand, your case, the sentence.
  const ew = L(50, 58, 68), eh = L(61, 73, 84);
  g.etui = { w: ew, h: eh, devant: L(35, 43, 48) };
  g.mainY = bas - (grand ? 172 : trois ? L(118, 176) : seul ? L(112, 150) : L(110, 142));
  const moiY = g.mainY - eh - L(1, 2, 8);
  g.phrase = { x: grand ? c - 310 : 8, w: grand ? 620 : W - 16, y: moiY - L(27, 33, 38), h: L(26, 30, 32) };
  // The busts. `B` is the width of the drawing; the face is a little more than half of it.
  const B = grand ? 146 : seul ? L(104, 144) : trois ? L(94, 118) : Math.max(L(94, 116), W >= 390 ? 110 : 0), Bh = (B * 112) / 120, debord = grand ? 0 : L(27, 32);
  const hautV = haut + (seul ? L(-2, 26, 8) : L(-3, 12, 8)), coteY = haut + (trois ? L(82, 96, 128) : L(83, 196, 196)), zw = grand ? 620 : W - 2 * L(8, 12), zx = c - zw / 2;
  g.B = B; g.Bh = Bh;
  const gx0 = grand ? zx - 26 - ew - 10 - B : -debord; // the bust on the left; the one on the right is its mirror
  // Two players on a phone: whoever sits across moves to the right with their case, so that both tokens and their names stand on the left without touching their head.
  const cf = c + (seul && !grand ? L(14, 16) : 0);
  g.bustes = { face: { x: cf - B / 2, y: hautV }, gauche: { x: gx0, y: coteY }, droite: { x: W - B - gx0, y: coteY } };
  // The cases, against each person, on the side of the middle; yours in the centre, in front of your hand.
  const ex = gx0 + B + L(4, 6, 10), basCote = coteY + Bh - eh;
  g.etuis = { gauche: { x: ex, y: basCote }, droite: { x: W - ex - ew, y: basCote }, face: { x: cf + B / 2 + L(2, 2, 8), y: hautV + Bh - eh }, moi: { x: c - ew / 2, y: moiY } };
  g.sp = L(40, 48, 56) / CW;
  g.tas = Object.fromEntries(Object.entries(g.etuis).map(([q, e]) => [q, { x: e.x + (ew - CW * g.sp) / 2 - 1.5, y: e.y + 4.5 }])) as Geometrie['tas'];
  // A name stands on its middle (`x`) or ends at `droite`.
  const nx = grand ? gx0 + B / 2 : L(26, 42);
  g.noms = { gauche: { x: nx, y: coteY - L(17, 19, 22) }, droite: { x: grand ? W - nx : W - L(38, 43), y: coteY - L(17, 18, 22) }, face: { x: g.etuis.face.x + ew / 2, y: g.etuis.face.y - L(17, 18, 21) }, moi: { droite: g.etuis.moi.x - L(5, 5, 9), y: moiY + eh - L(21, 26, 28) } };
  // The trace of the last move: against each one's case, and in front of whoever sits across, like a sign.
  g.traces = { gauche: { x: ex - L(17, 24), large: c - ex + L(17, 24) - 2, y: basCote - L(24, 31) }, droite: { droite: W - ex + L(17, 24), large: c - ex + L(17, 24) - 10, y: basCote - L(24, 31) }, face: { milieu: cf, max: g.etuis.face.x - 3, y: hautV + Bh - L(24, 7, 14) } };
  // Two players, a new deal: the same one plays twice in a row. The two moves are written one under the other beside them, never on their face.
  g.tracesDeux = [0, 1].map((i) => ({ droite: cf - B / 2 + L(16, 20, -10), y: hautV + L(58, 84, 60) + i * L(26, 30, 38) }));
  if (grand) { g.traces.gauche = { milieu: (gx0 + zx - 14) / 2, max: zx - 14, y: coteY + Bh + 14 }; g.traces.droite = { milieu: W - (gx0 + zx - 14) / 2, max: W - gx0, y: coteY + Bh + 14 }; }
  // A capture opens above the case of whoever takes; on a low screen, beside it, towards the middle; across, in front of the person. Never on somebody else's case.
  const sf = L(0.4, 0.5, 0.56), fh = CH * sf, serre = !grand && k < 0.4 && !trois, px = serre ? ex + ew + 53 : ex + ew / 2 + L(10, 14, -4), py = serre ? basCote + eh / 2 + 3 : basCote - L(2, 5, 8) - fh / 2;
  // Yours comes below, once the board is placed.
  g.prises = { largeur: seul ? L(150, 196, 200) : serre ? 94 : L(100, 122, 118), gauche: { x: px, y: py, s: sf }, droite: { x: W - px, y: py, s: sf }, face: grand && !seul ? { x: c - B / 2 - 90, y: hautV + Bh - fh / 2 + 4, s: sf } : { x: g.etuis.face.x + ew / 2, y: g.etuis.face.y + L(eh * 0.3, eh + 6 + fh / 2), s: sf } } as Geometrie['prises'];
  // The board: the play area.
  const zy = seul ? hautV + Bh + L(10, 16, 18) : grand ? haut + (trois ? 96 : hautV - haut + Bh + 18) : coteY + Bh + L(10, 14), z = { x: zx, y: zy, w: zw, h: g.phrase.y - L(3, 8, 8) - zy };
  g.zone = z;
  const pad = L(8, 12, 14), gx = L(5, 8, 10), gy = L(4, 9, 9), x0 = z.x + pad, iw = z.w - 2 * pad, hA = L(44, 66, 66), hC = L(45, 60, 62), reste = z.h - 2 * pad - 2 * gy - hA;
  // Top row: one build for each of the others, on their side. Middle row: the loose cards. Bottom row: yours, and the cards you play.
  const nb = n - 1, wA = seul ? Math.min(iw, L(190, 210, 230)) : (iw - (nb - 1) * gx) / nb, yA = z.y + pad, yB = yA + hA + gy, hB = reste - hC, yC = yB + hB + gy, wM = seul ? L(150, 180, 190) : L(110, 122, 170);
  g.blocs = { gauche: { x: x0, y: yA, w: wA, h: hA }, face: { x: c - wA / 2, y: yA, w: wA, h: hA }, droite: { x: x0 + iw - wA, y: yA, w: wA, h: hA }, moi: { x: c - wM / 2, y: yC, w: wM, h: hC } };
  g.prises.moi = { x: c, y: yC + hC / 2 + (grand ? 0 : 1), s: L(0.4, 0.55, 0.55) };
  if (seul) g.prises.face = { x: c, y: yA + hA / 2, s: sf }; // two players: each one's capture opens on their own row of the play area
  const col = grand ? 6 : 5, wMax = grand ? 92 : seul ? 80 : 72, colonnes = (m: number, y: number, hr: number, w: number) => { const e = Math.min(16, (iw - m * w) / Math.max(1, m - 1)), x = c - (m * w + (m - 1) * e) / 2, h = Math.min(hr, (w * CH) / CW); return Array.from({ length: m }, (_, i) => ({ x: x + i * (w + e), y: y + (hr - h) / 2, r: 0, s: w / CW, h: h / (w / CW) })); };
  /** `n` places. Up to four cards, the row is centred both ways. A card that leaves keeps its hole: nobody moves. */
  const rangs = (n: number): { places: PoseCarte[]; moi?: Box } => {
    if (seul && !grand) { // two players on a phone: a row of four, then two rows; five to a row from the ninth card
      const m = n > 8 ? Math.ceil(n / 2) : 4, w = Math.min(wMax, (iw - (m - 1) * gx) / m);
      if (n <= 4) return { places: colonnes(n, yB, hB, w) };
      const hr = (hB - gy) / 2; return { places: [...colonnes(m, yB, hr, w), ...colonnes(m, yB + hr + gy, hr, w)] };
    }
    if (n <= col) { // the whole card if it stays 56 px wide; else wider, and cut at the bottom
      const m = Math.max(4, n), entiere = Math.min(wMax, (hB * CW) / CH, (iw - (m - 1) * gx) / m); return { places: colonnes(n, yB, hB, entiere >= 56 ? entiere : Math.min(wMax, (iw - (col - 1) * gx) / col)) };
    }
    // Past a full row, the bottom row serves too, around your build; cards are cut at the bottom, never their rank.
    const hr = reste / 2, w = Math.min(wMax, (iw - (col - 1) * gx) / col), h = Math.min(hr, (w * CH) / CW), y2 = yB + hr + gy, r = n - col, gauche = Math.ceil(r / 2), pas = Math.min(w + gx, (iw - wM - gx) / r);
    const x5 = c - (col * w + (col - 1) * gx) / 2, xb = c - (r * pas + wM) / 2, hb = Math.min(hr, L(60, 60, 66));
    const moi = { x: xb + gauche * pas + (pas < w ? 2 : 0), y: y2 + (hr - hb) / 2, w: wM, h: hb };
    return { moi, places: Array.from({ length: n }, (_, i) => ({ x: i < col ? x5 + i * (w + gx) : xb + (i - col) * pas + (i - col >= gauche ? wM + gx : 0), y: (i < col ? yB : y2) + (hr - h) / 2, r: 0, s: w / CW, h: h / (w / CW) })) };
  };
  g.libres = (n) => rangs(n).places;
  g.rangMoi = (n) => rangs(n).moi ?? g.blocs.moi;
  // The hand: a gentle fan up to seven cards; past that, on a phone, two straight rows of lower cards. Always whole, 44 px in sight at least.
  g.main = (n: number) => {
    const deux = n > 7 && !grand, par = deux ? Math.ceil(n / 2) : n, dispo = grand ? 900 : W - 2 * L(8, 10), hm = bas - g.mainY;
    if (deux) {
      const e = L(4, 5), h = (hm - L(5, 10) - e) / 2, w = par > 5 ? L(54, 61) : Math.min(68, (dispo - 4 * 5) / 5), pas = Math.min(w + 5, (dispo - w) / (par - 1));
      return Array.from({ length: n }, (_, i) => { const dessous = i >= par, r = dessous ? i - par : i, nb = dessous ? n - par : par; return { x: c - w / 2 + (r - (nb - 1) / 2) * pas, y: g.mainY + L(2, 4) + (dessous ? h + e : 0), r: 0, s: w / CW, h: Math.min(CH, h / (w / CW)) }; });
    }
    const w = grand ? 100 : trois ? L(70, 94) : seul ? L(69, 86) : L(68, 81), s = w / CW, pas = Math.min(w + 3, (dispo - w) / Math.max(1, par - 1)), arc = (n > 7 ? 1.8 : 1) * L(3.5, 5, 3);
    return Array.from({ length: n }, (_, i) => { const u = par > 1 ? (i - (par - 1) / 2) / ((par - 1) / 2) : 0; return { x: c - w / 2 + (i - (par - 1) / 2) * pas, y: g.mainY + (trois ? L(6, 20, 9) : L(4, 11, 9)) + u * u * arc * 1.6, r: u * arc, s, h: CH }; });
  };
  g.valider = { x: c + ew / 2 + L(12, 14, 20), y: moiY + eh - L(54, 54, 64), w: 0, h: L(52, 52, 56) }; g.valider.w = grand ? 200 : W - g.valider.x - L(10, 14);
  g.message = { x: grand ? zx : L(0, 6), y: moiY + eh - L(51, 51, 60) };
  // Several possible moves: the first one stands where Confirm does, the others in place of the bubble and your name. Your case stays in sight.
  const lo = (g.etuis.moi.x - 6 - L(3, 6, 0) - 7 - (grand ? zx + 60 : 0)) / 2; g.choix = [0, 1].map((i) => ({ x: (grand ? zx + 60 : L(3, 6)) + i * (lo + 7), y: moiY + eh - L(64, 66, 68), w: lo, h: L(62, 64, 66) }));
  g.feuille = { x: grand ? zx : 0, y: g.phrase.y - L(6, 10), w: grand ? zw : W, h: H - g.phrase.y + L(6, 10) };
  g.menu = { x: grand ? gx0 : L(0, 8), y: haut + L(2, 10) };
  g.indice = { x: grand ? W - gx0 - 92 : W - L(seul ? 64 : 74, 72), y: haut + L(-6, -2), w: L(72, 72, 88), h: L(48, 52, 64) };
  // The scores: us and them with four players; one each with two and three. `gain`: where points won or lost pop up, under the token.
  g.scores = { x: grand ? gx0 + 62 : trois ? L(56, 64) : L(52, 62) - (seul ? L(8, 10, 4) : 0), y: haut + L(2, 10), pas: trois ? L(68, 72, 84) : seul ? L(44, 46, 74) : L(46, 48, 56), gain: !grand && k < 0.4 ? 37 : 59, max: seul && !grand ? cf - B * 0.3 : W };
  // What you lost: the print of your build, in its place; the stolen card, against your case.
  g.perdus = { bloc: { x: c - wM / 2, y: yC, w: wM, h: hC }, carte: { droite: g.etuis.moi.x - L(3, 3, 8), y: moiY - L(4, -4, -6) } };
  // The table: its width far away and on your side, the height of its shoulders.
  g.table = grand ? { y: trois ? coteY - 44 : hautV + Bh * 0.8, x1: c - 350, x2: c - 530, epaule: coteY + 30, bas: bas - 60, r: 120 } : { y: trois ? coteY - L(10, 14) : hautV + Bh * 0.8, x1: L(40, 46), x2: 3, epaule: Math.max(z.y - L(40, 60), hautV + Bh * 0.8 + 34), bas: g.mainY + L(64, 78), r: 74 };
  // The old table: the glass and the ashtray, where nothing is ever played. Drawn 60x78 and 70x44, their foot at `y`.
  const so = grand ? 1.3 : L(0.54, 0.58), sd = L(0.52, 0.56), entre = (g.etuis.gauche.x + ew + g.etuis.droite.x) / 2;
  g.objets = grand ? { verre: { x: zx - 104, y: g.phrase.y + 40, s: so }, cendrier: { x: zx + zw + 24, y: g.phrase.y + 40, s: so } }
    : seul ? { verre: { x: L(50, 52), y: zy - 5, s: sd }, cendrier: { x: L(86, 88), y: zy - 5, s: sd } } : { verre: { x: entre - 65 * so, y: zy - L(6, 10), s: so }, cendrier: { x: entre - 1, y: zy - L(6, 10), s: so } };
  // The light: a round one behind whoever plays; for you, behind your case and your hand.
  const vu = { gauche: !seul, droite: !seul, face: !trois, moi: true };
  g.sieges = (['droite', 'face', 'gauche'] as const).filter((q) => vu[q]);
  g.foyers = { r: B * 0.5, moi: { x: c, y: g.mainY + L(40, 56, 60), rx: grand ? 380 : W * 0.44, ry: L(76, 100, 120) } } as Geometrie['foyers'];
  for (const q of ['gauche', 'face', 'droite'] as const) g.foyers[q] = { x: g.bustes[q].x + B / 2, y: g.bustes[q].y + Bh * 0.37 };
  const lx = grand ? 420 : W * 0.5, ly = grand ? 230 : H * 0.22, vers = (q: Autre, a: number) => ({ x: q === 'face' ? cf : g.bustes[q].x + B * (q === 'gauche' ? 0.75 : 0.25) + (grand ? 0 : q === 'gauche' ? 20 : -20), y: g.bustes[q].y + Bh * 0.6, rx: lx, ry: ly, a });
  g.lumieres = { centre: { x: c, y: H * 0.4, rx: Math.min(W * 0.78, 760), ry: H * 0.42, a: 14 }, moi: { x: c, y: bas - H * 0.07, rx: grand ? 520 : W * 0.7, ry: ly, a: 12 }, droite: vers('droite', -9), face: vers('face', 22), gauche: vers('gauche', 25) };
  return g;
}

/** The order loose cards take their places in: from the middle outwards for the four that are always there. */
const MILIEU = [1, 2, 0, 3];
/** How many places the board shows for these slots: four at least, so that a card laid never moves the others. */
export const placesPour = (slots: number) => Math.max(4, slots);
export const placeDe = (slot: number) => MILIEU[slot] ?? slot;

/** A build does not stretch: in a wide row it is as wide as its cards, against the side of its owner. */
export function ajuster(z: Box, cartes: number, q: Place): Box {
  if (z.w <= 150) return z;
  const s = Math.min((z.h - 12) / CH, 0.62);
  const w = Math.min(z.w, Math.max(132, cartes > 6 ? 0 : 66 + cartes * (CW * s + 3)));
  return { ...z, w, x: q === 'gauche' ? z.x : q === 'droite' ? z.x + z.w - w : z.x + (z.w - w) / 2 };
}

/** The transform of something placed in the game. */
export const forme = (e: { x: number; y: number; s?: number; r?: number }) => `translate(${e.x.toFixed(2)}px, ${e.y.toFixed(2)}px)${e.r ? ` rotate(${e.r.toFixed(2)}deg)` : ''}${e.s === undefined || e.s === 1 ? '' : ` scale(${e.s.toFixed(4)})`}`;
