// A build is a paper pocket: a big label with its value, a low front, the cards slipped behind. Its owner's medallion, and
// the little build that tells a move.
import { CH, pointsDe, type Bati, type Boite, type Camp, type Cle } from '../contrat.ts';
import { cachee, rangee, type Chiffres } from '../petites.ts';
import { etoiles, recto } from './carte.ts';
import { portrait } from './bustes.ts';
import { bordure, feuillet, sousBock } from './feuille.ts';

export const PAQUET = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.200" y="1.200" width="9.300" height="11.200" rx="1.400" fill="none" stroke="currentColor" stroke-width="1.800"/><rect x="1.400" y="3.800" width="9.300" height="11.200" rx="1.400" fill="currentColor"/></svg>';
/** Somebody's face in a medallion: the drawing of their bust, closer. */
export const medaille = (perso: Cle, cl: string, toi: string) => (perso === 'moi' ? `<span class="medaille toi ${cl}">${toi}</span>` : `<span class="medaille de-${perso} ${cl}">${portrait(perso)}</span>`);

/** Caprasimo. */
export const CHIFFRES: Chiffres = { haut: 0.65, dessus: 0.2, large: { chiffre: 0.57, as: 0.79, dix: 1.06 }, usuel: 64 };

/** A build: whose (medallion), its value, its cards, its stars at the corner. Locked, its VALUE is on a plate pinned at its
    four corners: it will not change any more. Nothing says "forbidden", since it can still be taken. */
export function construction({ perso, camp, valeur, cartes, bloquee }: Bati, z: Boite, serre: boolean, toi: string) {
  const { w, h } = z, grand = h > 54, large = w > 150, n = cartes.length, pw = large ? 50 : grand ? 38 : 35, festons = camp === 'eux';
  // Whole cards, with the shape of a real one: they stand behind a low band, high enough to show the edge of the side.
  const bas = grand ? 11 : 5.5, x0 = pw + (festons ? 3 : 2), resume = n > (large ? 6 : 3), pts = cartes.reduce((a, c) => a + pointsDe(c), 0);
  const rang = rangee(resume ? [] : cartes, { x0, x1: w - 6, y0: 1, y1: h - bas + 1 }, CHIFFRES, festons ? 3 : 1, cachee(pts, perso, serre)), paquet = Math.min(CH * 0.5, h - bas);
  // The back of the pocket: dark inside, its cut edge in the colour of whoever owns it, seen on the dark board; the cards;
  // then its front: the label on the left, a low band on the right.
  const m = festons ? 3 : 0.5, r = festons ? 2.4 : 2, dos = bordure([[m, 7], [w - m, 6], [w - m, h - m], [m, h - m]], festons), dedans = bordure([[m + r, 7 + r], [w - m - r, 6 + r], [w - m - r, h - m - r], [m + r, h - m - r]], festons, 7), vb = h - bas;
  const devant = bordure([[m, 3], [pw, 4], [pw + (festons ? 0 : 0.6), vb], [w - m, vb + 0.8, 5], [w - m - 0.4, h - m], [m + 0.5, h - m]], festons, 8);
  const vh = bloquee ? (grand ? 38 : 30) : h, pl = grand ? 6 : 5, dessin = (cl: string, d: string) => `<svg class="carton ${cl}" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true">${d}</svg>`;
  const val = bloquee
    ? `<span class="valeur fermee${valeur === 10 ? ' dix' : ''}" style="left:${pl}px;top:${h - vh - (grand ? 7 : 5)}px;width:${pw - pl - (large ? 5 : 1)}px;height:${vh}px;font-size:${large ? 31 : grand ? 27 : 23}px"><i></i><i></i><i></i><i></i><b>${valeur}</b></span>`
    : `<span class="valeur${valeur === 10 ? ' dix' : ''}" style="left:${grand ? 1 : 1.5}px;width:${pw}px;height:${h}px;padding-top:${grand ? 13 : serre && perso === 'moi' ? 16 : 11}px;font-size:${large ? 39 : grand ? 33 : serre && perso === 'moi' ? 24 : 26}px">${valeur}</span>`;
  return {
    html: `<span class="languette"></span>${dessin('dos-pochette', `<path class="fond-c" d="${dos}"/><path class="tranche-c" d="${dedans}"/><path d="${dedans}" fill="#2A0A1C" opacity=".34"/>`)}${rang.cartes.map((x) => `<span class="petite" style="${x.style}">${recto(x.c, CH, false, '', true)}</span>`).join('')}${resume ? `<span class="paquet" style="left:${x0 + (w - x0 - paquet * 0.71 - 10) / 2}px;top:${h - bas + 1 - paquet}px;width:${paquet * 0.71}px;height:${paquet}px">${PAQUET}<b>${n}</b></span>` : ''}${dessin('', feuillet(devant))}${val}${etoiles(pts, 'au-coin')}${medaille(perso, `${grand ? '' : 'petite-medaille'} ${perso === 'moi' && serre ? 'basse' : ''}`, toi)}`,
    places: rang.cartes.map(({ c, x }) => ({ c, x, y: rang.y, s: rang.s, r: 0 })),
  };
}

export const mini = (perso: Cle, camp: Camp, v: number) => `<span class="mini de-${perso}"><svg width="27" height="24" viewBox="0 0 27 24" aria-hidden="true">${feuillet(sousBock(26, 22, camp === 'eux', 6), 1.6)}</svg><b>${v}</b></span>`;
