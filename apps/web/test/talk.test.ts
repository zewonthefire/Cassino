// Table talk (Alex, 2026-12-22): the township slap on a big computer play, "Ebanaaah !" when a computer
// gets burned, "Haïbo !" for surprises, and simple partner talk at four players.
import { describe, expect, it } from 'vitest';
import { legalMovesExhaustive, makeRules, parseCard, type Move, type State } from '../../../packages/engine/src/index.ts';
import { position } from '../../../packages/engine/test/helpers.ts';
import { talkFor, talkText } from '../src/game/talk.ts';
import { dictionaries } from '../src/i18n.ts';

const c = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);
const find = (s: State, pred: (m: Move) => boolean) => {
  const m = legalMovesExhaustive(s).find(pred);
  if (!m) throw new Error('no such move');
  return m;
};

describe('table talk', () => {
  it('you capture a computer build: the computer cries Ebanaaah', () => {
    const s = position({ me: '7H 2C', loose: '9C', builds: [{ value: 7, owner: 1, cards: '4S 3D' }], opp: '7S 5D' });
    const m = find(s, (x) => x.type === 'capture' && x.card === parseCard('7H'));
    const ev = talkFor(s, 0, m, [0]);
    expect(ev).toMatchObject({ kind: 'burned', speaker: 1 });
    expect(talkText(ev!, dictionaries.fr)).toBe('Ebanaaah !');
  });

  it('a computer lays a card alone as a build and announces it (Alex 16:37Z)', () => {
    const s = position({ me: '8H 2C', opp: '9S 9D', loose: '4C' });
    s.toMove = 1;
    const m = find(s, (x) => x.type === 'build' && x.card === parseCard('9S') && x.take.length === 0);
    const ev = talkFor(s, 1, m, [0]);
    expect(ev).toMatchObject({ kind: 'announce', speaker: 1, value: 9 });
    expect(talkText(ev!, dictionaries.fr)).toBe('Je construis 9 !');
  });

  it('a computer takes your build: the township slap', () => {
    const s = position({ me: '8H 2C', opp: '8S 5D', loose: '9C', builds: [{ value: 8, owner: 0, cards: '5S 3D' }] });
    s.toMove = 1;
    const m = find(s, (x) => x.type === 'capture' && x.card === parseCard('8S'));
    expect(talkFor(s, 1, m, [0])).toMatchObject({ kind: 'slap', speaker: 1 });
  });

  it('a computer wins five cards or more: slap; a small capture says nothing', () => {
    const s = position({ me: '2C', opp: '9S 5D', loose: '9C 4H 5H 3C 6D 10D' });
    s.toMove = 1;
    const big = find(s, (x) => x.type === 'capture' && x.card === parseCard('9S') && x.take.length >= 4);
    expect(talkFor(s, 1, big, [0])).toMatchObject({ kind: 'slap', speaker: 1 });
    const t = position({ me: '2C', opp: '9S 5D', loose: '9C 2H' });
    t.toMove = 1;
    const small = find(t, (x) => x.type === 'capture' && x.card === parseCard('9S'));
    expect(talkFor(t, 1, small, [0])).toBeNull();
  });

  it('you sweep the whole table: the computer says Haïbo', () => {
    const s = position({ me: '9H 2C', opp: '5D', loose: '9C 4H 5H' });
    const m = find(s, (x) => x.type === 'capture' && x.card === parseCard('9H') && x.take.length === 3);
    const ev = talkFor(s, 0, m, [0]);
    expect(ev).toMatchObject({ kind: 'haibo', speaker: 1 });
    expect(talkText(ev!, dictionaries.en)).toBe('Haibo!');
  });

  it('a plain discard says nothing, and two people on one device get no computer talk', () => {
    const s = position({ me: '9H 2C', opp: '5D', loose: '3C' });
    const lay = find(s, (x) => x.type === 'discard');
    expect(talkFor(s, 0, lay, [0])).toBeNull();
    const t = position({ me: '7H 2C', loose: '9C', builds: [{ value: 7, owner: 1, cards: '4S 3D' }], opp: '7S 5D' });
    const m = find(t, (x) => x.type === 'capture' && x.card === parseCard('7H'));
    expect(talkFor(t, 0, m, [0, 1])).toBeNull();
  });

  it('four players: the computer partner names the build it makes for the team', () => {
    const s: State = {
      rules: makeRules('khasino'),
      hands: [c('2C 3C'), c('4D 6D'), c('3S 8S'), c('5H 9H')],
      stock: [],
      loose: c('5C AD'),
      builds: [],
      piles: [[], [], [], []],
      deal: 1,
      toMove: 2,
      lastCapturer: -1,
      done: false,
      ply: 2,
      teams: [0, 1, 0, 1],
    };
    const m = find(s, (x) => x.type === 'build' && x.card === parseCard('3S') && x.value === 8);
    const ev = talkFor(s, 2, m, [0]);
    expect(ev).toMatchObject({ kind: 'hint', speaker: 2, value: 8 });
    expect(talkText(ev!, dictionaries.fr)).toContain('construction de 8');
  });
});
