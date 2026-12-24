// What the rules in use allow, asked to the engine itself on tiny tables rather than read option by option:
// when an option is added to Rules, the refusals and the Rules sheet follow without being written again.
import { legalMovesExhaustive, makeRules, parseCards, type Move, type Preset, type Rules, type State } from '@kassino/engine';

export interface Facts {
  /** The top of a pile can be taken by itself, with no card of that value on the table. */
  stealAlone: boolean;
  /** A capture with a stolen card needs a card or a build of its value already on the table. */
  stealBase: boolean;
  /** Once a stolen card is combined, the next one of the pile can be stolen in the same turn. */
  stealNext: boolean;
  /** The same after a stolen card that makes the value by itself. */
  stealOn: boolean;
  /** Three or four players: the tops of two opponents' piles can make a group together. */
  stealPair: boolean;
  /** A card uncovered during the turn can make a group with another stolen card. */
  stealHidden: boolean;
  /** Three or four players: several opponents' piles in one turn. */
  stealMany: boolean;
  /** A stolen card can go into a new build, into your own build, into the raise of a take-over. */
  stealNew: boolean;
  stealGrow: boolean;
  stealRaise: boolean;
  /** Loose cards of the new value can join a take-over. */
  raiseMore: boolean;
  /** A card laid alone can be announced as a build. */
  announce: boolean;
  /** Five spades or more score 1, instead of 2 for the most spades. */
  fiveSpades: boolean;
  /** The card that captured ends on top of the pile; otherwise the smallest card taken. */
  cardOnTop: boolean;
}

interface Tiny {
  hand: string;
  loose?: string;
  mine?: [number, string];
  theirs?: [number, string];
  piles?: string[];
}

/** The legal moves of the first hand card on a tiny table, seat 0 to play against one opponent per pile. */
function movesOn(rules: Rules, o: Tiny): Move[] {
  const cards = (x = '') => (x ? parseCards(x) : []);
  const piles = [[], ...(o.piles ?? ['']).map(cards)];
  const build = (owner: number, b?: [number, string]) => (b ? [{ value: b[0], owner, cards: cards(b[1]), sets: 1 }] : []);
  const s: State = {
    rules,
    hands: piles.map((_, i) => (i ? [] : cards(o.hand))),
    stock: [],
    loose: cards(o.loose),
    builds: [...build(0, o.mine), ...build(1, o.theirs)],
    piles,
    deal: 2,
    toMove: 0,
    lastCapturer: 1,
    done: false,
    ply: 0,
    ...(piles.length > 2 ? { teams: piles.map((_, i) => i) } : {}),
  };
  return legalMovesExhaustive(s).filter((m) => m.card === s.hands[0][0]);
}

const known = new Map<string, Facts>();

export function factsOf(rules: Rules): Facts {
  const key = JSON.stringify(rules);
  const old = known.get(key);
  if (old) return old;
  const some = (o: Tiny, ok: (m: Move) => boolean) => movesOn(rules, o).some(ok);
  const steals = (n: number, type: Move['type']) => (m: Move) => m.type === type && m.steals.length >= n;
  const facts: Facts = {
    stealAlone: some({ hand: '8S', piles: ['8H'] }, steals(1, 'capture')),
    stealBase: !some({ hand: '8S', loose: '6S', piles: ['2H'] }, steals(1, 'capture')),
    stealNext: some({ hand: '8S', loose: '8D 6S 5S', piles: ['3H 2H'] }, steals(2, 'capture')),
    stealOn: some({ hand: '8S', loose: '8D', piles: ['8C 8H'] }, steals(2, 'capture')),
    stealPair: some({ hand: '8S', loose: '8D', piles: ['5H', '3H'] }, steals(2, 'capture')),
    stealHidden: some({ hand: '8S', loose: '8D 6S', piles: ['3H 2H', '5H'] }, steals(3, 'capture')),
    stealMany: some({ hand: '8S', loose: '8D 6S 5S', piles: ['3H', '2H'] }, steals(2, 'capture')),
    stealNew: some({ hand: '3S 9S', loose: 'AS', piles: ['5H'] }, steals(1, 'build')) || some({ hand: '3S 8S', loose: '8D', piles: ['5H'] }, steals(1, 'build')),
    stealGrow: some({ hand: '3S 8S', mine: [8, '6C 2C'], piles: ['5H'] }, steals(1, 'build')),
    stealRaise: some({ hand: '3S 9S', theirs: [5, '3C 2C'], piles: ['AH'] }, steals(1, 'takeover')),
    raiseMore: some({ hand: '3S 8S', loose: '8D', theirs: [5, '3C 2C'] }, (m) => m.type === 'takeover' && m.take.length > 0),
    announce: some({ hand: '9S 9H' }, (m) => m.type === 'build' && !m.take.length),
    fiveSpades: rules.spadesFivePlus,
    cardOnTop: !!rules.pileKeepsOrder,
  };
  known.set(key, facts);
  return facts;
}
export const factsFor = (preset: Preset): Facts => factsOf(makeRules(preset));
