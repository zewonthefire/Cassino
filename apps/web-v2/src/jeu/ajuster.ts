// Text enlarged by the phone: labels in a box of fixed size get smaller until they fit, never cut.
// style.css multiplies the size of these labels by --k.
import { useEffect, useLayoutEffect, type RefObject } from 'react';

const LEAST = 0.65;

function fits(el: HTMLElement, range: Range): boolean {
  range.selectNodeContents(el);
  const a = range.getBoundingClientRect();
  const look = getComputedStyle(el);
  const w = el.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
  const h = el.clientHeight - parseFloat(look.paddingTop) - parseFloat(look.paddingBottom);
  // On one line, the letters count, not the empty space the typeface keeps above and below them.
  const tall = look.whiteSpace === 'nowrap' ? parseFloat(look.fontSize) : a.height;
  return a.width <= w + 0.5 && tall <= h + 0.5;
}

/** Every element marked data-ajuste under `root`. */
function fitLabels(root: HTMLElement): void {
  const range = document.createRange();
  for (const el of root.querySelectorAll<HTMLElement>('[data-ajuste]')) {
    el.style.removeProperty('--k');
    for (let k = 0.95; k >= LEAST && !fits(el, range); k -= 0.05) el.style.setProperty('--k', k.toFixed(2));
  }
  // Labels side by side keep one size: the smallest of the group.
  const groups = new Map<string, HTMLElement[]>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-ajuste]:not([data-ajuste="true"])')) groups.set(el.dataset.ajuste!, [...(groups.get(el.dataset.ajuste!) ?? []), el]);
  for (const all of groups.values()) {
    const k = Math.min(...all.map((el) => Number(el.style.getPropertyValue('--k')) || 1));
    if (k < 1) for (const el of all) el.style.setProperty('--k', String(k));
  }
}

/** After every change on the page, and once the typeface is there. */
export function useFit(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (root.current) fitLabels(root.current);
  });
  useEffect(() => {
    const again = () => root.current && fitLabels(root.current);
    document.fonts.addEventListener('loadingdone', again);
    window.addEventListener('resize', again);
    return () => {
      document.fonts.removeEventListener('loadingdone', again);
      window.removeEventListener('resize', again);
    };
  }, [root]);
}
