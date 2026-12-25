// Everything in this look is a sheet of paper cut with scissors: one flat colour, a thread of light at the top left, the
// thickness of the sheet at the bottom right. These helpers draw a sheet and its outline.

/** `hex` with a part `k` of another colour. */
export const melange = (hex: string, vers: string, k: number) => { const f = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = f(hex), b = f(vers); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** A sheet: its thickness, its face, and the edge the light touches. The colours come from `.de-…`. */
export const feuillet = (d: string, ep = 2.4) => `<path class="tranche-c" d="${d}" transform="translate(.6 ${ep})"/><path class="fond-c" d="${d}"/><path class="clair-c" d="${d}"/><path class="fond-c" d="${d}" transform="translate(.7 1.1)"/>`;

type Coin = readonly [x: number, y: number, rayon?: number];
/** The outline through these corners, clockwise: round corners for our side, scallops for the other. The side reads without the colour. */
export function bordure(pts: readonly Coin[], festons: boolean, r = 9, pas = 10.5) {
  const n = pts.length, f = (x: number) => x.toFixed(2);
  if (!festons) {
    const vers = (a: Coin, b: Coin, k: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.min(k, l / 2) / l; return `${f(a[0] + (b[0] - a[0]) * u)} ${f(a[1] + (b[1] - a[1]) * u)}`; };
    return pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], k = p[2] ?? r; return `${i ? 'L' : 'M'}${vers(p, a, k)}Q${f(p[0])} ${f(p[1])} ${vers(p, b, k)}`; }).join('') + 'Z';
  }
  return pts.map((p, i) => { const b = pts[(i + 1) % n], l = Math.hypot(b[0] - p[0], b[1] - p[1]), m = Math.max(1, Math.round(l / pas)); return (i ? '' : `M${f(p[0])} ${f(p[1])}`) + Array.from({ length: m }, (_, j) => `A${f((l / m) * 0.55)} ${f((l / m) * 0.55)} 0 0 1 ${f(p[0] + ((b[0] - p[0]) * (j + 1)) / m)} ${f(p[1] + ((b[1] - p[1]) * (j + 1)) / m)}`).join(''); }).join('') + 'Z';
}
/** A token or a label: four corners never quite square, as cut by hand. */
export function sousBock(w: number, h: number, festons: boolean, r = 12) {
  const d = festons ? 3.4 : 0.4;
  return bordure([[d, d + 0.5], [w - d, d], [w - d - 0.5, h - d], [d + 0.5, h - d - 0.4]], festons, r, 11);
}
