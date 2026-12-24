// The card, its back, its suits, and the star of the points.
import { CH, classe, lire, pointsDe, type Carte, type Enseigne } from '../contrat.ts';

export const ENSEIGNES: Record<Enseigne, string> = {
  '♥': 'M12 21.300c-.7 0-1.300-.3-1.900-.8C5.500 16.400 2 13 2 8.700 2 5.500 4.400 3.200 7.300 3.200c1.900 0 3.600 1 4.700 2.600 1.100-1.600 2.800-2.600 4.700-2.600 2.900 0 5.300 2.300 5.300 5.500 0 4.300-3.500 7.700-8.100 11.800-.6.5-1.200.8-1.900.8z',
  '♦': 'M12 1.500c.8 0 1.500.4 2 1.100l5.800 7.900c.7.9.7 2.100 0 3L14 21.400c-.5.7-1.200 1.100-2 1.100s-1.500-.4-2-1.100l-5.800-7.900c-.7-.9-.7-2.100 0-3L10 2.600c.5-.7 1.200-1.100 2-1.100z',
  '♠': 'M12 1.700c.7 0 1.300.3 1.800.8C18 6.500 21.800 9.800 21.800 13.900c0 3-2.200 5-4.800 5-1.300 0-2.400-.5-3.300-1.300.2 1.400.7 2.400 1.300 3.200.5.7.1 1.600-.8 1.600H9.800c-.9 0-1.300-.9-.8-1.600.6-.8 1.100-1.800 1.300-3.200-.9.8-2 1.300-3.300 1.300-2.600 0-4.800-2-4.800-5 0-4.100 3.800-7.400 8-11.400.5-.5 1.100-.8 1.800-.8z',
  '♣': 'M12 1.600a5 5 0 0 1 4.100 7.900 5 5 0 1 1-2.400 8.500c.2 1.200.7 2.100 1.300 2.800.5.7.1 1.600-.8 1.600H9.800c-.9 0-1.300-.9-.8-1.600.6-.7 1.100-1.600 1.300-2.800a5 5 0 1 1-2.400-8.500A5 5 0 0 1 12 1.600z',
};
export const enseigne = (e: Enseigne, cl = '') => `<svg class="${cl}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ENSEIGNES[e]}"/></svg>`;
export const ETOILE = '<svg class="etoile" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="2.400" stroke-linejoin="round" d="M12 3.200l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.500l6-.8z"/></svg>';
/** One star per point; past two, the number and a star. */
export const etoiles = (p: number, cl = '') => (p ? `<i class="points ${cl}">${p > 2 ? `<b>${p}</b>${ETOILE}` : ETOILE.repeat(p)}</i>` : '');

/** A face. `h`: its height when it is lower; its rank and suit stay whole. */
export function recto(c: Carte, h = CH, motif = h > 82, cl = '', sansPoints = false) {
  const { v, e } = lire(c), p = sansPoints ? 0 : pointsDe(c);
  return `<span class="recto ${classe(c)} ${cl}" style="height:${h}px"><span class="coin"><b${v === '10' ? ' class="dix"' : ''}>${v}</b>${enseigne(e)}${etoiles(p, 'debout')}</span>${motif ? enseigne(e, h > 100 ? 'grande' : 'grande basse') : ''}</span>`;
}
export const verso = (h = CH) => `<span class="verso" style="height:${h}px"></span>`;
