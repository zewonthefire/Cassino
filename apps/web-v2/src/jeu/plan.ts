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
/** A card of your hand, always whole; `r`: its tilt in degrees. In a fan, `serre`: the next one covers its right edge. */
export interface PoseMain extends Pose {
  r: number;
  serre: boolean;
  /** The rest in two rows only. `t`, `u`: how far a finger may land beside it and above it, before `s`. */
  rang?: 'haut' | 'bas';
  t?: number;
  u?: number;
  /** The lower row covers its foot; it covers the foot of the upper row. */
  couvert?: boolean;
  devant?: boolean;
  /** Chosen: how much it rises. */
  leve: number;
  /** And how much the cards that covered it go down. */
  pousse?: number;
}
/** A loose card is always whole, with the shape of a real one. `t`: how far a finger may land beside it, before `s`; `serre`: a tight row. */
export interface PoseLibre extends Pose {
  r: number;
  t: number;
  serre: boolean;
}
/** What already stands on your own row: a build, whose value (`tete` wide) is never covered, or the print of one. */
export interface Occupe extends Box {
  tete: number;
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
  /** How much the whole game is enlarged on the glass (`cadre`). */
  loupe: number;
  /** The smallest letters: 14 px on the glass, even when a low window reduces the game. */
  petit: number;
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
  /** Places of `n` loose cards: the same four up to four cards, so that nothing moves when one is laid or leaves. */
  libres: (n: number) => PoseLibre[];
  /** With three and four players, past a full row: loose cards take your own row too. */
  pleine: (n: number) => boolean;
  /** Your own row while you compose: `k` cards you are stealing, or the card to lay when the row is full. `ici`: what is on it; `depuis`: where its free part begins. */
  tonRang: (n: number, k: number, ici?: Occupe | null, depuis?: number) => (Pose & { r: number })[];
  /** Your own build, which makes room when `n` loose cards need your row. */
  rangMoi: (n: number) => Box;
  /** Its frame when `k` stolen cards wait beside it: from two on its own cards tighten, so that each stolen one shows its figure and its suit. */
  aCote: (bloc: Box, n: number, k: number) => Box;
  main: (n: number) => PoseMain[];
  valider: Box;
  /** Where up to three possible moves stand: the first one is under the finger that would confirm, and the bubble always keeps its place. */
  reponses: (n: number) => Box[];
  message: Point;
  feuille: Box;
  menu: Point;
  indice: Box;
  /** `court`: no room under a token, points jump on its corner. */
  scores: { x: number; y: number; pas: number; gain: number; court: boolean; max: number };
  /** What was taken from you: the print of your build, and your stolen cards on its left. */
  perdus: { bloc: Box; cartes: { x: number; y: number; h: number } };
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
  // A tablet: the high phone, enlarged. Under 360 wide, a page enlarged by its reader or a very small phone: the 360 one, reduced.
  // Below 560 high the game keeps its height and the page scrolls.
  const z = w >= 600 && h > 844 ? borne(Math.min(w / 480, h / 844), 1, 1.7) : Math.min(1, w / 360);
  return { W: Math.min(w / z, 480), H: Math.max(560, h / z), z, grand: false };
}
export const isWide = () => typeof innerWidth !== 'undefined' && ecranLarge(innerWidth, innerHeight);

export const meets = (a: Box, b: Box, air = 0) => a.x < b.x + b.w + air && b.x < a.x + a.w + air && a.y < b.y + b.h + air && b.y < a.y + a.h + air;

