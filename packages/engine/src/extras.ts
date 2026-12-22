// Small helpers the game needs on top of the engine.
import type { Move } from './engine.ts';

export function fullDeck(): number[] {
  return Array.from({ length: 40 }, (_, i) => i);
}

/**
 * A key naming the exact cards of a move. The engine's moveKey groups equivalent cards (any plain 4 is the
 * same 4 to a bot); the interface needs to tell the 4♥ from the 4♣ on the table.
 */
export function exactMoveKey(m: Move): string {
  const sorted = (xs: number[]) => xs.slice().sort((a, b) => a - b).join('.');
  // Steals as a set: from one pile their order is fixed (top first), and piles may be visited in any order.
  return `${m.type}|${m.card}|${m.value}|${sorted(m.take)}|${sorted(m.steals)}|${m.preValue}|${sorted(m.pre)}|${sorted(m.preSteals)}`;
}
