// Drag and drop without React: while the finger moves, one copy follows with a transform and nothing else runs. The
// finger is measured in the window, the copy is placed in the game, which may be enlarged: `layer` gives the scale.
// Dropping prepares the turn, it never plays it.

import { CH, CW } from '../styles/contrat.ts';
import { etatDe } from './scene.ts';

export interface DragEvents {
  /** May this element be dragged now? */
  can: () => boolean;
  /** The drag began: a hand card becomes the chosen card, so that its targets light up. */
  lift: (key: string) => void;
  /** Dropped on a target: an item key, or 'table' for the empty table. */
  drop: (key: string, target: string) => void;
  /** Came back to where it started: same as a tap. */
  tap: (key: string) => void;
  /** Interrupted by the system: the turn goes back to what it was before the drag. */
  cancel: () => void;
}

/** Below this the finger only slipped: it is a tap on the card where it landed. A mouse is steadier. */
const START = { touch: 25, mouse: 10 };
const MAGNET = 24;
const ABOVE = 40;

const distance = (r: DOMRect, x: number, y: number) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));

/** Listens on the game's root. Hand cards carry data-hand, table items data-item. Returns the clean-up. */
export function attachDrag(root: HTMLElement, layer: HTMLElement, ev: DragEvents): () => void {
  let stop: (() => void) | null = null;
  /** The browser may still send a click for a gesture already dealt with: it must not count twice. */
  let swallow = 0;
  /** When a finger last let a card go. For a moment after a quick drag, Chrome drops the click of the next tap. */
  let released = -Infinity;
  let tapped: { el: HTMLElement; id: number; x: number; y: number } | null = null;
  let clicks = 0;

  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || stop) return;
    swallow = 0;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-hand],[data-item]');
    if (!el || !ev.can()) return;
    const key = el.dataset.hand !== undefined ? `H:${el.dataset.hand}` : el.dataset.item!;
    // A build is too big to carry: it is a target, or a tap, even a slipped one.
    const carried = key[0] !== 'B';
    const x0 = e.clientX;
    const y0 = e.clientY;
    const id = e.pointerId;
    const origin = el.getBoundingClientRect();
    let ghost: HTMLElement | null = null;
    let targets: { key: string; box: DOMRect; el: HTMLElement }[] = [];
    let table: DOMRect | null = null;
    let over: { key: string; el: HTMLElement } | null = null;
    let x = x0;
    let y = y0;
    const above = e.pointerType === 'mouse' ? 0 : ABOVE;
    const frame = layer.getBoundingClientRect();
    const zoom = frame.width / layer.offsetWidth;
    const pile = el.dataset.etui && root.querySelector<HTMLElement>(`[data-tas="${el.dataset.etui}"]`);
    // Out of a case comes the card on top of it, not the case.
    const card = pile ? pile.querySelector<HTMLElement>('.carte')! : el;
    // A little smaller than where it lay, and tilted: it is held.
    const s = 0.94 * (pile ? etatDe(pile) : etatDe(el)).s;
    const w = CW * s * zoom;
    const h = Math.min(card.offsetHeight, CH) * s * zoom;

    const begin = () => {
      ev.lift(key);
      ghost = card.cloneNode(true) as HTMLElement;
      for (const k of ['data-hand', 'data-item', 'data-rove', 'aria-pressed']) ghost.removeAttribute(k);
      for (const p of ghost.querySelectorAll<HTMLElement>('.pose')) p.style.transform = '';
      ghost.classList.remove('dedans', 'possible');
      ghost.classList.add('vol-copie', 'tenue');
      layer.appendChild(ghost);
      if (!pile) el.classList.add('emportee');
      scan();
    };
    /** The table may change under the finger, when the opponent plays: places are read again now and then. */
    let scanned = 0;
    const scan = () => {
      scanned = performance.now();
      targets = [...root.querySelectorAll<HTMLElement>('[data-item]')].filter((t) => t !== el).map((t) => ({ key: t.dataset.item!, box: t.getBoundingClientRect(), el: t }));
      table = root.querySelector('.table')!.getBoundingClientRect();
    };
    const aim = () => {
      if (performance.now() - scanned > 250) scan();
      const cx = x;
      const cy = above ? y - above - h / 2 : y;
      // Right under the finger first, then what the lifted card is over or close to.
      if (distance(origin, x, y) === 0) return null;
      const under = targets.filter((t) => distance(t.box, x, y) === 0).at(-1);
      if (under) return under;
      let best: { key: string; el: HTMLElement } | null = null;
      let near = MAGNET + 0.01;
      for (const t of targets) {
        const d = Math.min(distance(t.box, cx, cy), distance(t.box, x, y) + 0.001);
        if (d < near) {
          near = d;
          best = t;
        }
      }
      return best;
    };
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      x = m.clientX;
      y = m.clientY;
      if (!ghost) {
        if (!carried || Math.hypot(x - x0, y - y0) < (e.pointerType === 'mouse' ? START.mouse : START.touch)) return;
        begin();
      }
      m.preventDefault();
      ghost!.style.transform = `translate(${(x - w / 2 - frame.left) / zoom}px, ${((above ? y - above - h : y - h / 2) - frame.top) / zoom}px) rotate(5deg) scale(${s})`;
      const next = aim();
      if (next?.key !== over?.key) {
        over?.el.classList.remove('visee');
        next?.el.classList.add('visee');
        over = next;
      }
    };
    const end = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      over?.el.classList.remove('visee');
      el.classList.remove('emportee');
      ghost?.remove();
      stop = null;
    };
    const onUp = (u: PointerEvent) => {
      if (u.pointerId !== id) return;
      const was = ghost !== null;
      if (was) scan();
      const target = was ? aim() : null;
      const inside = table && x >= table.left && x <= table.right && (above ? y - above : y) <= table.bottom && y >= table.top;
      const home = distance(origin, x, y) === 0;
      end();
      const slipped = Math.hypot(x - x0, y - y0) > 3;
      // Still on its card: the browser's own click follows.
      if (!was && !slipped) return;
      swallow = performance.now() + 400;
      if (was && e.pointerType === 'touch') released = performance.now();
      if (!was) return Math.hypot(x - x0, y - y0) < START.touch ? ev.tap(key) : undefined;
      if (home && !target) ev.tap(key);
      else if (target) ev.drop(key, target.key);
      else if (inside) ev.drop(key, 'table');
    };
    const onCancel = (c: PointerEvent) => {
      if (c.pointerId !== id) return;
      const was = ghost !== null;
      end();
      if (was) ev.cancel();
    };
    stop = end;
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };
  /** A tap soon after a drag acts by itself when its click does not come. */
  const onPress = (e: PointerEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button, [data-hand], [data-item]');
    tapped = el && e.isPrimary && e.pointerType === 'touch' && performance.now() - released < 1500 ? { el, id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };
  const onRelease = (e: PointerEvent) => {
    const t = tapped;
    tapped = null;
    if (!t || t.id !== e.pointerId || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 3) return;
    const before = clicks;
    setTimeout(() => {
      if (clicks !== before || !t.el.isConnected) return;
      t.el.click();
      swallow = performance.now() + 400;
    }, 60);
  };
  const onClick = (e: MouseEvent) => {
    clicks++;
    if (performance.now() < swallow) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  root.addEventListener('pointerdown', onPress, true);
  root.addEventListener('pointerup', onRelease, true);
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('click', onClick, true);
  return () => {
    stop?.();
    root.removeEventListener('pointerdown', onPress, true);
    root.removeEventListener('pointerup', onRelease, true);
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('click', onClick, true);
  };
}
