// Builds, the medallion of their owner, and the little build that tells a move.
import { CH, CW, pointsDe, type Bati, type Boite, type Camp, type Cle } from '../contrat.ts';
import { etoiles, recto } from './carte.ts';

/** The outline of a coaster: smooth for our side, scalloped for the other. */
export function sousBock(w: number, h: number, festons: boolean, r = 15) {
  if (!festons) return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
  const d = 3.6, nx = Math.round((w - 2 * d) / 11.5), ny = Math.round((h - 2 * d) / 11.5), ax = (w - 2 * d) / nx, ay = (h - 2 * d) / ny;
  const arc = (x: number, y: number, l: number) => `A${l * 0.54} ${l * 0.54} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  let p = `M${d} ${d}`;
  for (let i = 1; i <= nx; i++) p += arc(d + i * ax, d, ax);
  for (let i = 1; i <= ny; i++) p += arc(w - d, d + i * ay, ay);
  for (let i = 1; i <= nx; i++) p += arc(w - d - i * ax, h - d, ax);
  for (let i = 1; i <= ny; i++) p += arc(d, h - d - i * ay, ay);
  return p + 'Z';
}
export const PAQUET = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.500" y="1.200" width="9" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.700"/><rect x="1.500" y="4" width="9" height="11" rx="2" fill="currentColor"/></svg>';
/** Somebody's face in a medallion: the drawing of their bust, closer. */
export const medaille = (perso: Cle, cl: string, toi: string) => (perso === 'moi' ? `<span class="medaille toi ${cl}">${toi}</span>` : `<span class="medaille de-${perso} ${cl}"><svg viewBox="12 0 94 94" aria-hidden="true"><use href="#vis-${perso}"/></svg></span>`);

/** A build: whose (medallion), its value, its cards, its stars at the corner. Locked, its VALUE is engraved on a riveted
    plate: it will not change any more. Nothing says "forbidden", since it can still be taken. */
export function construction({ perso, camp, valeur, cartes, bloquee }: Bati, z: Boite, serre: boolean, toi: string) {
  const { w, h } = z, grand = h > 54, large = w > 150, n = cartes.length, pw = large ? 50 : grand ? 37 : 34;
  // Whole cards, 84 x 118. Side by side as long as they keep 34 px; under that they cover each other a little.
  const x0 = pw - 1, sm = Math.min((h - (grand ? 12 : 5)) / CH, 0.62, Math.max(0.4, (w - x0 - 8 - 2 * n) / (Math.max(2, n) * CW))), cw = CW * sm;
  const place = w - x0 - cw - 8, resume = n > (large ? 6 : 3), pts = cartes.reduce((a, c) => a + pointsDe(c), 0), pas = Math.min(cw + 3, place / Math.max(1, n - 1)), y = (h - CH * sm) / 2;
  const montrees = resume ? [] : cartes, debut = x0 + Math.max(0, (place - pas * (n - 1)) / 2);
  // The rank in the middle, as large as the card allows; on the left, in the strip left in sight, when the next card covers it.
  const vue = pas / sm;
  const chiffre = (c: string, i: number) => {
    const dix = c.startsWith('10'), bande = i < n - 1 && vue < CW - 8 ? vue - 5 : 0, usual = dix ? 62 : 70;
    return `<span class="petite${bande ? ' serree' : ''}" style="--rang:${bande ? Math.min(usual, bande / (dix ? 0.82 : 0.62)).toFixed(1) : usual}px;left:${debut + i * pas}px;top:${y}px;transform:scale(${sm})">${recto(c, CH, false, '', true)}</span>`;
  };
  const d = sousBock(w, h, camp === 'eux'), nous = camp !== 'eux', bord = nous ? sousBock(w - 8, h - 8, false, 11) : sousBock(w - 12, h - 12, false, 9), o = nous ? 4 : 6;
  const vh = bloquee ? (grand ? 38 : 30) : h, pl = grand ? 6 : 4;
  const val = bloquee
    ? `<span class="valeur fermee${valeur === 10 ? ' dix' : ''}" style="left:${pl}px;top:${h - vh - (grand ? 8 : 5)}px;width:${pw - pl - (large ? 6 : 1)}px;height:${vh}px;font-size:${large ? 32 : grand ? 28 : 24}px"><i></i><i></i><i></i><i></i><b>${valeur}</b></span>`
    : `<span class="valeur${valeur === 10 ? ' dix' : ''}" style="left:${grand ? 1 : 2}px;width:${pw}px;height:${h}px;padding-top:${grand ? 12 : serre && perso === 'moi' ? 17 : 11}px;font-size:${large ? 40 : grand ? 34 : serre && perso === 'moi' ? 25 : 27}px">${valeur}</span>`;
  return {
    html: `<span class="languette"></span><svg class="carton" width="${w}" height="${h + 4}" viewBox="0 0 ${w} ${h + 4}" aria-hidden="true"><path class="tranche-c" d="${d}" transform="translate(0 3)"/><path class="fond-c" d="${d}"/><path class="lisere-c" d="${bord}" transform="translate(${o} ${o})"/></svg>${val}${montrees.map(chiffre).join('')}${resume ? `<span class="paquet" style="top:${y}px;height:${CH * sm}px">${PAQUET}<b>${n}</b></span>` : ''}${etoiles(pts, 'au-coin')}${medaille(perso, `${grand ? '' : 'petite-medaille'} ${perso === 'moi' && serre ? 'basse' : ''}`, toi)}`,
    places: montrees.map((c, i) => ({ c, x: debut + i * pas, y, s: sm, r: 0 })),
  };
}

export const mini = (perso: Cle, camp: Camp, v: number) => `<span class="mini de-${perso}"><svg width="27" height="24" viewBox="0 0 27 24" aria-hidden="true"><path class="fond-c" d="${sousBock(27, 23, camp === 'eux', 6)}"/></svg><b>${v}</b></span>`;
