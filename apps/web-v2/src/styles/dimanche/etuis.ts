// What everybody won: a wooden box, the same for all, with a label in the colour of its owner; and the saucer behind a
// score. The label has the edge of the side, smooth or scalloped, like the plates: it reads without the colour.
import type { Boite, Camp } from '../contrat.ts';
import { contour } from './construction.ts';

const poche = (w: number, h: number, y: number, r = 7) => `M0 ${y + 3}q0-3 3-3H${w - 3}q3 0 3 3V${h - r}q0 ${r}-${r} ${r}H${r}q-${r} 0-${r}-${r}z`;
export const etuiDos = ({ w, h }: Boite) => { const y = h * 0.34 - 6; return `<svg width="${w}" height="${h + 3}" viewBox="0 0 ${w} ${h + 3}" aria-hidden="true"><path d="M3 ${h - 6}h${w + 3}l3 4q0 6-7 6H8z" fill="#1C0810" opacity=".34"/><path d="${poche(w, h, y)}" fill="#F4D29E" stroke="#2A120A" stroke-width="1.400"/><path d="M4.500 ${y + 6}q0-2 2-2h${w - 13}q2 0 2 2V${h * 0.8}h${-(w - 9)}z" fill="#3B1D12"/></svg>`; };
export function etuiDevant({ w, h, devant }: Boite & { devant: number }, camp: Camp) {
  const y = h - devant, eux = camp === 'eux', lw = w - (eux ? 11 : 8), lh = devant - (eux ? 11.5 : 9), x = (w - lw) / 2, ly = y + 4 + (eux ? 1.4 : 0);
  return `<svg width="${w}" height="${h + 3}" viewBox="0 0 ${w} ${h + 3}" aria-hidden="true"><path d="${poche(w, h, y)}" fill="#C98F4E" transform="translate(0 2)" stroke="#2A120A" stroke-width="1.400"/><path d="${poche(w, h, y)}" fill="#E8BC7E" stroke="#2A120A" stroke-width="1.400"/><path d="M2 ${y + 2.4}H${w - 2}" stroke="#FFEBC9" stroke-width="1.800" stroke-linecap="round"/><path d="M1 ${h - 9}q${w * 0.3} -2 ${w * 0.55} 0t${w * 0.43} 0" fill="none" stroke="#B87F41" stroke-width="1" opacity=".7"/>
<path class="fond-c trait-c" d="${contour(lw, lh, eux ? 8 : 5, eux ? 8.4 : 0)}" transform="translate(${x} ${ly})"/></svg>`;
}
export const jeton = (camp: Camp) => `<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">${camp === 'eux' ? `<g transform="translate(2.200 1.800)"><path class="tranche-c" d="${contour(33.6, 31.6, 14, 8.6)}" transform="translate(0 2.500)"/><path class="fond-c trait-c" d="${contour(33.6, 31.6, 14, 8.6)}"/></g>` : `<g transform="translate(.8 .6)"><path class="tranche-c" d="${contour(36.4, 34, 13, 0)}" transform="translate(0 2.500)"/><path class="fond-c trait-c" d="${contour(36.4, 34, 13, 0)}"/><path class="filet-c" stroke-width=".9" d="${contour(30.4, 28, 10, 0)}" transform="translate(3 3)"/></g>`}</svg>`;
