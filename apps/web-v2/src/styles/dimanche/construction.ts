// What lies on the table: the plates of the builds, the medallion of their owner, the little build that tells a move.
import { CH, CW, lire, pointsDe, type Bati, type Boite, type Camp, type Carte, type Cle } from '../contrat.ts';
import { etoiles, recto } from './carte.ts';

/** The outline of a plate: smooth for our side, scalloped (a scallop every `pas`) for the other. The side reads without the colour. */
export function contour(w: number, h: number, r: number, pas: number) {
  type XY = [number, number];
  r = Math.min(r, h / 2, w / 2);
  if (!pas) return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  const tour = 2 * (w + h - 4 * r) + 2 * Math.PI * r, n = Math.round(tour / pas), p = tour / n, q = (Math.PI * r) / 2, { sin, cos } = Math, pts: XY[] = [];
  const cotes: [number, (d: number) => XY][] = [[w - 2 * r, (d) => [r + d, 0]], [q, (d) => [w - r + r * sin(d / r), r - r * cos(d / r)]], [h - 2 * r, (d) => [w, r + d]], [q, (d) => [w - r + r * cos(d / r), h - r + r * sin(d / r)]], [w - 2 * r, (d) => [w - r - d, h]], [q, (d) => [r - r * sin(d / r), h - r + r * cos(d / r)]], [h - 2 * r, (d) => [0, h - r - d]], [q, (d) => [r - r * cos(d / r), r - r * sin(d / r)]]];
  for (let i = 0; i < n; i++) { let d = i * p; for (const [l, f] of cotes) { if (d <= l + 1e-6) { pts.push(f(d)); break; } d -= l; } }
  const a = (p * 0.56).toFixed(1), xy = ([x, y]: XY) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return `M${xy(pts[0])}${[...pts.slice(1), pts[0]].map((v) => `A${a} ${a} 0 0 1 ${xy(v)}`).join('')}Z`;
}
/** A plate: the edge of its side, then blue lines (ours) or a tinted middle (theirs). */
function assiette(w: number, h: number, eux: boolean, r: number, k: number) {
  const e = eux ? 3.4 * k : 0, W = w - 2 * e, H = h - 2 * e, R = Math.min(r, H / 2), pas = eux ? 11 * k : 0, bord = contour(W, H, R, pas), dans = (d: number) => contour(W - 2 * d, H - 2 * d, Math.max(3, R - d), 0);
  return `<g transform="translate(${e} ${e})"><path class="tranche-c" d="${bord}" transform="translate(0 ${3 * k})"/><path class="fond-c" d="${bord}"/>${eux
    ? `<path class="creux-c" transform="translate(${5 * k} ${5 * k})" d="${dans(5 * k)}"/>`
    : `<path class="filet-c" stroke-width="${2.2 * k}" transform="translate(${3.6 * k} ${3.6 * k})" d="${dans(3.6 * k)}"/><path class="filet-c" stroke-width="${0.9 * k}" transform="translate(${7.2 * k} ${7.2 * k})" d="${dans(7.2 * k)}"/>`}</g>`;
}
export const PAQUET = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.500" y="1.200" width="9" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.700"/><rect x="1.500" y="4" width="9" height="11" rx="2" fill="currentColor"/></svg>';
/** Somebody's face in a medallion: the drawing of their bust, closer. */
export const medaille = (perso: Cle, cl: string, toi: string) => (perso === 'moi' ? `<span class="medaille toi ${cl}">${toi}</span>` : `<span class="medaille de-${perso} ${cl}"><svg viewBox="12 0 94 94" aria-hidden="true"><use href="#vis-${perso}"/></svg></span>`);

/** A build: whose (medallion), its value, its cards, its stars at the corner. Locked, its VALUE is on a screwed enamel plate,
    like the number of a house: it will not change any more. Nothing says "forbidden", since it can still be taken. */
export function construction({ perso, camp, valeur, cartes, bloquee }: Bati, z: Boite, serre: boolean, toi: string) {
  const { w, h } = z, grand = h > 54, large = w > 150, n = cartes.length, pw = large ? 50 : grand ? 37 : 34;
  // Whole cards, with the shape of a real one: side by side while they keep 34 px, else each one covers a little of the one before.
  const x0 = pw - 1, sm = Math.min((h - (grand ? 12 : 5)) / CH, 0.62, Math.max(0.4, (w - x0 - 8 - 2 * n) / (Math.max(2, n) * CW))), cw = CW * sm;
  const place = w - x0 - cw - 8, resume = n > (large ? 6 : 3), pts = cartes.reduce((a, c) => a + pointsDe(c), 0), pas = Math.min(cw + 3, place / Math.max(1, n - 1)), y = (h - CH * sm) / 2;
  const montrees = resume ? [] : cartes, debut = x0 + Math.max(0, (place - pas * (n - 1)) / 2);
  // The rank in the middle, as large as the card allows. Covered by the next one, it goes to the left, inside the strip in sight.
  const bande = pas / sm < CW - 8 ? pas / sm - 6 : 0;
  const petite = (c: Carte, i: number) => {
    const dix = lire(c).v === '10', vue = i < n - 1 ? bande : 0, rang = vue ? Math.min(dix ? 60 : 68, vue / (dix ? 0.82 : 0.6)) : dix ? 60 : 68;
    return `<span class="petite${vue ? ' couverte' : ''}" style="--rang:${rang.toFixed(1)}px;left:${debut + i * pas}px;top:${y}px;transform:scale(${sm})">${recto(c, CH, false, '', true)}</span>`;
  };
  const vh = bloquee ? (grand ? 38 : 30) : h, pl = grand ? 6 : 4;
  const val = bloquee
    ? `<span class="valeur fermee${valeur === 10 ? ' dix' : ''}" style="left:${pl}px;top:${h - vh - (grand ? 8 : 5)}px;width:${pw - pl - (large ? 6 : 1)}px;height:${vh}px;font-size:${large ? 31 : grand ? 26 : 22}px"><i></i><i></i><i></i><i></i><b>${valeur}</b></span>`
    : `<span class="valeur${valeur === 10 ? ' dix' : ''}" style="left:${grand ? 2 : 3}px;width:${pw}px;height:${h}px;padding-top:${grand ? 8 : serre && perso === 'moi' ? 14 : 8}px;font-size:${large ? 39 : grand ? 32 : serre && perso === 'moi' ? 24 : 26}px">${valeur}</span>`;
  return {
    html: `<span class="languette"></span><svg class="carton" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true">${assiette(w, h, camp === 'eux', grand ? 24 : 18, grand ? 1 : 0.85)}</svg>${val}${montrees.map(petite).join('')}${resume ? `<span class="paquet" style="top:${y}px;height:${CH * sm}px">${PAQUET}<b>${n}</b></span>` : ''}${etoiles(pts, 'au-coin')}${medaille(perso, `${grand ? '' : 'petite-medaille'} ${perso === 'moi' && serre ? 'basse' : ''}`, toi)}`,
    places: montrees.map((c, i) => ({ c, x: debut + i * pas, y, s: sm, r: 0 })),
  };
}

export const mini = (perso: Cle, camp: Camp, v: number) => `<span class="mini de-${perso}"><svg width="27" height="24" viewBox="0 0 27 24" aria-hidden="true">${camp === 'eux' ? `<path class="fond-c trait-c" d="${contour(22.5, 18.5, 8, 7.2)}" transform="translate(2.250 2.250)"/>` : `<path class="fond-c trait-c" d="${contour(25.4, 21.4, 8, 0)}" transform="translate(.8 .8)"/>`}</svg><b>${v}</b></span>`;
