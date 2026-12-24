// The card, its back, its suits painted as on a glazed tile, and the star of the points.
import { CH, classe, lire, pointsDe, type Carte, type Enseigne } from '../contrat.ts';

const ENSEIGNES: Record<Enseigne, string> = {
  '♥': 'M12 22C6.300 17.500 1.800 13.500 1.800 8.500 1.800 5.200 4.200 2.800 7.200 2.800c2.100 0 3.800 1.100 4.800 3 1-1.900 2.700-3 4.800-3 3 0 5.400 2.400 5.400 5.700 0 5-4.500 9-10.200 13.500z',
  '♦': 'M12 1c1.900 4.400 4.900 8 9 11-4.100 3-7.100 6.600-9 11-1.900-4.400-4.900-8-9-11 4.100-3 7.100-6.600 9-11z',
  '♠': 'M12 1.600C9.700 5.900 2.600 9.300 2.600 14.500c0 2.700 2 4.500 4.400 4.500 1.700 0 3.100-.8 4-2.200-.2 2.200-1 4-2.700 5.600h7.400c-1.700-1.600-2.500-3.400-2.700-5.600.9 1.400 2.300 2.200 4 2.200 2.400 0 4.400-1.800 4.400-4.500C21.400 9.300 14.300 5.900 12 1.600z',
  '♣': 'M12 1.800a4.900 4.900 0 0 0-3.900 7.900 4.900 4.900 0 1 0 2.900 7c-.2 2.200-1 4-2.700 5.600h7.400c-1.700-1.600-2.500-3.400-2.700-5.600a4.900 4.900 0 1 0 2.900-7A4.900 4.900 0 0 0 12 1.800z',
};
/** The light line inside the big suit, like a brush stroke. */
const FILETS: Record<Enseigne, string> = {
  '♥': `<path transform="translate(12 11.400) scale(.66) translate(-12 -12)" d="${ENSEIGNES['♥']}"/>`, '♦': `<path transform="translate(12 12) scale(.66) translate(-12 -12)" d="${ENSEIGNES['♦']}"/>`,
  '♠': '<path transform="translate(12 12.200) scale(.66) translate(-12 -12)" d="M12 3C10 7 4 10 4 14.300c0 2.200 1.500 3.200 3.200 3.200M12 3c2 4 8 7 8 11.300 0 2.200-1.500 3.200-3.200 3.200"/>',
  '♣': '<path transform="translate(12 12) scale(.66) translate(-12 -12)" d="M9.200 9.500a4 4 0 1 1 5.600 0M7.800 11.300a4 4 0 1 0 1.800 5.700M16.200 11.300a4 4 0 1 1-1.800 5.700"/>',
};
export const enseigne = (e: Enseigne, cl = '') => `<svg class="${cl}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ENSEIGNES[e]}"/></svg>`;
/** The big suit. A card worth a point wears it inside a crown of petals. */
const COURONNE = Array.from({ length: 14 }, (_, i) => `<path transform="rotate(${((i * 360) / 14).toFixed(2)} 12 12)" d="M12-5.200c1.500 1.200 1.500 2.700 0 4-1.500-1.300-1.500-2.800 0-4z"/>`).join('');
const grandSigne = (e: Enseigne, cl: string, fete: boolean) => `<svg class="${cl}${fete ? ' fete' : ''}" viewBox="${fete ? '-5.500 -5.500 35 35' : '0 0 24 24'}" aria-hidden="true">${fete ? `<g class="couronne">${COURONNE}</g>` : ''}<path fill="currentColor" d="${ENSEIGNES[e]}"/><g class="filet">${FILETS[e]}</g></svg>`;
const ETOILE = '<svg class="etoile" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2.400" stroke-linejoin="round" d="M12 3.200l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.500l6-.8z"/></svg>';
/** One star per point; past two, the number and a star. */
export const etoiles = (p: number, cl = '') => (p ? `<i class="points ${cl}">${p > 2 ? `<b>${p}</b>${ETOILE}` : ETOILE.repeat(p)}</i>` : '');

/** A face. `h`: its height when it is lower; its rank and suit stay whole. `vaut`: worth a point, a pale blue band behind the rank. */
export function recto(c: Carte, h = CH, motif = h > 82, cl = '', sansPoints = false) {
  const { v, e } = lire(c), p = sansPoints ? 0 : pointsDe(c);
  return `<span class="recto ${classe(c)} ${pointsDe(c) ? 'vaut ' : ''}${cl}" style="height:${h}px"><span class="coin"><b${v === '10' ? ' class="dix"' : ''}>${v}</b>${enseigne(e)}${etoiles(p, 'debout')}</span>${motif ? grandSigne(e, h > 100 ? 'grande' : 'grande basse', p > 0) : ''}</span>`;
}
export const verso = (h = CH) => `<span class="verso" style="height:${h}px"></span>`;
