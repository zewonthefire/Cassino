// The game screen's view of composed turns: which table items a move uses, and which are optional to point at.
import { describe, expect, it } from 'vitest';
import { legalMovesExhaustive, makeRules, parseCard, type State } from '../../../packages/engine/src/index.ts';
import { describeMove, implicitItems, moveItems } from '../src/game/describe.ts';
import { dictionaries } from '../src/i18n.ts';

const c = (t: string) => t.trim().split(/\s+/).map(parseCard);

const s: State = {
  rules: makeRules('khasino'),
  hands: [c('AS AD 2C 3S 3C 6D 6C 7D 8S 9S 10H'), c('2D 3D 4D 5D 6S 7S 8D 10S AC 5H'), c('2S 3H 4S 5C 6H 7H 7C 8H 8C 10C')],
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

describe('a take-over after table sets into your build', () => {
  it('also says the builds join', () => {
    const st: State = { ...s, hands: [c('3S 9S 2C'), s.hands[1], s.hands[2]], builds: [{ value: 6, owner: 2, cards: c('4H 2H'), sets: 1 }], loose: c('5C 4C') };
    const m = legalMovesExhaustive(st).find((x) => x.type === 'takeover' && x.preValue === 9 && x.card === parseCard('3S'));
    expect(m).toBeDefined();
    expect(describeMove(st, m!, dictionaries.fr)).toMatch(/réunie avec la construction de 9 déjà en place$/);
  });
});

describe('T1 on screen', () => {
  const m = legalMovesExhaustive(s).find((x) => x.type === 'takeover' && x.card === parseCard('3S') && x.steals.length === 1)!;

  it('your own 9-build is part of the take-over, and pointing at it is optional', () => {
    const items = moveItems(s, m);
    expect([...items].sort()).toEqual(['B:6', 'B:9', `P:${parseCard('9H')}`].sort());
    expect(implicitItems(s, m).has('B:9')).toBe(true);
  });

  it('says that the builds join', () => {
    expect(describeMove(s, m, dictionaries.fr)).toBe('Monter la construction de 6 à 9 avec le 3♠ (vole 9♥), réunie avec la construction de 9 déjà en place');
  });
});
