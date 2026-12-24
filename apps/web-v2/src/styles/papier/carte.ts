// The card, its back and the star of the points. The suits are holes cut in the paper: you see the sheet below.
import { CH, classe, lire, pointsDe, type Carte, type Enseigne } from '../contrat.ts';
import { melange } from './feuille.ts';

/** In a 100 x 100 frame. */
const ENSEIGNES: Record<Enseigne, string> = {
  '♠': 'M50 5C57 23 91 39 91 62C91 74 81 81 71 81C63 81 57 77 54 71C55 81 58 88 65 95H35C42 88 45 81 46 71C43 77 37 81 29 81C19 81 9 74 9 62C9 39 43 23 50 5Z',
  '♥': 'M50 93C24 71 7 54 7 34C7 18 18 9 30 9C40 9 47 15 50 24C53 15 60 9 70 9C82 9 93 18 93 34C93 54 76 71 50 93Z',
  '♦': 'M50 3C58 21 72 39 88 50C72 61 58 79 50 97C42 79 28 61 12 50C28 39 42 21 50 3Z',
  '♣': 'M50 5C62 5 71 14 71 25C71 31 69 35 66 39C68 38 70 38 73 38C85 38 94 47 94 58C94 70 85 78 74 78C65 78 58 74 54 67C55 79 58 88 65 95H35C42 88 45 79 46 67C42 74 35 78 26 78C15 78 6 70 6 58C6 47 15 38 27 38C30 38 32 38 34 39C31 35 29 31 29 25C29 14 38 5 50 5Z',
};
export const enseigne = (e: Enseigne, cl = '') => `<svg class="${cl}" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="${ENSEIGNES[e]}"/></svg>`;
const LETTRE: Record<Enseigne, string> = { '♠': 'p', '♥': 'c', '♦': 'k', '♣': 't' };

/** The big hole of a card is a picture, painted once for each suit, so that a card stays light: these are the rules that
    bring it. A card worth a point is cut three times, in steps. In the half-light the colours are darker. */
function trous() {
  const trou = (d: string, t: number, haut: number, teinte: string, id: string) => { const u = (1 - t) * 50, v = u * haut; return `<g transform="translate(${u} ${v}) scale(${t})"><path d="${d}" fill="#fff" opacity="${t < 1 ? 0.3 : 1}" transform="translate(1.6 2.8)"/><clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="${melange(teinte, '#1A0512', 0.55)}"/><path d="${d}" fill="${teinte}" transform="translate(3.6 5.2)"/></g></g>`; };
  let css = '';
  for (const [e, d] of Object.entries(ENSEIGNES) as [Enseigne, string][]) for (const eteint of [false, true]) for (const points of [false, true]) {
    const rouge = '♥♦'.includes(e), c = rouge ? (eteint ? '#690B0B' : '#A8271D') : '#33182A', haut = e === '♥' ? 0.92 : e === '♦' ? 1 : 1.05;
    const corps = points ? trou(d, 1, 1, melange(c, '#FFFFFF', rouge ? 0.17 : 0.24), 'a') + trou(d, 0.66, haut, c, 'b') + trou(d, 0.34, haut, melange(c, '#14040E', 0.5), 'c') : trou(d, 1, 1, c, 'a');
    css += `[data-style='papier'] ${eteint ? '.eteinte ' : ''}.trou.${LETTRE[e]}${points ? '.creuse' : ''}{background-image:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 103 104">${corps}</svg>`)}")}\n`;
  }
  return css;
}
if (typeof document !== 'undefined') document.head.insertAdjacentHTML('beforeend', `<style>${trous()}</style>`);

const ETOILE = '<svg class="etoile" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.600" stroke-linejoin="round" d="M12.200 2.6l2.700 6 6.700.6-5 4.5 1.5 6.5-5.9-3.3-5.8 3.5 1.3-6.7-5.2-4.3 6.8-.9z"/></svg>';
/** One star per point; past two, the number and a star. */
export const etoiles = (p: number, cl = '') => (p ? `<i class="points ${cl}">${p > 2 ? `<b>${p}</b>${ETOILE}` : ETOILE.repeat(p)}</i>` : '');

/** A face. `h`: its height when it is lower; its rank and suit stay whole. */
export function recto(c: Carte, h = CH, motif = h > 82, cl = '', sansPoints = false) {
  const { v, e } = lire(c), p = sansPoints ? 0 : pointsDe(c);
  return `<span class="recto ${classe(c)} ${cl}" style="height:${h}px"><span class="coin"><b${v === '10' ? ' class="dix"' : v === 'A' ? ' class="as"' : ''}>${v}</b>${enseigne(e)}${etoiles(p, 'debout')}</span>${motif ? `<i class="trou ${LETTRE[e]} ${p ? 'creuse' : ''} ${h > 100 ? 'grande' : 'grande basse'}"></i>` : ''}</span>`;
}
export const verso = (h = CH) => `<span class="verso" style="height:${h}px"></span>`;
