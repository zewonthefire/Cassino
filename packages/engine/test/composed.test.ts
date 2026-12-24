// Composed turns (Alex, 2026-12-21 16:49Z): one hand card, one main action, and every addition that targets
// its value, played together on Confirm. Position T1 is from Alex's screenshot (three players).
import { describe, expect, it } from 'vitest';
import { apply, clone, exactMoveKey, legalMoves, legalMovesExhaustive, makeRules, parseCard, type Move, type State } from '../src/index.ts';

const c = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);

function t1(hand = 'AS AD 2C 3S 3C 6D 6C 7D 8S 9S 10H'): State {
  return {
    rules: makeRules('khasino'),
    hands: [c(hand), c('2D 3D 4D 5D 6S 7S 8D 10S AC 5H'), c('2S 3H 4S 5C 6H 7H 7C 8H 8C 10C')],
    stock: [],
    loose: [],
    builds: [
      { value: 9, owner: 0, cards: c('5S 4D'), sets: 1 },
      { value: 6, owner: 2, cards: c('4H 2H'), sets: 1 },
    ],
    piles: [[], c('9D 9H'), c('AH 9C 10D')],
    deal: 1,
    toMove: 0,
    lastCapturer: 2,
    done: false,
    ply: 6,
    teams: [0, 1, 2],
  };
}

const isT1 = (m: Move) =>
  m.type === 'takeover' && m.card === parseCard('3S') && m.value === 9 && m.steals.length === 1 && m.steals[0] === parseCard('9H');

describe('composed turn T1: take over, steal, join your own build', () => {
  it('is legal for the person (exhaustive) and for the computer (fast generator)', () => {
    const s = t1();
    expect(legalMovesExhaustive(s).some(isT1)).toBe(true);
    // The computer steals all it can: here the 9♦ under the 9♥ too.
    expect(legalMoves(s).some((m) => m.type === 'takeover' && m.steals[0] === parseCard('9H'))).toBe(true);
  });

  it('gives one locked 9-build: the raised 6, the stolen 9, then your old build; 9♠ stays in hand', () => {
    const s = t1();
    const m = legalMovesExhaustive(s).find(isT1)!;
    const next = clone(s);
    apply(next, m);
    expect(next.builds.length).toBe(1);
    const b = next.builds[0];
    expect(b.owner).toBe(0);
    expect(b.value).toBe(9);
    expect(b.sets).toBe(3);
    // The 6-build's cards stay where they were and the 3♠ goes on them; then the stolen 9♥, then 5♠ 4♦.
    expect(b.cards).toEqual(c('4H 2H 3S 9H 5S 4D'));
    expect(next.hands[0]).toContain(parseCard('9S'));
    expect(next.piles[1]).toEqual(c('9D'));
  });

  it('the 9♦ under the stolen 9♥ follows with stealFromView only', () => {
    const takes9D = (s: State) => legalMovesExhaustive(s).some((m) => m.type === 'takeover' && m.steals.includes(parseCard('9D')));
    const s = t1();
    expect(takes9D(s)).toBe(true);
    s.rules = makeRules('khasino:stealFromView=0');
    expect(takes9D(s)).toBe(false);
  });

  it('without a 9 in hand, no take-over to 9', () => {
    const s = t1('AS AD 2C 3S 3C 6D 6C 7D 8S 10H');
    expect(legalMovesExhaustive(s).some((m) => m.type === 'takeover' && m.value === 9)).toBe(false);
  });
});

describe('illegal compositions', () => {
  const base = (p: Partial<State>): State => ({
    rules: makeRules('khasino'),
    hands: [[], c('2D')],
    stock: [],
    loose: [],
    builds: [],
    piles: [[], []],
    deal: 2,
    toMove: 0,
    lastCapturer: -1,
    done: false,
    ply: 0,
    ...p,
  });

  it('a lone stolen 7 with no 7 on the table is not captured', () => {
    const s = base({ hands: [c('7S 2C'), c('2D')], piles: [[], c('7H')] });
    expect(legalMovesExhaustive(s).some((m) => m.steals.length > 0)).toBe(false);
    expect(legalMoves(s).some((m) => m.steals.length > 0)).toBe(false);
  });

  it('your own 7-build cannot be raised to 9', () => {
    const s = base({ hands: [c('2C 9S 7S'), c('2D')], builds: [{ value: 7, owner: 0, cards: c('4C 3C'), sets: 1 }] });
    expect(legalMovesExhaustive(s).some((m) => m.value === 9 && (m.type === 'build' || m.type === 'takeover'))).toBe(false);
  });

  it('a take-over never goes above 10, and never onto a locked build', () => {
    const s = base({
      hands: [c('4C 10S 9S'), c('2D')],
      builds: [
        { value: 7, owner: 1, cards: c('4H 3H'), sets: 1 },
        { value: 5, owner: 1, cards: c('3D 2D 5H'), sets: 2 },
      ],
    });
    const tk = legalMovesExhaustive(s).filter((m) => m.type === 'takeover');
    expect(tk.some((m) => m.value > 10)).toBe(false); // 7 + 4 = 11
    expect(tk.some((m) => m.value === 9)).toBe(false); // locked 5 + 4
    expect(legalMoves(s).some((m) => m.type === 'takeover')).toBe(false);
  });

  it('chained steals in one capture: 4 + stolen 5, then 7 + the uncovered 2 (R15)', () => {
    const s = base({ hands: [c('9S AC'), c('2D')], loose: c('9H 4C 7C'), piles: [[], c('2H 5H')] });
    const m = legalMovesExhaustive(s).find((x) => x.type === 'capture' && x.steals.length === 2);
    expect(m).toBeDefined();
    expect(m!.steals).toEqual(c('5H 2H'));
    const next = clone(s);
    apply(next, m!);
    expect(next.piles[1]).toEqual([]);
    expect(next.piles[0][next.piles[0].length - 1]).toBe(parseCard('9S')); // the capturing card on top
  });

  it('every move plays exactly one hand card', () => {
    const s = t1();
    for (const m of legalMovesExhaustive(s)) {
      expect(s.hands[0]).toContain(m.card);
      expect([...m.take, ...m.pre, ...m.steals, ...m.preSteals].some((x) => s.hands[0].includes(x))).toBe(false);
    }
  });

  it('fast moves are a subset of the exhaustive ones in T1', () => {
    const s = t1();
    const keys = new Set(legalMovesExhaustive(s).map(exactMoveKey));
    for (const m of legalMoves(s)) expect(keys.has(exactMoveKey(m))).toBe(true);
  });
});
