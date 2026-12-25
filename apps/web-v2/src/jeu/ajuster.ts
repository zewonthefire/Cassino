// Text enlarged by the phone: labels in a box of fixed size get smaller until they fit, never cut.
// The style sheets multiply the size of these labels by --k.
import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** Never under 14 px on the glass, nor under its own size when that is smaller. */
const LEAST = 14;

/** How much the game is drawn larger or smaller. `offsetWidth` is a whole number: a small label would find 1.005 for 1. */
const scaleOf = (el: HTMLElement) => {
  const z = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
  return Math.abs(z - 1) < 0.02 ? 1 : z;
};

function fits(el: HTMLElement, range: Range): boolean {
  range.selectNodeContents(el);
  const a = range.getBoundingClientRect();
  const look = getComputedStyle(el);
  // The letters are measured on the glass: the game may be enlarged or reduced as a block.
  const z = scaleOf(el);
  const w = (el.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight)) * z;
  const h = (el.clientHeight - parseFloat(look.paddingTop) - parseFloat(look.paddingBottom)) * z;
  // On one line, the letters count, not the empty space the typeface keeps above and below them.
  const tall = look.whiteSpace === 'nowrap' ? parseFloat(look.fontSize) * z : a.height;
  return a.width <= w + 0.5 && (tall <= h + 0.5 || el.dataset.pousse !== undefined);
}

/**
 * A label that finds its size and its place, in turns: it writes, yields, reads, yields, writes... They all take the same
 * turn together, or the browser would lay the page out again for each of them: a slow phone stops for that long.
 */
export type Mesure = Generator<undefined, void>;
const attente: { rang: number; el: Element; mesure: () => Mesure }[] = [];
/** From a layout effect. `rang`: a label is measured after those of a lower rank, whose place it needs. */
export function mesurer(rang: number, el: Element, mesure: () => Mesure): void {
  if (!attente.length) queueMicrotask(mesures);
  attente.push({ rang, el, mesure });
}
/** Before anything else reads a place on the page; at the latest before the next image. */
export function mesures(): void {
  const all = attente.splice(0).filter((x) => x.el.isConnected);
  for (const rang of [...new Set(all.map((x) => x.rang))].sort()) {
    let left = all.filter((x) => x.rang === rang).map((x) => x.mesure());
    while (left.length) left = left.filter((x) => !x.next().done);
  }
}

/** Under 360 px wide the page itself is enlarged by its reader: there, the least size is counted before the game is reduced to fit. */
const floorOf = (el: HTMLElement) => (innerWidth < 360 ? 1 : scaleOf(el));
/**
 * Every element marked data-ajuste under `root`. Labels side by side share a name, and one size: they shrink together.
 * data-pousse: the box grows downwards with its text, only the width counts.
 */
function* fitLabels(root: HTMLElement): Mesure {
  const range = document.createRange();
  const groups = new Map<string, HTMLElement[]>();
  root.querySelectorAll<HTMLElement>('[data-ajuste]').forEach((el, i) => {
    const name = el.dataset.ajuste === 'true' ? `${i}` : el.dataset.ajuste!;
    groups.set(name, [...(groups.get(name) ?? []), el]);
    el.style.removeProperty('--k');
  });
  yield;
  let left = [...groups.values()].map((all) => ({ all, k: 1, least: Math.min(1, Math.max(...all.map((el) => LEAST / (floorOf(el) * parseFloat(getComputedStyle(el).fontSize))))) }));
  for (;;) {
    left = left.filter(({ all, k, least }) => k > least && !all.every((el) => fits(el, range)));
    yield;
    if (!left.length) return;
    for (const group of left) {
      group.k = Math.max(group.least, group.k - 0.05);
      for (const el of group.all) el.style.setProperty('--k', String(Math.ceil(group.k * 1000) / 1000));
    }
    yield;
  }
}

/** How much the phone enlarges every text. */
let texte = 1;
export const agrandi = () => texte;

/**
 * Letters in a place that cannot grow: from `usual` down to `least` pixels on the glass, until `fits`. The style sheet
 * reads the size in `--corps`; the phone multiplies it again. It begins and ends on a turn to write.
 */
export function* tenir(el: HTMLElement, usual: number, least: number, fits: () => boolean): Mesure {
  const end = Math.min(usual, least / texte);
  for (let size = usual; ; size = Math.max(end, size - 0.5)) {
    el.style.setProperty('--corps', `${size}px`);
    if (size === end) return;
    yield;
    const ok = fits();
    yield;
    if (ok) return;
  }
}

/** The phone multiplies every text by this much; `--z` tells the style sheet, for what is drawn in a box that cannot grow. */
export function watchTextSize(): void {
  const probe = document.createElement('i');
  probe.className = 'sonde';
  probe.ariaHidden = 'true';
  probe.textContent = 'M';
  document.body.append(probe);
  const read = () => {
    texte = Math.max(1, probe.offsetHeight / 100);
    document.documentElement.style.setProperty('--z', String(texte));
    // Beside its rank, the star of a large card no longer has room (css/cartes.css).
    document.documentElement.classList.toggle('texte-large', texte > 1.03);
    // Large enough for words side by side to need two lines (css/pages.css, css/feuilles.css).
    document.documentElement.classList.toggle('texte-agrandi', texte >= 1.15);
  };
  read();
  // Before the labels below measure themselves again.
  window.addEventListener('resize', read);
}

/** After every change on the page, or of `what` when it names all that these labels depend on, and once the typeface is there. */
export function useFit(root: RefObject<HTMLElement | null>, what?: readonly unknown[]): void {
  const fit = () => {
    const el = root.current;
    if (!el) return;
    mesurer(1, el, () => fitLabels(el));
    // With those of the page under it, which registered first.
    mesures();
  };
  useLayoutEffect(fit, what);
  useEffect(() => {
    const again = fit;
    document.fonts.addEventListener('loadingdone', again);
    window.addEventListener('resize', again);
    return () => {
      document.fonts.removeEventListener('loadingdone', again);
      window.removeEventListener('resize', again);
    };
  }, [root]);
}
