// A build is a paper pocket: a big label with its value, a low front, the cards slipped behind. Its owner's medallion, and
// the little build that tells a move.
import { CH, CW, pointsDe, type Bati, type Boite, type Camp, type Cle } from '../contrat.ts';
import { etoiles, recto } from './carte.ts';
import { portrait } from './bustes.ts';
import { bordure, feuillet, sousBock } from './feuille.ts';

export const PAQUET = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.200" y="1.200" width="9.300" height="11.200" rx="1.400" fill="none" stroke="currentColor" stroke-width="1.800"/><rect x="1.400" y="3.800" width="9.300" height="11.200" rx="1.400" fill="currentColor"/></svg>';
/** Somebody's face in a medallion: the drawing of their bust, closer. */
export const medaille = (perso: Cle, cl: string, toi: string) => (perso === 'moi' ? `<span class="medaille toi ${cl}">${toi}</span>` : `<span class="medaille de-${perso} ${cl}">${portrait(perso)}</span>`);

/** A build: whose (medallion), its value, its cards, its stars at the corner. Locked, its VALUE is on a plate pinned at its
    four corners: it will not change any more. Nothing says "forbidden", since it can still be taken. */
export function construction({ perso, camp, valeur, cartes, bloquee }: Bati, z: Boite, serre: boolean, toi: string) {
  const { w, h } = z, grand = h > 54, large = w > 150, n = cartes.length, pw = large ? 50 : grand ? 38 : 35, festons = camp === 'eux';
  // Whole cards, with the shape of a real one: they stand behind a low band, high enough to show the edge of the side.
  const bas = grand ? 11 : 7, y = 1, sm = (h - bas) / CH, x0 = pw + (festons ? 4 : 2), cw = CW * sm, place = w - x0 - cw - 7;
  const resume = n > (large ? 6 : 3), pts = cartes.reduce((a, c) => a + pointsDe(c), 0), pas = Math.min(cw + 3, place / Math.max(1, n - 1)), couverte = pas < cw - 8 * sm, debut = x0 + Math.max(0, (place - pas * (n - 1)) / 2), montrees = resume ? [] : cartes;
  // The back of the pocket, darker; the cards; then its front: the label on the left, a low band on the right.
  const m = festons ? 3 : 0.5, dos = bordure([[m, 7], [w - m, 6], [w - m, h - m], [m, h - m]], festons), vb = h - bas;
  const devant = bordure([[m, 3], [pw, 4], [pw + (festons ? 0 : 0.6), vb], [w - m, vb + 0.8, 5], [w - m - 0.4, h - m], [m + 0.5, h - m]], festons, 8);
  const vh = bloquee ? (grand ? 38 : 30) : h, pl = grand ? 6 : 5, dessin = (cl: string, d: string) => `<svg class="carton ${cl}" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true">${d}</svg>`;
  const val = bloquee
    ? `<span class="valeur fermee${valeur === 10 ? ' dix' : ''}" style="left:${pl}px;top:${h - vh - (grand ? 7 : 5)}px;width:${pw - pl - (large ? 5 : 1)}px;height:${vh}px;font-size:${large ? 31 : grand ? 27 : 23}px"><i></i><i></i><i></i><i></i><b>${valeur}</b></span>`
    : `<span class="valeur${valeur === 10 ? ' dix' : ''}" style="left:${grand ? 1 : 1.5}px;width:${pw}px;height:${h}px;padding-top:${grand ? 13 : serre && perso === 'moi' ? 16 : 11}px;font-size:${large ? 39 : grand ? 33 : serre && perso === 'moi' ? 24 : 26}px">${valeur}</span>`;
  return {
    html: `<span class="languette"></span>${dessin('dos-pochette', `<path class="tranche-c" d="${dos}"/><path d="${dos}" fill="#2A0A1C" opacity=".28"/>`)}${montrees.map((c, i) => `<span class="petite${couverte ? ' couverte' : ''}" style="left:${debut + i * pas}px;top:${y}px;transform:scale(${sm})">${recto(c, CH, false, '', true)}</span>`).join('')}${resume ? `<span class="paquet" style="left:${x0 + (w - x0 - cw - 10) / 2}px;top:${y}px;width:${cw}px;height:${h - bas}px">${PAQUET}<b>${n}</b></span>` : ''}${dessin('', feuillet(devant))}${val}${etoiles(pts, 'au-coin')}${medaille(perso, `${grand ? '' : 'petite-medaille'} ${perso === 'moi' && serre ? 'basse' : ''}`, toi)}`,
    places: montrees.map((c, i) => ({ c, x: debut + i * pas, y, s: sm, r: 0 })),
  };
}

export const mini = (perso: Cle, camp: Camp, v: number) => `<span class="mini de-${perso}"><svg width="27" height="24" viewBox="0 0 27 24" aria-hidden="true">${feuillet(sousBock(26, 22, camp === 'eux', 6), 1.6)}</svg><b>${v}</b></span>`;
