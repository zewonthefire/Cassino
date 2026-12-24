// What everybody won: the case their pile slides into, and the token behind a score. The shape of the edge tells the
// side without the colours: smooth for us, scalloped for them.
import type { Boite, Camp } from '../contrat.ts';
import { sousBock } from './construction.ts';

function poche(w: number, h: number, y: number, camp: Camp) {
  if (camp !== 'eux') return `M0 ${y + 4}q0-4 4-4H${w - 4}q4 0 4 4V${h - 9}q0 9-9 9H9q-9 0-9-9z`;
  const ny = Math.max(2, Math.round((h - y - 8) / 9)), nx = Math.round((w - 4) / 9.5), ay = (h - y - 8) / ny, ax = (w - 4) / nx, a = (x: number, y: number, l: number) => `A${(l * 0.53).toFixed(2)} ${(l * 0.53).toFixed(2)} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  let p = `M2 ${y + 4}q0-4 4-4H${w - 6}q4 0 4 4`;
  for (let i = 1; i <= ny; i++) p += a(w - 2, y + 4 + i * ay, ay);
  for (let i = 1; i <= nx; i++) p += a(w - 2 - i * ax, h - 4, ax);
  for (let i = 1; i <= ny; i++) p += a(2, h - 4 - i * ay, ay);
  return `${p}Z`;
}
export const etuiDos = ({ w, h }: Boite, camp: Camp) => `<svg width="${w}" height="${h + 3}" viewBox="0 0 ${w} ${h + 3}" aria-hidden="true"><ellipse cx="${w / 2}" cy="${h - 2}" rx="${w / 2 + 4}" ry="8" fill="#1B0B14" opacity=".45"/><path class="tranche-c" d="${poche(w, h, h * 0.34 - 4, camp)}"/><path d="M5 ${h * 0.34 + 1}q0-3 3-3H${w - 8}q3 0 3 3V${h * 0.7}H5z" fill="#2B0F1C" opacity=".55"/></svg>`;
export function etuiDevant({ w, h, devant }: Boite & { devant: number }, camp: Camp) {
  const y = h - devant, d = poche(w, h, y, camp), m = camp === 'eux' ? 7 : 5;
  return `<svg width="${w}" height="${h + 3}" viewBox="0 0 ${w} ${h + 3}" aria-hidden="true"><path class="tranche-c" d="${d}" transform="translate(0 2.500)"/><path class="fond-c bord-etui" d="${d}"/><path class="lisere-c" d="M${m} ${y + 6}V${h - m - 5}q0 5 5 5H${w - m - 5}q5 0 5-5V${y + 6}" stroke-dasharray="4 3"/></svg>`;
}
export const jeton = (camp: Camp) => `<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><path class="tranche-c" d="${sousBock(37, 34, camp === 'eux', 11)}" transform="translate(.5 3)"/><path class="fond-c" d="${sousBock(37, 34, camp === 'eux', 11)}" transform="translate(.5 .5)"/></svg>`;
