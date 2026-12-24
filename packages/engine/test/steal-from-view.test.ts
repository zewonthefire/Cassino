// Successive steals (Alex, 2026-12-24): they go on as long as they match, and start from what was in view.
import { describe, expect, it } from 'vitest';
import { exactMoveKey, legalMoves, legalMovesExhaustive, makeRules, parseCard, type Build, type Move, type State } from '../src/index.ts';
import { sameCards } from './helpers.ts';

const cards = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);

/** Seat 0 to play against two opponents; the last card of a pile is its top. */
function table(p: { me: string; loose?: string; piles: [string, string]; build?: { owner: number; value: number; cards: string }; rules?: string }): State {
  const builds: Build[] = p.build ? [{ ...p.build, cards: cards(p.build.cards), sets: 1 }] : [];
  return {
    rules: makeRules(p.rules ?? 'khasino'), hands: [cards(p.me), cards('2C'), cards('2D')], stock: [], loose: cards(p.loose ?? ''), builds,
    piles: [[], cards(p.piles[0]), cards(p.piles[1])], deal: 1, toMove: 0, lastCapturer: -1, done: false, ply: 9, teams: [0, 1, 2],
  };
}

const stole = (steals: string, take = '') => (m: Move) => sameCards(m.steals, steals) && sameCards(m.take, take);
const both = (s: State, ok: (m: Move) => boolean) => {
  const all = legalMovesExhaustive(s);
  const keys = new Set(all.map(exactMoveKey));
  const fast = legalMoves(s);
  for (const m of fast) expect(keys.has(exactMoveKey(m))).toBe(true);
  return { person: all.some(ok), computer: fast.some(ok) };
};
const yes = { person: true, computer: true };
const no = { person: false, computer: false };
const theirs9 = { owner: 1, value: 9, cards: '6C 3C' };
const my9 = { owner: 0, value: 9, cards: '6C 3C' };

describe('stealFromView', () => {
  it('taking a 9-build: a 9 stolen alone uncovers the next 9, then a 5 that goes with a 4 of the table', () => {
    const s = table({ me: '9S 10C', loose: '4C', piles: ['8S 5H 9D 9H', ''], build: theirs9 });
    expect(both(s, stole('9H 9D 5H', '4C'))).toEqual(yes);
    s.rules = makeRules('khasino:stealFromView=0');
    expect(both(s, stole('9H 9D', ''))).toEqual(no);
  });

  it('two pile tops in view, from two opponents, make 9 together', () => {
    const s = table({ me: '9S 10C', piles: ['8S 5H', '8D 4H'], build: theirs9 });
    expect(both(s, stole('5H 4H'))).toEqual(yes);
    s.rules = makeRules('khasino:stealFromView=0');
    expect(both(s, stole('5H 4H'))).toEqual(no);
  });

  it('two pile tops in view and a table card make 9 together', () => {
    expect(both(table({ me: '9S 10C', loose: '2H', piles: ['8S 4H', '8D 3H'], build: theirs9 }), stole('4H 3H', '2H'))).toEqual(yes);
  });

  it('two cards of the same pile do not go together: the second was hidden', () => {
    expect(both(table({ me: '9S 10C', piles: ['4H 5H', ''], build: theirs9 }), (m) => m.steals.includes(parseCard('4H')))).toEqual(no);
  });

  it('an uncovered card does not go with a stolen card of the other pile', () => {
    expect(both(table({ me: '9S 10C', piles: ['5H 9H', '8D 4H'], build: theirs9 }), (m) => m.steals.includes(parseCard('5H')))).toEqual(no);
  });

  it('my 9-build: the played card goes with a pile top in view, or with one of each opponent', () => {
    expect(both(table({ me: '4S 9S 10C', piles: ['8S 5H', ''], build: my9 }), (m) => m.type === 'build' && stole('5H')(m))).toEqual(yes);
    expect(both(table({ me: '3S 9S 10C', piles: ['8S 4H', '8D 2H'], build: my9 }), (m) => m.type === 'build' && stole('4H 2H')(m))).toEqual(yes);
  });

  it('the played card never counts on a hidden card', () => {
    // My 8-build: stealing the 8 uncovers a 5, but my 3 may not rest on it.
    const s = table({ me: '3S 8C 10C', piles: ['5H 8H', ''], build: { owner: 0, value: 8, cards: '6C 2C' } });
    expect(both(s, (m) => m.steals.includes(parseCard('5H')) || m.preSteals.includes(parseCard('5H')))).toEqual(no);
  });

  it('a steal still needs the build or a card of its value on the table, and never starts a build', () => {
    expect(both(table({ me: '9S 10C', piles: ['8S 5H', '8D 4H'] }), (m) => m.steals.length > 0)).toEqual(no);
    expect(both(table({ me: '4S 9S 9C', loose: '9D', piles: ['8S 5H', ''] }), (m) => m.type === 'build' && m.steals.length > 0)).toEqual(no);
  });

  it('two pile tops do not go into my build on their own: the played card must join it', () => {
    expect(both(table({ me: '10C 9S', piles: ['8S 5H', '8D 4H'], build: my9 }), (m) => m.card === parseCard('10C') && m.preSteals.length > 0)).toEqual(no);
  });
});
