import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Card motion for the game screen, done with FLIP: after each change of position, every card that moved
 * slides from where it was to where it is now. Cards are matched by their data-card id.
 * Moves are played in steps so a player can follow them (Alex, 2026-12-22):
 * - Build, take-over, discard: the played card lands first, then each other card joins it one by one
 *   (table cards, then stolen pile tops sliding out of their pile).
 * - Capture: the played card goes to the cards it takes; they gather there (stolen cards come out of their
 *   piles), pause, then fly together to the capturer's pile.
 * - A card uncovered under a stolen pile top fades in where it is.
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
  /** The card the mover played, and the kind of move. */
  played?: number | null;
  kind?: 'capture' | 'build' | 'takeover' | 'discard' | null;
}

interface Snap {
  rect: DOMRect;
  html: string;
}

const DURATION = 450;
/** A step of a move: the played card's flight, then each joining card. */
const STEP = 600;
const JOIN_GAP = 110;
/** A capture: gather (40%), pause (to 62%), then to the pile. */
const CAPTURE = 1350;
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
      for (const node of cards) seen.add(Number(node.dataset.card));
      const capture = info.moves && info.mover !== null && info.kind === 'capture';
      const pileRect = info.mover !== null ? pileOf(info.mover) : null;
      const pileTo = pileRect ? centre(pileRect) : deck;

      // Where captured cards gather: around the table cards taken, else the middle of the table.
      let gather = deck;
      if (capture) {
        const onTable = [...before].filter(([id, snap]) => {
          if (seen.has(id)) return false;
          const c = centre(snap.rect);
          return c.x >= tableRect.left && c.x <= tableRect.right && c.y >= tableRect.top && c.y <= tableRect.bottom;
        });
        if (onTable.length) {
          gather = {
            x: onTable.reduce((t, [, sn]) => t + centre(sn.rect).x, 0) / onTable.length,
            y: onTable.reduce((t, [, sn]) => t + centre(sn.rect).y, 0) / onTable.length,
          };
        }
      }
      // Captured cards fan out a little at the gathering point, so each one stays visible.
      let fanIndex = 0;
      const fan = () => {
        const k = fanIndex++;
        return { x: gather.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 16, y: gather.y };
      };

      let joinIndex = 0;
      for (const node of cards) {
        const id = Number(node.dataset.card);
        if (dealing && (node.closest('.hand') || node.closest('.seat.opponent .backs'))) continue;
        const now = nowRect.get(node)!;
        const b = centre(now);
        const prev = before.get(id);
        const isPlayed = info.played !== undefined && info.played !== null && id === info.played;
        let start = prev ? centre(prev.rect) : null;
        if (!start && isPlayed && info.mover !== null) {
          const from = handOf(info.mover);
          if (from) start = centre(from);
        }
        if (capture && isPlayed && start) {
          // The capturing card: to the cards it takes, a pause, then on top of the pile.
          const g = fan();
          node.animate(
            [
              { transform: `translate(${start.x - b.x}px, ${start.y - b.y}px)`, zIndex: 60, offset: 0 },
              { transform: `translate(${g.x - b.x}px, ${g.y - b.y}px) scale(1.05)`, zIndex: 60, offset: 0.4 },
              { transform: `translate(${g.x - b.x}px, ${g.y - b.y}px) scale(1.05)`, zIndex: 60, offset: 0.62 },
              { transform: 'none', zIndex: 60, offset: 1 },
            ],
            { duration: CAPTURE, easing: 'ease-in-out' },
          );
          continue;
        }
        if (prev && start) {
          const dx = start.x - b.x;
          const dy = start.y - b.y;
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
          const sc = now.width ? prev.rect.width / now.width : 1;
          // In a move, the played card lands first and the others join it one after another.
          const delay = info.moves && info.mover !== null && !isPlayed ? STEP * 0.6 + JOIN_GAP * joinIndex++ : 0;
          node.animate(
            [
              { transform: `translate(${dx}px, ${dy}px) scale(${sc})`, zIndex: 50 },
              { transform: 'none', zIndex: 50 },
            ],
            { duration: info.moves && info.mover !== null ? STEP : DURATION, easing: EASE, delay, fill: 'backwards' },
          );
        } else if (info.moves && info.mover !== null && isPlayed && start) {
          // The played card, never seen before (a computer's card): from its hand.
          node.animate(
            [
              { transform: `translate(${start.x - b.x}px, ${start.y - b.y}px) scale(0.7)`, opacity: 0.2, zIndex: 50 },
              { transform: 'none', opacity: 1, zIndex: 50 },
            ],
            { duration: STEP, easing: EASE },
          );
        } else if (info.moves && info.mover !== null && node.closest('.pile')) {
          // A card uncovered under a stolen pile top, or a new pile top: fades in once the move is done.
          node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: capture ? CAPTURE * 0.9 : STEP, fill: 'backwards' });
        }
      }

      // Cards that left the screen. In a capture they gather with the capturing card, then fly to the pile.
      if (info.moves && info.mover !== null) {
        let k = 0;
        for (const [id, snap] of before) {
          if (seen.has(id)) continue;
          // The mover's old pile top, now under the new cards: it stays where it is.
          if (pileRect) {
            const c = centre(snap.rect);
            if (c.x >= pileRect.left - 8 && c.x <= pileRect.right + 8 && c.y >= pileRect.top - 8 && c.y <= pileRect.bottom + 8) continue;
          }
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
          let anim: Animation;
          if (capture) {
            const g = fan();
            const wait = 0.12 + Math.min(k++, 6) * 0.03; // the capturing card sets off first
            anim = ghost.animate(
              [
                { transform: 'none', opacity: 1, offset: 0 },
                { transform: 'none', opacity: 1, offset: wait },
                { transform: `translate(${g.x - a.x}px, ${g.y - a.y}px)`, opacity: 1, offset: 0.42 },
                { transform: `translate(${g.x - a.x}px, ${g.y - a.y}px)`, opacity: 1, offset: 0.62 },
                { transform: `translate(${pileTo.x - a.x}px, ${pileTo.y - a.y}px) scale(0.7)`, opacity: 0.25, offset: 1 },
              ],
              { duration: CAPTURE, easing: 'ease-in-out', fill: 'both' },
            );
          } else {
            anim = ghost.animate(
              [
                { transform: 'none', opacity: 1 },
                { transform: `translate(${pileTo.x - a.x}px, ${pileTo.y - a.y}px) scale(0.7)`, opacity: 0.3 },
              ],
              { duration: DURATION + 50, easing: EASE, delay: 40 * k++, fill: 'both' },
            );
          }
          anim.onfinish = () => ghost.remove();
          anim.oncancel = () => ghost.remove();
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
    const present = new Set<number>();
    for (const node of el.querySelectorAll<HTMLElement>('[data-card]')) {
      present.add(Number(node.dataset.card));
      if (node.getAnimations?.().length) continue;
      const id = Number(node.dataset.card);
      // New cards too, such as the computer's card shown face up just before it plays it.
      snaps.current.set(id, { rect: node.getBoundingClientRect(), html: node.outerHTML });
    }
    // A card shown for a moment and gone without a move (a pile card uncovered by a cancelled steal) is forgotten.
    for (const id of [...snaps.current.keys()]) if (!present.has(id)) snaps.current.delete(id);
  });
}
