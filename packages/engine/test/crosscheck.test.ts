// The fast generator (legalMoves, capped, used by bots and the lab) against the exhaustive one (used for human
// moves): every fast move must be legal, and both must agree on what a move does.
import { describe, expect, it } from 'vitest';
import { apply, clone, exactMoveKey, legalMoves, legalMovesExhaustive, makeRules, newGame, Rng, type State } from '../src/index.ts';

const norm = (s: State) =>
  JSON.stringify({
    hands: s.hands.map((h) => h.slice().sort((a, b) => a - b)),
    loose: s.loose.slice().sort((a, b) => a - b),
    builds: s.builds.map((b) => ({ ...b, cards: b.cards.slice().sort((a, c) => a - c) })).sort((a, b) => a.value - b.value),
    piles: s.piles,
    rest: [s.stock, s.deal, s.toMove, s.lastCapturer, s.done],
  });

describe('fast generator against exhaustive generator', () => {
  for (const preset of ['khasino', 'khasino:stealFromView=0', 'khasino:takeoverStealNeedsJoin=0', 'pagat']) {
    it(`${preset}: fast moves are a subset of legal moves on 150 random games`, () => {
      let checked = 0;
      for (let g = 0; g < 150; g++) {
        const rng = new Rng(5000 + g);
        const s = newGame(makeRules(preset), rng);
        while (!s.done) {
          const fast = legalMoves(s);
          const all = legalMovesExhaustive(s);
          const keys = new Set(all.map(exactMoveKey));
          expect(fast.length).toBeGreaterThan(0);
          for (const m of fast) expect(keys.has(exactMoveKey(m))).toBe(true);
          checked += fast.length;
          // Explore with both generators so the fast one meets positions it would not steer to itself.
          const pick = rng.float() < 0.3 ? all[rng.int(all.length)] : fast[rng.int(fast.length)];
          const next = clone(s);
          apply(next, pick);
          apply(s, pick);
          expect(norm(next)).toBe(norm(s));
        }
      }
      expect(checked).toBeGreaterThan(1000);
    });
  }
});
