// The turn composer against the engine: every legal move can be composed, and nothing else can be confirmed.
import { describe, expect, it } from 'vitest';
import { Rng, apply, clone, dealFromDeck, exactMoveKey, fullDeck, legalMovesExhaustive, makeRules, mix, type Move, type State } from '@kassino/engine';
import { EMPTY, buttonsFor, prepare, read, touchHand, touchItem, type Position, type Turn } from '../src/jeu/tour.ts';

const GAMES = 260;

/** Positions of simulated two-player games. The players build and steal more than chance would, for rich tables. */
function* positions(preset: string, games: number, seed: number): Generator<State> {
  for (let g = 0; g < games; g++) {
    const rng = new Rng(mix(seed, g));
    const s = dealFromDeck(makeRules(preset), rng.shuffle(fullDeck()), 2);
    while (!s.done) {
      yield s;
      const moves = legalMovesExhaustive(s);
      const rich = moves.filter((m) => m.type === 'build' || m.type === 'takeover' || m.steals.length > 0);
      const pick = rich.length && rng.float() < 0.6 ? rng.pick(rich) : rng.pick(moves);
      apply(s, pick);
    }
  }
}

/** Every move the buttons can lead to, however many questions they ask. */
function reachable(options: Move[], path: string[] = []): Set<Move> {
  const out = new Set<Move>();
  const row = buttonsFor(options, path);
  expect(row.length).toBeLessThanOrEqual(3);
  for (const b of row) {
    if (b.kind === 'play') out.add(b.move);
    else for (const m of reachable(options, [...path, b.key])) out.add(m);
  }
  return out;
}

/** Touches the hand card and the items of a move in a random order; pile cards from the top down. */
function compose(p: Position, m: Move, rng: Rng): Turn {
  const steps: string[] = rng.shuffle(['H', ...p.items.get(m)!]);
  const depth = (k: string) => {
    const c = Number(k.slice(2));
    const pile = p.s.piles.find((x) => x.includes(c))!;
    return pile.length - pile.indexOf(c);
  };
  const piles = steps.filter((k) => k[0] === 'P').sort((a, b) => depth(a) - depth(b));
  let t = EMPTY;
  for (const k of steps) {
    const key = k[0] === 'P' ? piles.shift()! : k;
    const a = key === 'H' ? touchHand(p, t, m.card) : touchItem(p, t, key);
    if (a.refusal) throw new Error(`refused ${key} of ${exactMoveKey(m)}: ${a.refusal.why}`);
    t = a.turn;
  }
  return t;
}

describe.each([['khasino', GAMES], ['pagat', 60]] as const)('turn composer, %s rules', (preset, games) => {
  it('composes every legal move, in any order, and confirms only legal moves', () => {
    const rng = new Rng(7);
    let seen = 0;
    let composed = 0;
    for (const s of positions(preset, games, 11)) {
      seen++;
      const p = prepare(s);
      const legal = new Set(legalMovesExhaustive(s).map(exactMoveKey));
      // A sample of the richest positions, all moves elsewhere.
      const moves = p.moves.length > 60 ? rng.shuffle(p.moves.slice()).slice(0, 60) : p.moves;
      for (const m of moves) {
        const v = read(p, compose(p, m, rng));
        const can = reachable(v.options);
        expect(can.has(m)).toBe(true);
        for (const x of can) expect(legal.has(exactMoveKey(x))).toBe(true);
        composed++;
      }
    }
    expect(seen).toBeGreaterThan(games * 39);
    expect(composed).toBeGreaterThan(seen);
  }, 120_000);

  it('never confirms an illegal move after random touches, and always answers', () => {
    const rng = new Rng(21);
    for (const s of positions(preset, Math.round(games / 4), 23)) {
      const p = prepare(s);
      const legal = new Set(p.moves.map(exactMoveKey));
      const before = JSON.stringify(s);
      const pile = s.piles[1 - s.toMove];
      let t = EMPTY;
      for (let i = 0; i < 8; i++) {
        const keys = [...s.loose.map((c) => `L:${c}`), ...s.builds.map((b) => `B:${b.value}`)];
        const top = pile.filter((c) => !t.touched.includes(`P:${c}`)).pop();
        if (top !== undefined) keys.push(`P:${top}`);
        const hand = rng.float() < 0.4 || !keys.length;
        const card = rng.pick(s.hands[s.toMove]);
        const a = hand ? touchHand(p, t, card) : touchItem(p, t, rng.pick(keys));
        // Every touch does something the screen can show: a new turn, a refusal or a pulse.
        expect(a.turn !== t || a.refusal !== undefined || a.pulse !== undefined).toBe(true);
        if (a.refusal) expect(a.turn).toBe(t);
        t = a.turn;
        const v = read(p, t);
        if (t.card !== null || t.touched.length) expect(v.pool.length).toBeGreaterThan(0);
        for (const m of reachable(v.options)) {
          expect(legal.has(exactMoveKey(m))).toBe(true);
          expect(m.card).toBe(t.card);
          for (const k of t.touched) expect(p.items.get(m)!.has(k)).toBe(true);
        }
      }
      expect(JSON.stringify(s)).toBe(before);
    }
  }, 60_000);
});

describe('steps', () => {
  it('replaces the hand card and cancels on a second touch', () => {
    const s = clone(positions('khasino', 1, 5).next().value as State);
    const p = prepare(s);
    const [a, b] = s.hands[0];
    const one = touchHand(p, EMPTY, a).turn;
    expect(one.card).toBe(a);
    const two = touchHand(p, one, b).turn;
    expect(two.card).toBe(b);
    expect(touchHand(p, two, b).turn).toEqual(EMPTY);
  });
});
