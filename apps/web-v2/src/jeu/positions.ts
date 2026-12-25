// Test positions for the evaluators (?position=<name>). Never saved, never counted.
import { RANK, exactMoveKey, legalMovesExhaustive, makeRules, parseCards, type Move, type State } from '@kassino/engine';
import type { Person } from './convives.ts';

export interface TestPosition {
  s: State;
  /** Cards already touched when the position opens: hand card first, then items. */
  touches: string[];
  /** The computers' first moves, instead of the ones they would choose. */
  answers: ((m: Move) => boolean)[];
  /** By seat, with three or four players; empty for the person. */
  levels?: string[];
  /** Two people on one phone. */
  people?: Person[];
}

/** The move a prepared position asks of a computer: the biggest one that fits. */
export function scripted(s: State, fits: (m: Move) => boolean): Move | undefined {
  return legalMovesExhaustive(s).filter(fits).sort((a, b) => b.take.length + b.steals.length - a.take.length - a.steals.length || (exactMoveKey(a) < exactMoveKey(b) ? -1 : 1))[0];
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

/** Three or four players, seat 0 the person. Cards not named fill the hands, then lie at the bottom of the others' piles. */
interface Around {
  hands: string[];
  /** Cards in each hand. */
  size: number[];
  loose?: string;
  builds?: { value: number; seat: number; cards: string; sets?: number }[];
  piles: string[];
  toMove?: number;
  last: number;
  levels: string[];
  preset?: 'pagat';
}
function makeRound(o: Around): State {
  const cards = (t = '') => (t.trim() ? parseCards(t) : []);
  const s: State = {
    rules: makeRules(o.preset ?? 'khasino'),
    hands: o.hands.map((x) => cards(x)),
    stock: [],
    loose: cards(o.loose),
    builds: (o.builds ?? []).map((b) => ({ value: b.value, owner: b.seat, cards: cards(b.cards), sets: b.sets ?? 1 })),
    piles: o.piles.map((x) => cards(x)),
    teams: o.hands.length === 3 ? [0, 1, 2] : [0, 1, 0, 1],
    deal: 1,
    toMove: o.toMove ?? 0,
    lastCapturer: o.last,
    done: false,
    ply: 0,
  };
  const used = new Set([...s.hands.flat(), ...s.loose, ...s.builds.flatMap((b) => b.cards), ...s.piles.flat()]);
  const rest: number[] = [];
  for (let i = 0; i < 40; i++) if (!used.has((i * 7 + 3) % 40)) rest.push((i * 7 + 3) % 40);
  s.hands.forEach((h, seat) => {
    while (h.length < o.size[seat] && rest.length) h.push(rest.shift()!);
  });
  rest.forEach((c, i) => s.piles[1 + (i % (s.hands.length - 1))].unshift(c));
  s.ply = 40 - s.hands.flat().length;
  return s;
}

const REST: Setup = { me: 'AS 2D 3S 4C 5C 7H 8C 9D 10C 10D', opp: '7S', loose: '5D 9S 3H', builds: [{ value: 7, cards: '4H 3C' }], mine: '6S 8S 2H 6D 8D 4D AH AD 7C', theirs: '4S 5S 2S 10H 6C 2C 6H', oppCards: 9, deal: 2, last: 1 };

const SETUPS: Record<string, { setup: Setup | Around; touches?: string[]; answers?: ((m: Move) => boolean)[]; people?: Person[] }> = {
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
    answers: [(m) => m.type === 'capture' && m.value === 9 && m.steals.length > 0],
  },
  /** Two big builds: eleven cards of yours, seven of the computer's. */
  'grandes-constructions': {
    setup: { me: '10C 10D 3S 7C AH', opp: '8C 8S', loose: '4D 9C', builds: [{ value: 10, mine: true, cards: '7H 3D 6H 4S 9S AD 10H 8D 2S 5D 5C', sets: 6 }, { value: 8, cards: '5H 3H 6C 2C 7S AS 8H', sets: 4 }], mine: '2D 2H 6S', theirs: '4H 6D', oppCards: 5, deal: 2, last: 0 },
  },
  /** One card each: the last capture, the table picked up, then the end. */
  'derniere-carte': {
    setup: { me: '6D', opp: '4C', loose: '4H 2D 9H', mine: '3S 6S 8S 10S 10D AH AD 2C 5D 7C 7D 8D 9C 3H 5H 10H 6H', theirs: '4S 5S 2S 7S 9S AS AC 3C 5C 6C 8C 10C 2H 7H 8H 3D 4D 9D', oppCards: 1, deal: 2, last: 0 },
  },
  /** One card each at the end of the first deal: whoever plays the last one also opens the second. */
  'fin-de-donne': { setup: { me: '9S', opp: '4C', loose: '3H 6C', mine: '5S 3C AS AC 6D 9H 4H 8D', theirs: '10D 2D 5C 8H 7H 4D 8S 2S', oppCards: 1, deal: 1, last: 0 } },
  /** The computer is about to take your build of 7 over, with 3♣: it becomes its 10. */
  'reprise-montee': {
    setup: { me: 'AS 2D 4C 5C 7H 9D', opp: '3C 10S', loose: '9S 3H 2C', builds: [{ value: 7, mine: true, cards: '5D 2H' }], mine: '6S 8S', theirs: '4S 5S 2S', oppCards: 7, deal: 2, toMove: 1, last: 0 },
    answers: [(m) => m.type === 'takeover' && m.value === 10 && !m.steals.length && !m.pre.length],
  },
  /** Three players, in the middle of the game: a build on each side, two piles to steal from. */
  'trois-joueurs': {
    setup: { hands: ['AS 3D 4C 6H 8C 9D 10C 7S', '8D', '6C'], size: [8, 8, 8], loose: '9S 3H 4D 2C', builds: [{ value: 8, seat: 1, cards: '5D 3S' }, { value: 6, seat: 2, cards: '4H 2H' }], piles: ['10D 10S 2D', '7C AH 5H', '9H 3C'], last: 2, levels: ['', 'sharp', 'rookie'] },
  },
  /** Three players with the Pagat rules: spades score too, so both counts stand next to each pile. */
  'trois-pagat': {
    setup: { preset: 'pagat', hands: ['3H 6H 8C 9D', '5C 4C', '7H 6C'], size: [4, 4, 4], loose: '9S 4D 2C', piles: ['10D 10S 2D', '7C AH AS AC 2S 5S 5H', '9H AD 3S 6S 3C'], last: 2, levels: ['', 'master', 'casual'] },
  },
  /** Four players: your partner has a build of 7, one opponent a locked build of 9. */
  'quatre-joueurs': {
    setup: { hands: ['AS 2D 4C 7H 9D 10C', '9S', '7S', '5C'], size: [6, 6, 6, 6], loose: '3H 5H 8D', builds: [{ value: 7, seat: 2, cards: '4H 3C' }, { value: 9, seat: 1, cards: '5D 4D 9C', sets: 2 }], piles: ['6S 6H', '10S 10H', 'AH 8H', '2S 2C'], last: 0, levels: ['', 'casual', 'regular', 'sharp'] },
  },
  /** Every seat has a build, two of them big; the same character sits three times. */
  'quatre-constructions': {
    setup: { hands: ['5S 9D 3D 10C', '10D', '8S', '6H'], size: [4, 4, 4, 4], loose: 'AH 4S', builds: [{ value: 5, seat: 0, cards: '3C 2C' }, { value: 10, seat: 1, cards: '6S 4D 7C 3H 9C AS', sets: 3 }, { value: 8, seat: 2, cards: '5C 3S 8H 7H AC', sets: 3 }, { value: 6, seat: 3, cards: '4H 2H' }], piles: ['2D 7D', '9S 9H', '10S', '5D 5H'], last: 1, levels: ['', 'regular', 'regular', 'regular'] },
  },
  /** Four players, the fullest board: eight loose cards, a build for each. */
  'table-pleine': {
    setup: { hands: ['5S 9D 3D', '10D', '8S', '6H'], size: [3, 3, 3, 3], loose: '3H 5H 8D 10S AH 4S 9C 2C', builds: [{ value: 5, seat: 0, cards: '3C 2D' }, { value: 10, seat: 1, cards: '6S 4D' }, { value: 8, seat: 2, cards: '5C 3S' }, { value: 6, seat: 3, cards: '4H 2H' }], piles: ['2S 7D', '9S 9H', 'AS', '5D 7H'], last: 1, levels: ['', 'casual', 'regular', 'sharp'] },
  },
  /** The row is full: 8♠ waits on your own row, and the board makes room for it once you confirm. */
  'cinquieme-carte': { setup: { me: '8S 3S 4D 5C 10C', opp: '7S', loose: '10S 9C 7D 6H', mine: '2H 2D', theirs: '9H 5H', oppCards: 5, deal: 2, last: 0 }, touches: ['H:8S'] },
  'sixieme-carte': {
    setup: { hands: ['8S 3S 4D 5C', '9D', '7S', ''], size: [4, 4, 4, 4], loose: '10S 9C 7D 6H 5D', builds: [{ value: 9, seat: 1, cards: '5S 4H' }, { value: 7, seat: 2, cards: '4C 3H' }], piles: ['2H', '9S 9H', '10D', '5H 10H'], last: 1, levels: ['', 'casual', 'regular', 'sharp'] },
    touches: ['H:8S'],
  },
  /** One after the other, two opponents take from you: your build of 9, then the top of your pile. */
  'perte-double': {
    setup: { hands: ['AS 9D 2D 5C 8C', '9C', '8D', '10C'], size: [5, 6, 6, 6], loose: '10S 3H 2H', builds: [{ value: 9, seat: 0, cards: '5D 4D' }], piles: ['6S 8S 6D 5H', '4S 2S', 'AH', '7D 7S'], toMove: 1, last: 0, levels: ['', 'sharp', 'rookie', 'casual'] },
    answers: [(m) => m.type === 'capture' && m.value === 9 && !m.steals.length, (m) => m.type === 'discard' && RANK[m.card] === 8 && !m.preValue, (m) => m.type === 'capture' && m.value === 10 && m.steals.length === 1 && m.take.length > 1],
  },
  /** Losses next to builds that stand: your partner's 10 is taken and they build again, a card is stolen from you. Many scoring cards won. */
  'pertes-et-points': {
    setup: { hands: ['8C 9D 2D 5C', '10H', '3C 3S 10S', '9C'], size: [4, 4, 4, 4], loose: '9S 4H', builds: [{ value: 8, seat: 0, cards: '6H 2H' }, { value: 10, seat: 2, cards: '7H 3H' }], piles: ['AC 6D 5H', 'AS 2S 10D', '6C', 'AH AD 4C'], toMove: 1, last: 0, levels: ['', 'casual', 'regular', 'sharp'] },
    answers: [(m) => m.type === 'capture' && m.value === 10 && !m.steals.length, (m) => m.type === 'build' && m.value === 3, (m) => m.type === 'capture' && m.value === 9 && m.steals.length === 1],
  },
  /** The three longest moves at once: your partner's 5 raised with a card of each of you stolen, your 10 grown, then taken with two more cards. */
  'coups-longs': {
    setup: { hands: ['10H 2D 8C', '4H 9C', '10S 3H 5S', '10C'], size: [5, 6, 6, 6], loose: '4S 2H 7D', builds: [{ value: 10, seat: 0, cards: '6S 4C' }, { value: 9, seat: 1, cards: '5D 4D' }, { value: 5, seat: 2, cards: '3C 2C' }], piles: ['7S 6H 9H', 'AS', '7H 8H 9S', 'AH'], toMove: 1, last: 0, levels: ['', 'casual', 'regular', 'sharp'] },
    answers: [(m) => m.type === 'takeover' && m.value === 9 && m.steals.length === 2 && !m.take.length, (m) => m.type === 'build' && m.value === 10 && m.take.length === 1 && !m.steals.length, (m) => m.type === 'capture' && m.value === 10 && m.steals.length === 2 && m.take.length === 2],
  },
  /** The longest theft: the first to play takes a 10 from you and one from your partner. */
  'vol-aux-deux': {
    setup: { hands: ['8C 2D 5H', '10S', '7C', '9D'], size: [4, 5, 5, 5], loose: '4H 10C', piles: ['6S 10H', 'AS', '9H 10D', 'AH'], toMove: 1, last: 0, levels: ['', 'casual', 'regular', 'sharp'] },
    answers: [(m) => m.type === 'capture' && m.steals.length === 2 && m.steals.every((c) => c % 10 === 9), (m) => m.type === 'discard', (m) => m.type === 'discard'],
  },
  /** Your partner loses two builds in a round, one to each opponent, next to a build that stays. */
  'partenaire-perd-deux': {
    setup: { hands: ['8C 9D 2D 5C', '10H 6S', '3C 3S 10S', '3D 7C'], size: [4, 4, 4, 4], loose: '9S 4H', builds: [{ value: 6, seat: 1, cards: '4D 2S' }, { value: 10, seat: 2, cards: '7H 3H' }], piles: ['AC 6D 5H', 'AS 10D', '6C', 'AH AD 4C'], toMove: 1, last: 0, levels: ['', 'casual', 'regular', 'sharp'] },
    answers: [(m) => m.type === 'capture' && m.value === 10 && !m.steals.length, (m) => m.type === 'build' && m.value === 3, (m) => m.type === 'capture' && m.value === 3 && !m.steals.length],
  },
  /** 9♦ takes 9♠ and digs into the pile: 5♥ with 4♥, 9♣ by itself, 6♠ with 3♣. */
  'vols-en-chaine': {
    setup: { me: '9D 2C 3D 7H 10S', loose: '9S 4H 3C', mine: '5S 8D', theirs: '2D 6S 9C 5H', oppCards: 6, deal: 2, last: 1 },
  },
  /** The computer does it to you: 9♦ takes 9♠ and three cards of your pile. */
  'vols-subis': {
    setup: { me: '2C 3D 7H 10S 8H', opp: '9D', loose: '9S 4H 3C', mine: '2D 6S 9C 5H', theirs: '5S 8D', oppCards: 6, deal: 2, toMove: 1, last: 0 },
    answers: [(m) => m.type === 'capture' && m.steals.length === 3 && !m.pre.length],
  },
  /** The same with three players: 5♥ and 4♣, the tops of two piles, go together, then the cards beneath. */
  'vols-a-trois': {
    setup: { hands: ['9D 2C 3D 7H 10S', '', ''], size: [5, 5, 5], loose: '9S 3H', piles: ['5S 8D', '2S 9C 5H', '2D 6D 4C'], last: 1, levels: ['', 'sharp', 'rookie'] },
  },
  /** 10♠ takes your build of 10 and the two tens on top of the other pile: they wait beside its four cards. */
  'vols-a-cote': {
    setup: { me: '10S 2C 3D 7H 8D', loose: '4H 9S', builds: [{ value: 10, mine: true, cards: '3C AH 2D 4C' }], mine: '5S 2S', theirs: '6S 10D 10C', oppCards: 5, deal: 2, last: 1 },
    touches: ['H:10S', 'B:10', 'P:10C', 'P:10D'],
  },
  /** Two people on one phone: the screen that asks to pass it. */
  passage: { setup: { ...REST, last: 0 }, people: [{ n: 1, name: 'Naledi' }, { n: 2, name: '' }] },
  /** Three players, the very start: thirteen cards in hand, one on the table. */
  'main-13': {
    setup: { hands: ['AS AH 2S 3D 4C 5H 6S 7D 7C 8H 9S 10D 10H', '', ''], size: [13, 13, 13], loose: '9H', piles: ['', '', ''], last: -1, levels: ['', 'casual', 'master'] },
  },
};

export const POSITION_NAMES = Object.keys(SETUPS);

export function loadPosition(name: string): TestPosition | null {
  const x = SETUPS[name];
  if (!x) return null;
  const around = 'hands' in x.setup;
  const s = around ? makeRound(x.setup as Around) : make(x.setup as Setup);
  const touches = (x.touches ?? []).map((k) => (k[0] === 'B' ? k : `${k[0]}:${parseCards(k.slice(2))[0]}`));
  return { s, touches, answers: x.answers ?? [], levels: around ? (x.setup as Around).levels : x.people ? ['', ''] : undefined, people: x.people };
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
