// Games around the engine: saving, what is drawn, the table's layout, the prepared positions, the words.
import { describe, expect, it } from 'vitest';
import { Rng, exactMoveKey, legalMovesExhaustive, mix, type State } from '@kassino/engine';
import { newGame, nextSlot, justAfter, places, playOn, restore, showNext, type Game } from '../src/jeu/partie.ts';
import { linesOf } from '../src/jeu/personnages.ts';
import { planTable, type Box } from '../src/jeu/plan.ts';
import { POSITION_NAMES, flaws, loadPosition } from '../src/jeu/positions.ts';
import { EMPTY, prepare, touchHand, touchItem } from '../src/jeu/tour.ts';
import { voices } from '../src/jeu/voix.ts';
import { REFUSAL_WORDS, TEXTS, wordCount } from '../src/textes.ts';

/** Whole games with random moves, builds and steals more often than chance. */
function* games(n: number, seed: number): Generator<Game> {
  for (let i = 0; i < n; i++) {
    const rng = new Rng(mix(seed, i));
    let g = newGame({ level: 'regular', seed: mix(seed, i, 1), seat: i & 1 });
    yield g;
    while (!g.s.done) {
      const moves = legalMovesExhaustive(g.s);
      const rich = moves.filter((m) => m.type === 'build' || m.type === 'takeover' || m.steals.length > 0);
      g = playOn(g, rich.length && rng.float() < 0.6 ? rng.pick(rich) : rng.pick(moves));
      yield g;
    }
  }
}
const cardsOf = (s: State) => [...s.hands.flat(), ...s.stock, ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()];

describe('saving', () => {
  it('replays a saved game to the same state and the same table', () => {
    for (const g of games(30, 3)) {
      if (g.log.length % 7) continue;
      const again = restore(JSON.parse(JSON.stringify(g.saved)));
      expect(again.s).toEqual(g.s);
      expect(again.shown).toEqual(g.shown);
      expect(again.log.length).toBe(g.log.length);
    }
  });

  it('refuses a saved move that is not legal', () => {
    const g = newGame({ level: 'regular', seed: 5, seat: 0 });
    const m = legalMovesExhaustive(g.s)[0];
    const other = g.s.hands[1][0];
    expect(() => restore({ ...g.saved, moves: [{ ...m, card: other }] })).toThrow(/illegal/);
  });
});

