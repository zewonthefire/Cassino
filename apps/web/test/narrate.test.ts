// The game log's sentences (Alex, 17:17Z: a clear log so players can follow what happens).
import { describe, expect, it } from 'vitest';
import { legalMovesExhaustive, makeRules, parseCard, type State } from '../../../packages/engine/src/index.ts';
import { narrate, sweptCount } from '../src/game/narrate.ts';
import { dictionaries } from '../src/i18n.ts';

const c = (t: string) => (t.trim() ? t.trim().split(/\s+/).map(parseCard) : []);
const names = ['Toi', 'Ordinateur 1', 'Ordinateur 2', 'Partenaire'];

const t1: State = {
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

describe('narrate', () => {
  const who = { nameOf: (seat: number) => names[seat], isYou: (seat: number) => seat === 0 };

  it('tells the person what they did, with the pile a card was stolen from and the build it joined', () => {
    const m = legalMovesExhaustive(t1).find((x) => x.type === 'takeover' && x.card === parseCard('3S') && x.steals.length === 1)!;
    expect(narrate(t1, m, who, dictionaries.fr)).toBe(
      'Tu montes la construction de 6 d’Ordinateur 2 à 9 avec le 3♠ et la reprends, en volant 9♥ dans le tas d’Ordinateur 1, réunie avec ta construction de 9.',
    );
    expect(narrate(t1, m, who, dictionaries.en)).toBe(
      'You raise Ordinateur 2’s 6-build to 9 with 3♠ and take it over, stealing 9♥ from Ordinateur 1’s pile, joined with your 9-build.',
    );
  });

  it('names the computer in the third person', () => {
    const s: State = { ...t1, toMove: 1, hands: [t1.hands[0], c('9D 2D'), t1.hands[2]], loose: c('9H 6C'), builds: [], piles: [[], [], c('3C')] };
    const m = legalMovesExhaustive(s).find((x) => x.type === 'capture' && x.steals.length === 1)!;
    expect(narrate(s, m, who, dictionaries.fr)).toBe('Ordinateur 1 prend 9♥ + 6♣ avec le 9♦, en volant 3♣ dans le tas d’Ordinateur 2.');
  });

  it('a discard, and adding to the partner\'s build', () => {
    const s: State = {
      ...t1,
      hands: [c('3S 8D 2C'), c('2D'), c('9C'), c('2H')],
      loose: c('5C'),
      builds: [{ value: 8, owner: 2, cards: c('5S 3H'), sets: 1 }],
      piles: [[], [], [], []],
      teams: [0, 1, 0, 1],
    };
    const who4 = { nameOf: (seat: number) => ['Toi', 'Ordinateur 1', 'Partenaire', 'Ordinateur 2'][seat], isYou: (seat: number) => seat === 0 };
    const moves = legalMovesExhaustive(s);
    const add = moves.find((x) => x.type === 'build' && x.card === parseCard('3S'))!;
    expect(narrate(s, add, who4, dictionaries.fr)).toBe('Tu ajoutes 3♠ + 5♣ à la construction de 8 de Partenaire 🔒.');
    const lay = moves.find((x) => x.type === 'discard' && x.card === parseCard('2C'))!;
    expect(narrate(s, lay, who4, dictionaries.fr)).toBe('Tu poses le 2♣ sur la table.');
  });

  it('names each pile when cards are stolen from two piles in one turn', () => {
    const s: State = { ...t1, piles: [[], c('9D 9H'), c('AH 9C')], loose: c('9S'), builds: [] };
    s.hands = [c('9S 2C'), s.hands[1], s.hands[2]];
    s.loose = c('2D');
    const m = { type: 'capture' as const, card: c('9S')[0], value: 9, take: [], steals: c('9H 9C'), sets: 0, pre: [], preValue: 0, preSets: 0, preSteals: [] };
    const text = narrate(s, m, who, dictionaries.fr);
    expect(text).toContain('9♥ dans le tas d’Ordinateur 1 et 9♣ dans le tas d’Ordinateur 2');
  });

  it('counts the cards swept at the end', () => {
    const s: State = { ...t1, hands: [c('7S'), [], []], loose: c('7H 4C AD'), builds: [], piles: [[], [], []] };
    const m = legalMovesExhaustive(s).find((x) => x.type === 'capture')!;
    expect(sweptCount(s, m)).toBe(2);
  });
});
