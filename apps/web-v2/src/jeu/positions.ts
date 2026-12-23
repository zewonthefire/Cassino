// Test positions for the evaluators (?position=<name>). Never saved, never counted.
import { RANK, exactMoveKey, legalMovesExhaustive, makeRules, parseCards, type Move, type State } from '@kassino/engine';

export interface TestPosition {
  s: State;
  /** Cards already touched when the position opens: hand card first, then items. */
  touches: string[];
  /** The computer's first move, instead of the one it would choose. */
  answer?: Move;
}

interface Setup {
  me: string;
  /** Cards the computer surely holds; the rest is filled with cards not in play. */
  opp?: string;
  loose?: string;
  builds?: { value: number; mine?: boolean; cards: string; sets?: number }[];
  /** Piles, bottom first. */
  mine?: string;
  theirs?: string;
  oppCards: number;
  deal: 1 | 2;
  toMove?: 0 | 1;
  last: 0 | 1;
}

/** Seat 0 is the person. Cards not named go to the computer's hand, then to the stock (deal 1) or the piles. */
function make(o: Setup): State {
  const cards = (t = '') => (t.trim() ? parseCards(t) : []);
  const s: State = {
    rules: makeRules('khasino'),
    hands: [cards(o.me), cards(o.opp)],
    stock: [],
    loose: cards(o.loose),
    builds: (o.builds ?? []).map((b) => ({ value: b.value, owner: b.mine ? 0 : 1, cards: cards(b.cards), sets: b.sets ?? 1 })),
    piles: [cards(o.mine), cards(o.theirs)],
    deal: o.deal,
    toMove: o.toMove ?? 0,
    lastCapturer: o.last,
    done: false,
    ply: 0,
  };
  const used = new Set([...s.hands.flat(), ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()]);
  const rest: number[] = [];
  // Mixed order, always the same: 7 has no common factor with 40.
  for (let i = 0; i < 40; i++) if (!used.has((i * 7 + 3) % 40)) rest.push((i * 7 + 3) % 40);
  while (s.hands[1].length < o.oppCards && rest.length) s.hands[1].push(rest.shift()!);
  if (o.deal === 1) s.stock = rest;
  // Second deal: every other card has been taken. They lie at the bottom of the piles.
  else rest.forEach((c, i) => s.piles[i % 2].unshift(c));
  s.ply = 40 - s.hands.flat().length - s.stock.length;
  return s;
}

const REST: Setup = { me: 'AS 2D 3S 4C 5C 7H 8C 9D 10C 10D', opp: '7S', loose: '5D 9S 3H', builds: [{ value: 7, cards: '4H 3C' }], mine: '6S 8S 2H 6D 8D 4D AH AD 7C', theirs: '4S 5S 2S 10H 6C 2C 6H', oppCards: 9, deal: 2, last: 1 };

const SETUPS: Record<string, { setup: Setup; touches?: string[]; answer?: (m: Move) => boolean }> = {
  /** Screen 2 of the mock-up: a build of 7 against you, three loose cards, ten cards in hand. */
  repos: { setup: REST },
  /** 9♦ on 9♠ is ready, and 3♥ with the stolen 6♥ could join. */
  vol: { setup: REST, touches: ['H:9D', 'L:9S'] },
  /** 8♣ on 9♠: refused, with the way out. */
  refus: { setup: REST, touches: ['H:8C', 'L:9S'] },
  /** 10♣ can be laid or announced as a build. */
  'deux-coups': { setup: REST, touches: ['H:10C'] },
  /** 4♠ with 4♦: take, build 4, build 8. */
  'trois-coups': { setup: { me: '4S 4C 8D 2C 6H 9S 10D AH 7S 3D', loose: '4D 10S 6C', mine: '2H 9H 3C', theirs: '5S 5H 7D', oppCards: 9, deal: 2, last: 0 }, touches: ['H:4S', 'L:4D'] },
  /** The computer is about to capture your build of 9 and steal the top of your pile. */
  'reprise-subie': {
    setup: { me: 'AS 2D 4C 5C 8C 9D 10C', opp: '9C 7S', loose: '3H 2H', builds: [{ value: 9, mine: true, cards: '5D 4D' }], mine: '6S 8S 6D 8D 4H AH 7D 3S 7C 6H', theirs: '4S 5S 2S 10H 6C 2C', oppCards: 8, deal: 2, toMove: 1, last: 0 },
    answer: (m) => m.type === 'capture' && m.value === 9 && m.steals.length > 0,
  },
  /** Two big builds: eleven cards of yours, seven of the computer's. */
  'grandes-constructions': {
    setup: { me: '10C 10D 3S 7C AH', opp: '8C 8S', loose: '4D 9C', builds: [{ value: 10, mine: true, cards: '7H 3D 6H 4S 9S AD 10H 8D 2S 5D 5C', sets: 6 }, { value: 8, cards: '5H 3H 6C 2C 7S AS 8H', sets: 4 }], mine: '2D 2H 6S', theirs: '4H 6D', oppCards: 5, deal: 2, last: 0 },
  },
  /** One card each: the last capture, the table picked up, then the end. */
  'derniere-carte': {
    setup: { me: '6D', opp: '4C', loose: '4H 2D 9H', mine: '3S 6S 8S 10S 10D AH AD 2C 5D 7C 7D 8D 9C 3H 5H 10H 6H', theirs: '4S 5S 2S 7S 9S AS AC 3C 5C 6C 8C 10C 2H 7H 8H 3D 4D 9D', oppCards: 1, deal: 2, last: 0 },
  },
};

export const POSITION_NAMES = Object.keys(SETUPS);

export function loadPosition(name: string): TestPosition | null {
  const x = SETUPS[name];
  if (!x) return null;
  const s = make(x.setup);
  const touches = (x.touches ?? []).map((k) => `${k[0]}:${parseCards(k.slice(2))[0]}`);
  const answer = x.answer ? legalMovesExhaustive(s).filter(x.answer).sort((a, b) => b.take.length + b.steals.length - a.take.length - a.steals.length || (exactMoveKey(a) < exactMoveKey(b) ? -1 : 1))[0] : undefined;
  return { s, touches, answer };
}

/** Problems of a test position, for the tests: 40 different cards, builds that add up, a value card for each owner. */
export function flaws(s: State): string[] {
  const out: string[] = [];
  const all = [...s.hands.flat(), ...s.stock, ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()];
  if (all.length !== 40 || new Set(all).size !== 40) out.push(`${all.length} cards, ${new Set(all).size} different`);
  for (const b of s.builds) {
    const sum = b.cards.reduce((n, c) => n + RANK[c], 0);
    if (sum !== b.value * b.sets) out.push(`build ${b.value}: ${sum} in ${b.sets} sets`);
    if (!s.hands[b.owner].some((c) => RANK[c] === b.value)) out.push(`no ${b.value} in the owner's hand`);
  }
  return out;
}