describe('what is drawn', () => {
  it('never moves a loose card, and shows each once', () => {
    let last: Game | null = null;
    for (const g of games(30, 4)) {
      const on = g.shown.slots.filter((c) => c !== null);
      expect(on.slice().sort()).toEqual(g.s.loose.slice().sort());
      if (last && g.log.length === last.log.length + 1) {
        for (const c of g.s.loose) if (last.s.loose.includes(c)) expect(g.shown.slots.indexOf(c)).toBe(last.shown.slots.indexOf(c));
        const m = g.log[g.log.length - 1].move;
        if (m.type === 'discard' && !g.s.done) expect(g.shown.slots.indexOf(m.card)).toBe(nextSlot(last.shown, m.pre));
      }
      last = g;
    }
  });

  it('shows the state right after a move: no new cards, nothing picked up yet', () => {
    for (const g of games(30, 5)) {
      const e = g.log[g.log.length - 1];
      if (!e) continue;
      const mid = justAfter(e.before, e.move);
      expect(cardsOf(mid).length).toBe(40);
      expect(mid.deal).toBe(e.before.deal);
      if (g.s.deal === e.before.deal && !g.s.done) {
        expect(mid.loose).toEqual(g.s.loose);
        expect(mid.piles).toEqual(g.s.piles);
      }
      if (e.move.type === 'discard') expect(mid.loose).toContain(e.move.card);
      expect(showNext(g.shown, mid).slots.length).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps every hand card at its place through a deal', () => {
    let before: (number | null)[] = [];
    for (const g of games(20, 6)) {
      const now = places(g, g.s);
      expect(now.filter((c) => c !== null).length).toBe(g.s.hands[g.saved.seat].length);
      if (g.log.length && g.log[g.log.length - 1].before.deal === g.s.deal && !g.s.done) {
        expect(now.length).toBe(before.length);
        now.forEach((c, i) => c !== null && expect(before[i]).toBe(c));
      }
      before = now;
    }
  });
});

describe('the table layout', () => {
  const inside = (b: Box, W: number, H: number) => b.x >= 0 && b.y >= 0 && b.x + b.w <= W + 0.01 && b.y + b.h <= H + 0.01;
  const covers = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;
  // Table sizes of the six windows of essais/mise-en-page.mjs, and a narrower one.
  it.each([[348, 200], [348, 280], [378, 250], [378, 304], [400, 555], [628, 440], [308, 200]])('%i x %i: everything is on the table and readable', (W, H) => {
    for (let slots = 1; slots <= 14; slots++) {
      const p = planTable(W, H, slots);
      const loose = Array.from({ length: slots }, (_, i) => p.loose(i));
      for (const count of [1, 2, 3, 5, 6, 7, 23]) {
        const builds = [p.build(0, count, false), p.build(1, count, false)];
        expect(covers(builds[0], builds[1])).toBe(false);
        for (const b of builds) {
          expect(inside(b, W, H)).toBe(true);
          for (const l of loose) expect(covers(b, l)).toBe(false);
        }
        expect(inside(p.build(0, count, true), W, H)).toBe(true);
      }
      loose.forEach((a, i) => {
        expect(inside(a, W, H)).toBe(true);
        expect(a.w).toBeGreaterThanOrEqual(44);
        // Rows may overlap, but the rank and suit at the top of a card always show.
        loose.forEach((b, j) => {
          if (i !== j && covers(a, b)) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(24);
        });
      });
    }
  });
});

describe('prepared positions', () => {
  it.each(POSITION_NAMES)('%s is a possible table, and its touches are accepted', (name) => {
    const p = loadPosition(name)!;
    expect(flaws(p.s)).toEqual([]);
    const pos = prepare(p.s);
    let t = EMPTY;
    let refused = false;
    for (const k of p.touches) {
      const a = k[0] === 'H' ? touchHand(pos, t, Number(k.slice(2))) : touchItem(pos, t, k);
      refused = !!a.refusal;
      t = a.turn;
    }
    expect(refused).toBe(name === 'refus');
    if (name === 'reprise-subie') expect(pos.moves.map(exactMoveKey)).toContain(exactMoveKey(p.answer!));
  });
});

describe('words', () => {
  it('refuses in fifteen words at most in both languages', () => {
    const rng = new Rng(9);
    const seen = new Set<string>();
    for (const g of games(40, 8)) {
      if (g.s.done) continue;
      const p = prepare(g.s);
      for (let i = 0; i < 6; i++) {
        const card = rng.pick(g.s.hands[g.s.toMove]);
        const one = touchHand(p, EMPTY, card);
        const keys = [...g.s.loose.map((c) => `L:${c}`), ...g.s.builds.map((b) => `B:${b.value}`)];
        let a = one;
        for (let k = 0; k < 3 && keys.length && !a.refusal; k++) a = touchItem(p, a.turn, rng.pick(keys));
        if (!a.refusal) continue;
        seen.add(a.refusal.why);
        for (const lang of ['fr', 'en'] as const) {
          for (const line of TEXTS[lang].refuse(g.s, a.refusal, { opp: 'Virgule' })) {
            expect(line).not.toMatch(/undefined|NaN/);
            expect(wordCount(line), line).toBeLessThanOrEqual(REFUSAL_WORDS);
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('tells every move in full sentences, never with a hole', () => {
    for (const g of games(40, 10)) {
      const e = g.log[g.log.length - 1];
      if (!e) continue;
      for (const lang of ['fr', 'en'] as const) {
        const t = TEXTS[lang];
        for (const line of [...t.mine(e.before, e.move, { opp: 'Virgule' }), ...t.theirs(e.before, e.move, { opp: 'Virgule' }), t.bubble(e.before, e.move)]) {
          expect(line).toMatch(/[.!]$/);
          expect(line, exactMoveKey(e.move)).not.toMatch(/undefined|NaN|\b0 (cartes?|cards?)\b| (build|construit|construis) 0/);
        }
      }
    }
  });

  it('speaks a few times in a game, only with lines the character has', () => {
    let lines = 0;
    let n = 0;
    for (const g of games(30, 12)) {
      if (!g.s.done) continue;
      n++;
      const v = voices(g.log, g.saved.seat, 'regular');
      expect(v.length).toBe(g.log.length);
      for (const x of v) {
        if (!x.line) continue;
        lines++;
        for (const lang of ['fr', 'en'] as const) expect(linesOf('regular', lang, x.line.kind)[x.line.pick]).toBeTruthy();
      }
    }
    expect(n).toBe(30);
    expect(lines).toBeLessThanOrEqual(3 * n);
  });
});
