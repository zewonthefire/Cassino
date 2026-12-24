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

/** Every element marked data-ajuste under `root`. Labels side by side share a name, and one size: they shrink together. */
function fitLabels(root: HTMLElement): void {
  const range = document.createRange();
  const groups = new Map<string, HTMLElement[]>();
  root.querySelectorAll<HTMLElement>('[data-ajuste]').forEach((el, i) => {
    const name = el.dataset.ajuste === 'true' ? `${i}` : el.dataset.ajuste!;
    groups.set(name, [...(groups.get(name) ?? []), el]);
    el.style.removeProperty('--k');
  });
  for (const all of groups.values()) {
    for (let k = 0.95; k >= LEAST && !all.every((el) => fits(el, range)); k -= 0.05) for (const el of all) el.style.setProperty('--k', k.toFixed(2));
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
