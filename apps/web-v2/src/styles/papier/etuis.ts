// What everybody won: their paper box, and the token behind a score. The edge says the side, smooth or scalloped.
import type { Boite, Camp } from '../contrat.ts';
import { bordure, feuillet, sousBock } from './feuille.ts';

/** The front of the box: the pile is slipped in, only the top of the last card shows. */
function poche(w: number, h: number, y: number, camp: Camp) {
  if (camp !== 'eux') return bordure([[0.4, y, 4], [w - 0.4, y + 0.8, 4], [w - 0.8, h - 0.6], [0.6, h]], false, 8);
  const a = 2.6; return `M${a} ${y + 1.5}H${w - a}` + bordure([[w - a, y + 1.5], [w - a, h - a], [a, h - a], [a, y + 1.5]], true, 0, 9.4).replace(/^M[^A]*/, '').replace(/Z$/, '').split('A').slice(1, -Math.max(1, Math.round((w - 2 * a) / 9.4))).map((x) => `A${x}`).join('') + 'Z';
}
export const etuiDos = ({ w, h }: Boite, camp: Camp) => { const y = h * 0.34 - 5, d = poche(w, h, y, camp); return `<svg width="${w}" height="${h + 5}" viewBox="0 0 ${w} ${h + 5}" aria-hidden="true"><path d="${d}" fill="#2A0716" opacity=".38" transform="translate(2.5 5)"/><path class="tranche-c" d="${d}"/><path d="${d}" fill="#2A0A1C" opacity=".22"/><path d="M4 ${y + 6}q0-3 3-3H${w - 7}q3 0 3 3V${h * 0.7}H4z" fill="#2A0716" opacity=".5"/></svg>`; };
export const etuiDevant = ({ w, h, devant }: Boite & { devant: number }, camp: Camp) => `<svg width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true">${feuillet(poche(w, h, h - devant, camp))}</svg>`;
export const jeton = (camp: Camp) => `<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">${feuillet(sousBock(37, 34, camp === 'eux', 10))}</svg>`;
