import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Card motion for the game screen, done with FLIP: after each change of position, every card that moved
 * slides from where it was to where it is now. Cards are matched by their data-card id.
 * - A card that moved (your card going to the table, a table card going into a build or a pile top) slides.
 * - A card that appears from nowhere comes from the mover's hand (the opponent's played card), or from the
 *   middle of the table when cards are dealt.
 * - A card that disappears (captured cards under the pile top) flies to the capturer's pile and fades.
 * Face-down cards (data-back) fly in from the middle of the table when they are dealt.
 */
export interface MotionInfo {
  /** Seat that made the move that led to this position, or null when the position is a fresh deal. */
  mover: number | null;
  /** Seat shown at the bottom of the screen. */
  bottom: number;
  /** Whether the hands were just dealt (start of a game or of the second deal). */
  dealt: boolean;
  /** Animate moves (off in local two-player play, where the board turns round each move). Deals always animate. */
  moves: boolean;
}

interface Snap {
  rect: DOMRect;
  html: string;
}

const DURATION = 450;
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const centre = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export function useCardMotion(root: RefObject<HTMLElement | null>, key: unknown, info: MotionInfo) {
  const snaps = useRef(new Map<number, Snap>());
  const first = useRef(true);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const before = snaps.current;
    const cards = Array.from(el.querySelectorAll<HTMLElement>('[data-card]'));
    const backs = Array.from(el.querySelectorAll<HTMLElement>('[data-back]'));
    const animate = !reducedMotion() && typeof el.animate === 'function';
    // Measure before any animation starts, since a running animation moves what getBoundingClientRect sees.
    const nowRect = new Map<HTMLElement, DOMRect>();
    for (const node of cards) nowRect.set(node, node.getBoundingClientRect());
    for (const node of backs) nowRect.set(node, node.getBoundingClientRect());

    if (animate && (info.moves || info.dealt || first.current)) {
      const tableEl = el.querySelector('.table');
      const tableRect = tableEl ? tableEl.getBoundingClientRect() : el.getBoundingClientRect();
      const deck = centre(tableRect);
      const handOf = (seat: number) =>
        el.querySelector(seat === info.bottom ? '.hand' : `.seat.opponent[data-seat="${seat}"] .backs`)?.getBoundingClientRect() ?? null;
      const pileOf = (seat: number) =>
        el.querySelector(seat === info.bottom ? '.seat.me .pile .stack' : `.seat.opponent[data-seat="${seat}"] .pile .stack`)?.getBoundingClientRect() ?? null;
      const dealing = info.dealt || first.current;

      // Dealt cards: your hand and the opponent's backs fly in one by one from the middle of the table.
      let dealIndex = 0;
      const dealIn = (node: HTMLElement) => {
        const r = nowRect.get(node)!;
        const c = centre(r);
        node.animate(
          [
            { transform: `translate(${deck.x - c.x}px, ${deck.y - c.y}px) scale(0.6) rotate(-8deg)`, opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: DURATION, easing: EASE, delay: 60 * dealIndex++, fill: 'backwards' },
        );
      };

      if (dealing) {
        const mine = cards.filter((c) => c.closest('.hand'));
        const theirs = backs.filter((b) => b.closest('.seat.opponent'));
        const handBacks = backs.filter((b) => b.closest('.hand'));
        const ours = mine.length ? mine : handBacks;
        // Deal round the table, one card to each hand in turn, as a dealer would.
        const hands = [...Array.from(el.querySelectorAll('.seat.opponent')).map((seat) => theirs.filter((b) => seat.contains(b))), ours];
        const most = Math.max(...hands.map((h) => h.length));
        for (let i = 0; i < most; i++) for (const h of hands) if (h[i]) dealIn(h[i]);
      }

      const seen = new Set<number>();
      for (const node of cards) {
        const id = Number(node.dataset.card);
        seen.add(id);
        if (dealing && (node.closest('.hand') || node.closest('.seat.opponent .backs'))) continue;
        const now = nowRect.get(node)!;
        const prev = before.get(id);
        if (prev) {
          const a = centre(prev.rect);
          const b = centre(now);
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
          const sc = now.width ? prev.rect.width / now.width : 1;
          node.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sc})`, zIndex: 50 }, { transform: 'none', zIndex: 50 }], {
            duration: DURATION,
            easing: EASE,
          });
        } else if (info.moves && info.mover !== null) {
          // A card nobody saw before: the card the mover just played from their hand.
          const from = handOf(info.mover);
          if (!from) continue;
          const a = centre(from);
          const b = centre(now);
          node.animate(
            [
              { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(0.7)`, opacity: 0.2, zIndex: 50 },
              { transform: 'none', opacity: 1, zIndex: 50 },
            ],
            { duration: DURATION + 100, easing: EASE },
          );
        }
      }

      // Cards that left the screen: captured cards going under the pile top.
      if (info.moves && info.mover !== null) {
        const pile = pileOf(info.mover);
        if (pile) {
          const to = centre(pile);
          let k = 0;
          for (const [id, snap] of before) {
            if (seen.has(id)) continue;
            const ghost = document.createElement('div');
            ghost.className = 'motion-ghost';
            ghost.innerHTML = snap.html;
            Object.assign(ghost.style, {
              left: `${snap.rect.left}px`,
              top: `${snap.rect.top}px`,
              width: `${snap.rect.width}px`,
              height: `${snap.rect.height}px`,
            });
            document.body.appendChild(ghost);
            const a = centre(snap.rect);
            const anim = ghost.animate(
              [
                { transform: 'none', opacity: 1 },
                { transform: `translate(${to.x - a.x}px, ${to.y - a.y}px) scale(0.7)`, opacity: 0.3 },
              ],
              { duration: DURATION + 50, easing: EASE, delay: 40 * k++, fill: 'both' },
            );
            anim.onfinish = () => ghost.remove();
            anim.oncancel = () => ghost.remove();
          }
        }
      }
    }

    first.current = false;
    // Remember where every card is now, for the next change.
    const next = new Map<number, Snap>();
    for (const node of cards) next.set(Number(node.dataset.card), { rect: nowRect.get(node)!, html: node.outerHTML });
    snaps.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Other renders (a selection, a message) can move cards without a move being played: keep the
  // remembered places up to date, except for cards still in flight.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    for (const node of el.querySelectorAll<HTMLElement>('[data-card]')) {
      if (node.getAnimations?.().length) continue;
      const id = Number(node.dataset.card);
      const prev = snaps.current.get(id);
      if (prev) snaps.current.set(id, { rect: node.getBoundingClientRect(), html: prev.html });
    }
  });
}