export function geometrie(W: number, H: number, n = 4, grand = false, loupe = 1): Geometrie {
  const k = grand ? 1 : borne((H - 560) / 284, 0, 1), L = (a: number, b: number, d = b) => (grand ? d : a + (b - a) * k), c = W / 2;
  // Filled field by field, in the order of the mock-up.
  const g = { W, H, k, c, n, grand, loupe, L } as Geometrie, seul = n === 2, trois = n === 3, haut = grand ? Math.max(0, (H - 760) / 2) : 0, bas = grand ? H - haut : H;
  // The bottom, from your chair to the middle: your hand, your case, the sentence.
  const ew = L(55, 62, 70), eh = L(61, 73, 84);
  g.etui = { w: ew, h: eh, devant: L(34, 42, 47) };
  g.mainY = bas - (grand ? 172 : trois ? L(118, 176) : seul ? L(112, 150) : L(110, 142));
  const moiY = g.mainY - eh - L(1, 2, 8);
  g.phrase = { x: grand ? c - 310 : 8, w: grand ? 620 : W - 16, y: moiY - L(27, 33, 38), h: L(26, 30, 32) };
  // The busts. `B` is the width of the drawing; the face is a little more than half of it.
  const B = grand ? 146 : seul ? L(104, 144) : trois ? L(96, 118) : Math.max(L(96, 116), W >= 390 ? 110 : 0), Bh = (B * 112) / 120, debord = grand ? 0 : L(27, 32);
  const hautV = haut + (seul ? L(-2, 26, 8) : L(-3, 12, 8)), coteY = haut + (trois ? L(82, 96, 128) : L(83, 196, 196)), zw = grand ? 620 : W - 2 * L(8, 12), zx = c - zw / 2;
  g.petit = L(14, 14, 17.6); g.B = B; g.Bh = Bh;
  const gx0 = grand ? zx - 26 - ew - 10 - B : -debord; // the bust on the left; the one on the right is its mirror
  // Two players on a phone: whoever sits across moves to the right with their case, so that both tokens and their names stand on the left without touching their head.
  const cf = c + (seul && !grand ? L(14, 16) : 0);
  g.bustes = { face: { x: cf - B / 2, y: hautV }, gauche: { x: gx0, y: coteY }, droite: { x: W - B - gx0, y: coteY } };
  // The cases, against each person, on the side of the middle; yours in the centre, in front of your hand.
  const ex = gx0 + B + L(4, 6, 10), basCote = coteY + Bh - eh;
  const pose = basCote + L(2, 1, 0); // on a low phone, a little closer to the board: the traces above keep their room
  g.etuis = { gauche: { x: ex, y: pose }, droite: { x: W - ex - ew, y: pose }, face: { x: cf + B / 2 + (grand ? 8 : seul ? -4 : -1), y: hautV + Bh - eh }, moi: { x: c - ew / 2, y: moiY } };
  g.sp = L(47, 53, 60) / CW;
  g.tas = Object.fromEntries(Object.entries(g.etuis).map(([q, e]) => [q, { x: e.x + (ew - CW * g.sp) / 2 - 1.5, y: e.y + 3 }])) as Geometrie['tas'];
  // A name stands on its middle (`x`) or ends at `droite`.
  const nx = grand ? gx0 + B / 2 : L(26, 42);
  g.noms = { gauche: { x: nx, y: coteY - L(17, 19, 22) }, droite: { x: grand ? W - nx : W - L(38, 43), y: coteY - L(17, 18, 22) }, face: { x: g.etuis.face.x + ew / 2, y: g.etuis.face.y - L(19, 20, 22) }, moi: { droite: g.etuis.moi.x - L(5, 5, 9), y: moiY + eh - L(25, 28, 28) } };
  // The trace of the last move: against each one's case, and in front of whoever sits across, like a sign.
  g.traces = { gauche: { x: ex - L(21, 27), large: c - ex + L(21, 27) - 2, y: basCote - L(24, 31) }, droite: { droite: W - ex + L(21, 27), large: c - ex + L(21, 27) - 12, y: basCote - L(24, 31) }, face: { milieu: cf, max: g.etuis.face.x - 3, y: hautV + Bh - L(24, 7, 14) } };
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
  const pad = L(8, 12, 14), gx = L(5, 8, 10), gy = L(4, 9, 9), x0 = z.x + pad, iw = z.w - 2 * pad, hA = L(44, 66, 66), hC = L(45, 60, 67), reste = z.h - 2 * pad - 2 * gy - hA;
  // Top row: one build for each of the others, on their side. Middle row: the loose cards. Bottom row: yours, and the cards you play.
  const nb = n - 1, wA = seul ? Math.min(iw, L(190, 210, 230)) : (iw - (nb - 1) * gx) / nb, yA = z.y + pad, yB = yA + hA + gy, hB = reste - hC, yC = yB + hB + gy, wM = seul ? L(150, 180, 190) : L(110, 122, 170);
  g.blocs = { gauche: { x: x0, y: yA, w: wA, h: hA }, face: { x: c - wA / 2, y: yA, w: wA, h: hA }, droite: { x: x0 + iw - wA, y: yA, w: wA, h: hA }, moi: { x: c - wM / 2, y: yC, w: wM, h: hC } };
  g.prises.moi = { x: c, y: yC + hC / 2 + (grand ? 0 : 1), s: L(0.4, 0.55, 0.55) };
  if (seul) g.prises.face = { x: c, y: yA + hA / 2, s: sf }; // two players: each one's capture opens on their own row of the play area
  // A loose card always has the shape of a real one, whole: the row gives its height, its width follows. A narrow one is touched over 50 px, in the space around it.
  const col = grand ? 6 : 5, wMax = grand ? 92 : seul ? 80 : 72, taille = (hr: number, w: number) => { const h = Math.min(hr, (w * CH) / CW); return { h, w: (h * CW) / CH, s: h / CH, serre: h < (w * CH) / CW - 1 }; };
  const marge = (f: { w: number; s: number }, pas: number) => Math.max(0, Math.min(50, pas) - f.w) / 2 / f.s;
  const colonnes = (m: number, y: number, hr: number, large: number): PoseLibre[] => { const f = taille(hr, large), e = Math.min(16, (iw - m * f.w) / Math.max(1, m - 1)), x = c - (m * f.w + (m - 1) * e) / 2; return Array.from({ length: m }, (_, i) => ({ x: x + i * (f.w + e), y: y + (hr - f.h) / 2, r: 0, s: f.s, t: marge(f, f.w + e), serre: f.serre })); };
  const rangs = (n: number): { places: PoseLibre[]; moi?: Box } => {
    if (seul && !grand) { // two players on a phone: a row of four, then two rows; five to a row from the ninth card
      const m = n > 8 ? Math.ceil(n / 2) : 4, w = Math.min(wMax, (iw - (m - 1) * gx) / m);
      if (n <= 4) return { places: colonnes(4, yB, hB, w) };
      const hr = (hB - gy) / 2; return { places: [...colonnes(m, yB, hr, w), ...colonnes(m, yB + hr + gy, hr, w)] };
    }
    if (n <= col) { const m = Math.max(4, n); return { places: colonnes(m, yB, hB, Math.min(wMax, (iw - (m - 1) * gx) / m)) }; }
    // Past a full row, the bottom row serves too, around your build.
    const hr = reste / 2, w = Math.min(wMax, (iw - (col - 1) * gx) / col), haut5 = colonnes(col, yB, hr, w), f = taille(hr, w), y2 = yB + hr + gy, r = n - col, gauche = Math.ceil(r / 2);
    const e = haut5[1].x - haut5[0].x - f.w, pas = Math.min(f.w + e, (iw - wM - 2 * gx) / r), bord = Math.max(gx, pas - f.w), rang = (k: number) => (k ? (k - 1) * pas + f.w + bord : 0), xb = c - (rang(gauche) + wM + rang(r - gauche)) / 2, hb = Math.min(hr, L(60, 60, 66));
    const moi = { x: xb + rang(gauche), y: y2 + (hr - hb) / 2, w: wM, h: hb };
    return { moi, places: [...haut5, ...Array.from({ length: r }, (_, i) => ({ x: i < gauche ? xb + i * pas : xb + rang(gauche) + wM + bord + (i - gauche) * pas, y: y2 + (hr - f.h) / 2, r: 0, s: f.s, t: marge(f, pas), serre: f.serre }))] };
  };
  g.libres = (n) => rangs(n).places;
  g.rangMoi = (n) => rangs(n).moi ?? g.blocs.moi;
  g.pleine = (n) => n > col && !(seul && !grand);
  // Beside your build or its print, on its cards only when there is no other way, never on its value. A full board: in the place of your build, or on its cards.
  g.tonRang = (n, k, ici, depuis = 0) => {
    const s = g.prises.moi.s, w = CW * s, serre = g.pleine(n), b = g.rangMoi(n), y = serre ? b.y + (b.h - CH * s) / 2 : g.prises.moi.y - (CH * s) / 2;
    const x2 = serre ? b.x + b.w - (ici ? L(11, 14, 14) : 3) : z.x + z.w - pad, x1 = ici ? borne(x2 - w - L(17, 20, 30) * (k - 1), ici.x + ici.tete, ici.x + ici.w + L(12, 16, 16)) : serre ? b.x + 3 : Math.max(z.x + pad + 4, depuis);
    const pas = Math.min(w + (serre ? 6 : 12), (x2 - x1 - w) / Math.max(1, k - 1)), tout = (k - 1) * pas + w, x = ici ? x1 : borne(c - tout / 2, x1, x2 - tout);
    return Array.from({ length: k }, (_, i) => ({ x: x + i * pas, y, s, r: 0 }));
  };
  g.aCote = (bloc, n, k) => {
    if (k < 2 || g.pleine(n)) return bloc;
    const fin = z.x + z.w - pad - (k * CW * g.prises.moi.s + 2 * (k - 1) + L(12, 16, 16)), w = borne(fin - bloc.x, Math.min(bloc.w, 150), bloc.w);
    // Under 150 px wide a build no longer shows its cards: it moves aside instead, as far as the edge of the board.
    return { ...bloc, w, x: Math.min(bloc.x, Math.max(z.x + pad, fin - w)) };
  };
  // The hand: a gentle fan up to seven cards; past that, on a phone, two straight rows. Cards are always whole, 84 by 118.
  // In two rows, the lower one covers the foot of the upper one (`couvert`) when both do not fit: 45 px of it stay in sight at least.
  g.main = (n: number) => {
    const deux = n > 7 && !grand, par = deux ? Math.ceil(n / 2) : n, dispo = grand ? 900 : W - 2 * L(8, 10);
    if (deux) {
      const y = g.mainY + L(1, 4), A = bas - L(2, 4) - y, w = Math.min(68, (dispo - (par - 1) * 3) / par, ((A / 1.66) * CW) / CH, ((A - 45) * CW) / CH), s = w / CW, h = CH * s, o = Math.min(h + 4, A - h), pas = Math.min(w + 16, (dispo - w) / (par - 1)), y0 = y + (A - h - o) / 2;
      // One card fewer below: each upper card shows its foot between two lower ones, and is touched there; beside a lower card, only further down.
      // Chosen in the upper row, a card shows whole: it rises a little (`leve`), never near the answers above; the lower cards that covered it go down (`pousse`); their rank stays in sight.
      const couvert = o < h, pousse = couvert ? h - o - 1 : 0;
      return Array.from({ length: n }, (_, i) => { const dessous = i >= par, r = dessous ? i - par : i, nb = dessous ? n - par : par; return { x: c - w / 2 + (r - (nb - 1) / 2) * pas, y: y0 + (dessous ? o : 0), r: 0, s, t: (pas - w) / 2 / s, u: !dessous ? 4 / s : couvert && nb < par ? (o - h) / s : 0, rang: dessous ? 'bas' : 'haut', couvert: couvert && !dessous, devant: couvert && dessous, leve: dessous ? 4 : 2, pousse, serre: false } satisfies PoseMain; });
    }
    // Seven cards on a phone: the fan goes almost to the edges and its cards tighten; each one shows 48 px.
    const plein = !grand && par === 7, place = plein ? W - 10 : dispo, w = Math.min(grand ? 100 : trois ? L(70, 94) : seul ? L(69, 86) : L(68, 81), plein ? place - 6 * 48.5 : 1e3), s = w / CW, pas = Math.min(w + 3, (place - w) / Math.max(1, par - 1)), arc = (n > 7 ? 1.8 : 1) * L(3.5, 5, 3);
    return Array.from({ length: n }, (_, i) => { const u = par > 1 ? (i - (par - 1) / 2) / ((par - 1) / 2) : 0; return { x: c - w / 2 + (i - (par - 1) / 2) * pas, y: g.mainY + (trois ? L(6, 20, 9) : L(5, 11, 9)) + u * u * arc * 1.6, r: u * arc, s, leve: L(5, 12), serre: pas < (menue(g, s) ? 100 : 81) * s && i < par - 1 }; });
  };
  // Confirm and the other answers keep 12 px from the cards, the chosen one risen: a finger that misses a card plays nothing.
  const pied = g.mainY - L(13, 14, 19), hv = L(48, 52, 56), yv = pied - hv, vx = c + L(37, 43, 54);
  g.valider = { x: vx, y: yv, w: grand ? 200 : W - vx - L(10, 14), h: hv };
  g.message = { x: grand ? zx : L(0, 6), y: yv + (hv - rond(grand)) / 2 };
  // Several possible moves: the first one stands where Confirm does, the second one between the bubble and your case. On a phone a third one shares
  // the place of the first; on a computer the room on the left is enough for two.
  const gx1 = g.message.x + rond(grand) + L(6, 8, 10), large = g.etuis.moi.x - L(4, 5, 9) - gx1, dx = g.etuis.moi.x + ew + L(3, 5), dw = (W - L(4, 9) - dx - 8) / 2;
  const at = (x: number, w: number): Box => ({ x, y: yv, w, h: hv }), demi = (large - 8) / 2;
  g.reponses = (m) => (m < 3 ? [g.valider, at(gx1, large)].slice(0, m) : grand ? [g.valider, at(gx1, demi), at(gx1 + demi + 8, demi)] : [at(dx + dw + 8, dw), at(dx, dw), at(gx1, large)]);
  g.feuille = { x: grand ? zx : 0, y: g.phrase.y - L(6, 10), w: grand ? zw : W, h: H - g.phrase.y + L(6, 10) };
  g.menu = { x: grand ? gx0 : L(0, 8), y: haut + L(2, 10) };
  g.indice = { x: grand ? W - gx0 - 92 : W - L(seul ? 64 : 74, 72), y: haut + L(-6, -2), w: L(72, 72, 88), h: L(48, 52, 64) };
  // The scores: us and them with four players; one each with two and three. `gain`: where points won or lost pop up, under the token.
  g.scores = { x: grand ? gx0 + 62 : trois ? L(56, 64) : L(52, 62) - (seul ? L(8, 10, 4) : 0), y: haut + L(2, 10), pas: trois ? L(68, 72, 84) : seul ? L(44, 46, 74) : L(46, 48, 56), gain: L(57, 59, 59), court: !grand && (trois || k < 0.5), max: seul && !grand ? cf - B * 0.3 : W };
  // What you lost: the print of your build, in the middle of your row; the stolen cards, on its left.
  const wP = L(106, 118, 170); g.perdus = { bloc: { x: c - wP / 2, y: yC, w: wP, h: hC }, cartes: { x: z.x + L(4, 5, 14), y: yC, h: hC } };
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

/** Between these heights, is the case of whoever sits across in the way, on the right of the screen? */
export const besideCase = (g: Geometrie, top: number, bottom: number) => !g.grand && g.n !== 3 && bottom > g.etuis.face.y && top < g.etuis.face.y + g.etui.h;

/** How many places the board shows for these slots: four at least, so that a card laid never moves the others. */
export const placesPour = (slots: number) => Math.max(4, slots);
/** From the middle outwards. */
const MILIEU = [1, 2, 0, 3];
/**
 * The place of a slot among those of `n` cards. Slots are taken in order (partie.ts); the first four go from the middle of
 * the first row outwards, and a card never changes row when the board makes room.
 */
export function placeDe(slot: number, places: readonly Pose[]): number {
  if (slot < 4) return MILIEU[slot];
  const row = places.findIndex((p) => Math.abs(p.y - places[0].y) > 4);
  if (row < 0) return slot;
  // Two equal rows: four in the second one, then the ends.
  if (places.length === 2 * row) return slot < 8 ? row + MILIEU[slot - 4] : slot % 2 ? row + (slot - 1) / 2 : slot / 2;
  // A full row, then your own row: one card on the left of your build, one on the right, and so on.
  if (slot < row) return slot;
  const k = slot - row;
  return k % 2 ? row + Math.ceil((places.length - row) / 2) + (k - 1) / 2 : row + k / 2;
}

/** A build does not stretch: in a wide row it is as wide as its cards, against the side of its owner. */
export function ajuster(z: Box, cartes: number, q: Place): Box {
  if (z.w <= 150) return z;
  const s = Math.min((z.h - 12) / CH, 0.62);
  const w = Math.min(z.w, Math.max(132, cartes > 6 ? 0 : 66 + cartes * (CW * s + 3)));
  return { ...z, w, x: q === 'gauche' ? z.x : q === 'droite' ? z.x + z.w - w : z.x + (z.w - w) / 2 };
}

/** A small card: its classes, and the size of its figure (`--rang` in the look). */
export interface Petite {
  cl: string;
  rang: string;
}
/**
 * A card under 59 px wide on the glass would have a figure lower than 16 px: it is drawn "menue", with a larger rank and
 * suit. Under 38 px, "etroite" too: a "10" takes the whole width, its small suit goes. Null: the usual drawing.
 */
export const menue = (g: Geometrie, s: number): Petite | null => (s * g.loupe < 0.7 ? { cl: s * g.loupe < 0.45 ? 'menue etroite' : 'menue', rang: `${Math.max(54, 25.4 / g.loupe / s).toFixed(1)}px` } : null);

/**
 * The card on top of a pile. It can be stolen, so its value reads as well as that of a loose card: 16 px high at least, at every
 * size. Always the small drawing; its star stands beside the suit (`tas`), for the case hides the foot of the card.
 */
export const dessus = (g: Geometrie): Petite => ({ cl: 'menue tas', rang: `${(Math.max(g.L(26.4, 28, 30), g.grand ? 28 / g.loupe : 0) / g.sp).toFixed(1)}px` });

/** The transform of something placed in the game. */
export const forme = (e: { x: number; y: number; s?: number; r?: number }) => `translate(${e.x.toFixed(2)}px, ${e.y.toFixed(2)}px)${e.r ? ` rotate(${e.r.toFixed(2)}deg)` : ''}${e.s === undefined || e.s === 1 ? '' : ` scale(${e.s.toFixed(4)})`}`;
