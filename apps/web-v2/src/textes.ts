// Every word of the second version, in French and English. One whole sentence per language: a sentence is
// never glued together from translated pieces. Card names (9♦) are written plainly; the interface draws them.
// Functions returning a list give the same sentence from longest to shortest: the screen keeps the longest that fits.
import { POINTS, RANK, cardName, orderBuildCards, takeoverFrom, type Build, type Move, type Preset, type State } from '@kassino/engine';
import { together, type Place, type Players } from './jeu/convives.ts';
import type { Order } from '@kassino/bots';
import type { Pace } from './jeu/memoire.ts';
import type { Loss, Result } from './jeu/partie.ts';
import type { TableLook } from './jeu/tables.ts';
import type { StyleNom } from './styles/contrat.ts';
import type { Facts } from './jeu/regles.ts';
import { cardsOf, type Refused, type Why } from './jeu/tour.ts';

export type Lang = 'fr' | 'en';

// ---------------------------------------------------------------- groups of cards

/** The cards of a move split into sets that each make `value`, the way they are laid. */
export function setsOf(cards: readonly number[], value: number, first: readonly number[], stolen: readonly number[]): number[][] {
  const out: number[][] = [];
  let set: number[] = [];
  let sum = 0;
  for (const c of orderBuildCards([...cards], value, first, stolen)) {
    set.push(c);
    sum += RANK[c];
    if (sum >= value) {
      out.push(set);
      set = [];
      sum = 0;
    }
  }
  if (set.length) out.push(set);
  return out;
}

type Naming = 'cards' | 'ranks';
const rankName = (c: number) => (RANK[c] === 1 ? 'A' : String(RANK[c]));
/** A refusal is read at a glance: a reason and a way out, in this many words at most. */
export const REFUSAL_WORDS = 15;
export const wordCount = (x: string) => x.replace(/[«»+=:;,.!?…]/g, ' ').trim().split(/\s+/).length;
const wordName = (c: number, lang: Lang) => (RANK[c] === 1 ? (lang === 'fr' ? 'as' : 'ace') : String(RANK[c]));
/** French: de Virgule, d’Énigme. */
const de = (name: string) => (/^[aeiouyéèêâîôû]/i.test(name) ? `d’${name}` : `de ${name}`);
const total = (a: readonly number[]) => a.reduce((n, x) => n + x, 0);
/** English: a 7, an 8. */
const an = (v: number) => `${v === 8 ? 'an' : 'a'} ${v}`;
const nameOf = (c: number, how: Naming) => (how === 'cards' ? cardName(c) : rankName(c));

/** Whose pile a stolen card comes from: said only where several could be meant. */
type Victim = { mine: true } | { name: string } | null;
interface Words {
  stolen: (c: string, from: Victim) => string;
  and: string;
}
const W: Record<Lang, Words> = {
  fr: { stolen: (c, x) => (!x ? `${c} volé` : 'mine' in x ? `${c} de ton tas` : `${c} volé à ${x.name}`), and: ' et ' },
  en: { stolen: (c, x) => (!x ? `stolen ${c}` : 'mine' in x ? `${c} from your pile` : `${c} from ${x.name}’s pile`), and: ' and ' },
};
const joinList = (parts: string[], lang: Lang) => (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + W[lang].and + parts[parts.length - 1]);
const once = (x: string[]) => [...new Set(x)];
/** The levels of two others, the same one said once: « niveaux » for two. */
const plural = (levels: string[]) => (once(levels).length > 1 ? 'x' : '');
const joinOr = (parts: string[], lang: Lang) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${lang === 'fr' ? 'ou' : 'or'} ${parts[parts.length - 1]}`);
type Say = (c: number) => string;
const sumText = (set: readonly number[], stolen: readonly number[], say: Say) =>
  // The stolen card is said last: "3 + 6 volé".
  [...set.filter((c) => !stolen.includes(c)), ...set.filter((c) => stolen.includes(c))].map(say).join(' + ');
const setsText = (sets: number[][], stolen: readonly number[], say: Say) => sets.map((x) => sumText(x, stolen, say));
/** With two players there is only one pile to steal from: nobody is named. */
const victimOf = (s: State, owner: number, names: Names): Victim => (s.hands.length === 2 || names === NOBODY ? null : owner === names.me ? { mine: true } : { name: names.of(owner) });
/** Ranks alone, "6 volé à Gourmand" for a stolen card. */
const plainly = (s: State, stolen: readonly number[], names: Names, lang: Lang): Say => (c) => (stolen.includes(c) ? W[lang].stolen(rankName(c), victimOf(s, s.piles.findIndex((p) => p.includes(c)), names)) : rankName(c));
/** What a move steals, one entry per pile: the person's first. */
function thefts(s: State, m: Move, names: Names): { from: number; cards: number[] }[] {
  const taken = [...m.preSteals, ...m.steals];
  return s.piles.map((p, from) => ({ from, cards: taken.filter((c) => p.includes(c)) })).filter((x) => x.cards.length).sort((a, b) => Number(b.from === names.me) - Number(a.from === names.me));
}
/** Two thefts in a row: the verb is said once, unless the first was from the person ("t'a volé 3♥ et volé 4♠ à Gourmand"). */
const robberies = (list: string[], lang: Lang) => {
  const verb = /^(volé|vole|stole|steals) /;
  return list.map((x, i) => (i && verb.test(list[0]) ? x.replace(verb, '') : x)).join(lang === 'fr' ? ' et ' : ' and ');
};
/** What the card itself took, "3 de ton tas et 4♠ du tas de Gourmand": part of a count said just before. */
function amongThem(s: State, m: Move, names: Names, lang: Lang): string {
  const all = thefts(s, { ...m, preSteals: [] }, names).map(({ from, cards }) => {
    const what = cards.length > 2 ? `${cards.length}` : joinList(cards.map(cardName), lang);
    if (lang === 'fr') return `${what} ${from === names.me ? 'de ton tas' : `du tas ${de(names.of(from))}`}`;
    return `${what} from ${from === names.me ? 'your' : `${names.of(from)}’s`} pile`;
  });
  return `${lang === 'fr' ? 'dont' : 'including'} ${all.join(lang === 'fr' ? ' et ' : ' and ')}`;
}
/** The shortest sentences sum the cards up: what was stolen, and from whom, is still said. */
const theftsFr = (s: State, m: Move, names: Names, past: boolean): string[] =>
  thefts(s, m, names).map(({ from, cards }) => {
    const what = cards.length > 2 ? `${cards.length} cartes` : joinList(cards.map(cardName), 'fr');
    return from === names.me ? `${past ? 't’a volé' : 'te vole'} ${what}` : `${past ? 'volé' : 'vole'} ${what} à ${names.of(from)}`;
  });
const theftsEn = (s: State, m: Move, names: Names, past: boolean): string[] =>
  thefts(s, m, names).map(({ from, cards }) => `${past ? 'stole' : 'steals'} ${cards.length > 2 ? `${cards.length} cards` : joinList(cards.map(cardName), 'en')} from ${from === names.me ? 'you' : names.of(from)}`);

/** The pieces of a move the sentences need. */
function parts(s: State, m: Move, lang: Lang, how: Naming, names: Names = NOBODY) {
  const me = s.toMove;
  const taken = [...m.preSteals, ...m.steals];
  const say: Say = (c) => {
    if (!taken.includes(c)) return nameOf(c, how);
    const owner = s.piles.findIndex((p) => p.includes(c));
    return W[lang].stolen(nameOf(c, how), victimOf(s, owner, names));
  };
  const raiseSteal = m.type === 'takeover' && takeoverFrom(m) + RANK[m.card] < m.value ? m.steals.slice(0, 1) : [];
  const extra = m.type === 'takeover' ? [...m.take, ...m.steals.slice(raiseSteal.length)] : [...m.take, ...m.steals];
  const withCard = m.type === 'build' ? [m.card, ...extra] : extra;
  const grows = m.type === 'build' || m.type === 'takeover';
  // Whatever was stolen comes first: "8♦ from your pile and 8♥", where "8♥ and 8♦ from your pile" would say both were. With two players the word "stolen" is on the card itself.
  const stolenFirst = (sets: number[][]) => (s.hands.length === 2 ? sets : [...sets].sort((a, b) => Number(b.some((c) => taken.includes(c))) - Number(a.some((c) => taken.includes(c)))));
  const sets = stolenFirst(setsOf(withCard, m.value, [m.card], m.steals));
  return {
    me,
    captured: m.type === 'capture' ? s.builds.find((b) => b.value === m.value) : undefined,
    raised: m.type === 'takeover' ? s.builds.find((b) => b.value === takeoverFrom(m) && b.owner !== me) : undefined,
    /** The build this move grows: one's own, or the partner's. */
    joined: grows ? s.builds.find((b) => b.value === m.value) : undefined,
    raise: [m.card, ...raiseSteal].map(say).join(' + '),
    /** A take-over's sum, in ranks: "7 + 2 = 9". */
    sum: m.type === 'takeover' ? `${[takeoverFrom(m), ...[m.card, ...raiseSteal].map(rankName)].join(' + ')} = ${m.value}` : '',
    groups: setsText(sets, m.steals, say),
    /** The groups without the cards stolen one by one, and those cards: a verb of their own tells them. */
    others: setsText(sets.filter((x) => x.length > 1 || !m.steals.includes(x[0])), m.steals, say),
    alone: sets.flatMap((x) => (x.length === 1 && m.steals.includes(x[0]) ? x : [])),
    pre: m.preValue ? setsText(stolenFirst(setsOf([...m.pre, ...m.preSteals], m.preValue, [], m.preSteals)), m.preSteals, say) : [],
    preOwn: s.builds.some((b) => b.owner === me),
  };
}

/** A sentence in pieces: words, a card (and whose pile it came from), a build and its owner; words with a shorter form for a line that is too long. */
export type Piece = string | { card: number; from?: number } | { build: number; seat: number } | { long: string; short: string; /** When even that is too long: the verb alone, the colour around a card or a build says whose it was. */ least?: string };
/** Words of a trace: whose build is the person's own, their side's, the player's own, or somebody else's. */
type Whose = 'yours' | 'ours' | 'own' | 'other';
const TOLD: Record<Lang, { took: Record<Whose, string>; over: Record<Whose, string>; grew: Record<Whose, string>; took2: string; many: (n: number) => string; robbed: (whom?: 'yours' | 'ours') => string; built: string; laid: string; /** In as few letters as it takes. */ brief: (x: string) => string; /** The verb alone. */ verb: (x: string) => string }> = {
  fr: {
    took: { yours: 'a pris ton', ours: 'a pris votre', own: 'a pris son', other: 'a pris le' },
    over: { yours: 'a repris ton', ours: 'a repris votre', own: 'a repris son', other: 'a repris le' },
    grew: { yours: 'a agrandi ton', ours: 'a agrandi votre', own: 'a agrandi son', other: 'a agrandi le' },
    took2: 'a pris', many: (n) => `${n} cartes`, robbed: (x) => (x === 'yours' ? 't’a volé' : x ? 'vous a volé' : 'a volé'), built: 'a construit', laid: 'a posé', brief: (x) => x.replace(/^a /, ''), verb: (x) => x.replace(/^(t’a|vous a) | (ton|votre|son|le)$/, ''),
  },
  en: {
    took: { yours: 'took your', ours: 'took your team’s', own: 'took their', other: 'took the' },
    over: { yours: 'raised your', ours: 'raised your team’s', own: 'raised their', other: 'raised the' },
    grew: { yours: 'added to your', ours: 'added to your team’s', own: 'added to their', other: 'added to the' },
    took2: 'took', many: (n) => `${n} cards`, robbed: (x) => (x === 'yours' ? 'stole your' : x ? 'stole your team’s' : 'stole'), built: 'built', laid: 'laid', brief: (x) => x.replace('your team’s', 'our'), verb: (x) => x.replace(/ (your|our|their|the)$/, ''),
  },
};
/**
 * One thing only, the one that matters most to the person: their build, their card, then the rest. What a move takes from
 * their side is told whole: a build and cards, or the cards of both partners.
 */
function piecesOf(s: State, m: Move, names: Names, w: (typeof TOLD)[Lang]): Piece[] {
  const by = s.toMove;
  const whose = (b: Build): Whose => (b.owner === names.me ? 'yours' : b.owner === by ? 'own' : together(s, b.owner, names.me) ? 'ours' : 'other');
  const both = (long: string, short = w.brief(long), least = w.verb(short)): Piece => (least === long ? long : { long, short, least: least === short ? undefined : least });
  const said = (words: Record<Whose, string>, b: Build): Piece[] => [both(words[whose(b)]), { build: b.value, seat: b.owner }];
  const cards = (all: readonly number[], from?: number): Piece[] => (all.length > 2 ? [w.many(all.length)] : all.map((card) => (from === undefined ? { card } : { card, from })));
  const hit = s.builds.find((b) => b.value === (m.type === 'takeover' ? takeoverFrom(m) : m.type === 'discard' ? 0 : m.value));
  const robbed = thefts(s, m, names);
  // The person's cards come first (`thefts`).
  const lost = together(s, by, names.me) ? [] : robbed.filter((x) => together(s, x.from, names.me)).flatMap(({ from, cards }) => cards.map((card) => ({ card, from })));
  const partners = lost.some((x) => x.from !== names.me);
  if (m.type !== 'build' && hit && hit.owner !== by && !together(s, by, names.me) && together(s, hit.owner, names.me))
    return [...said(m.type === 'capture' ? w.took : w.over, hit), ...(lost.length > 1 ? [both(`+ ${w.many(lost.length)}`, `+${lost.length}`)] : lost.length ? ['+', ...lost] : [])];
  if (lost.length) return [both(w.robbed(partners ? 'ours' : 'yours')), ...(lost.length > 2 ? [w.many(lost.length)] : lost)];
  if (m.type === 'takeover' && hit) return said(w.over, hit);
  if (m.type === 'capture' && hit) return said(w.took, hit);
  if (robbed.length) return [both(w.robbed()), ...cards(robbed[0].cards, robbed[0].from)];
  // Named, or counted with the card that takes them: the same count as on the case.
  const won = cardsOf(s, m);
  if (m.type === 'capture') return [both(w.took2), ...(won.length > 3 ? [w.many(won.length)] : cards(won.filter((c) => c !== m.card)))];
  if (m.type === 'build') return hit ? said(w.grew, hit) : [both(w.built), { build: m.value, seat: by }];
  return [both(w.laid), { card: m.card }];
}

// ---------------------------------------------------------------- the dictionaries

export interface Texts {
  lang: Lang;
  subtitle: string;
  goal: string;
  play: string;
  resume: string;
  /** The device keeps nothing more: the game saved is an earlier moment. */
  resumeOld: string;
  newGame: string;
  /** On the button of a new game, while another one of the same mode waits. */
  replaces: string;
  /** The first touch on « Nouvelle partie » while a game waits, then what a second one does. */
  eraseIt: string;
  eraseAgain: string;
  /** The names of the opponents, and the partner's. */
  newGameWith: (players: Players, names: string[]) => string;
  facing: (players: Players, names: string[], partner: string | null) => string;
  justDealt: string;
  resumeAt: (deal: number, mine: number, theirs: number) => string;
  resumeThree: (points: [name: string | null, points: number][]) => string;
  resumeFour: (mine: number, theirs: number) => string;
  /** "Deal 1 of 2", always in sight. */
  dealOf: (deal: number) => string;
  lastMove: (sentence: string) => string;
  players: string;
  modes: { two: string; three: string; four: string; here: string };
  /** Two people on one phone. */
  pair: { /** The winner's last word, without a character's face. */ won: [string, string]; title: string; about: string; name: (n: number) => string; newGame: string; /** The button on their face. */ head: (name: string, now: string | null) => string };
  facingPair: (a: string, b: string) => string;
  resumePair: (deal: number, a: string, x: number, b: string, y: number) => string;
  passTo: (name: string) => string;
  /** Under it: who just played, and that the move will be shown. */
  /** `moves`: how many the other has just played, 1 or 2. */
  passAfter: (name: string, moves: number) => string;
  /** The same person opens the second deal after ending the first. */
  passAgain: string;
  passFirst: string;
  itsMe: string;
  verdictPair: (first: string, a: number, b: number) => string;
  tables: { title: string } & Record<TableLook, string>;
  styles: { title: string } & Record<StyleNom, string>;
  styleFailed: (name: string) => string;
  opponent: string;
  rules: string;
  help: string;
  /** On the home screen. */
  helpDuring: string;
  language: string;
  otherLanguage: string;
  otherLanguageShort: string;
  record: (won: number, played: number) => string;
  /** Levels, not people: the three of a level share their results. */
  recordAgainst: (levels: string[], partner: string | null, won: number, played: number) => string;
  newBest: (levels: string[], partner: string | null, points: number) => string;
  notCounted: (name: string) => string;
  /** Places around the table. */
  seats: Record<Place, string>;
  partner: string;
  /** Two people gave the same name. */
  sameNames: string;
  /** Under the partner's name. */
  together: string;
  us: string;
  them: string;
  /** After "2 points", when everybody plays alone. */
  ofSeven: string;
  /** Over the same points, line by line, at the end. */
  outOf: string;
  threeTip: (preset: Preset) => string;
  /** What a yellow tab on a card of the hand means. */
  tabTip: string;
  /** While the cards are dealt: who plays first, null for the person. */
  starts: (name: string | null) => string;
  teamTip: (value: number, name: string) => string;
  never: string;
  // table
  back: string;
  menu: string;
  journal: string;
  hint: string;
  table: string;
  yourHand: (n: number) => string;
  /** Read aloud with a card of the hand: which one of how many. */
  cardOf: (i: number, n: number) => string;
  /** Read aloud: whose it is, or who speaks, then what. */
  says: (who: string, what: string) => string;
  yourPile: string;
  theirPile: (name: string) => string;
  emptyPile: string;
  inHand: (n: number) => string;
  cards: (n: number) => string;
  spades: (n: number) => string;
  points: (n: number) => string;
  /** The same in very little room. */
  pointsShort: (n: number) => string;
  lastTaker: string;
  /** Same, on the pile's own label. */
  lastTakerShort: string;
  locked: string;
  you: string;
  seeCards: (n: number) => string;
  /** What a touch on a face opens; null: on the person's own case. */
  about: (name: string | null) => string;
  /** `ours`, at four: the build of the partner, or of an opponent. */
  buildName: (b: Build, owner: string | null, ours?: boolean) => string;
  /** The table, read aloud: which way the turn goes. */
  tableRound: string;
  close: string;
  confirm: string;
  confirmDo: (what: string) => string;
  ask: (what: string) => string;
  turnPhone: string;
  // states read aloud
  state: { inTurn: string; possible: string; canTake: string; canBuild: string; onlyLay: string; chosen: string };
  // the sentence
  yourTurn: string[];
  nothingToTake: string[];
  /** Said once per device, next to the first build: what it is for, and the risk. */
  /** `safe`: no other card of that value can come out any more, from what the person has seen. */
  buildNote: (s: State, m: Move, safe: boolean) => string;
  /** Several others: a move of the round once it is over, on one line, without its subject: a face stands before it. Never says who holds what now. */
  did: (s: State, m: Move, names: Names) => string[];
  /** On the button, while the round is written above it. */
  yourMove: string;
  yourLay: string;
  thinking: (name: string) => string[];
  /** The network of a hard level is on its way; `pct` when it can be counted. */
  arriving: (name: string, pct: number | null) => string;
  notArrived: (name: string) => string;
  /** The game's own script, when « Jouer » is pressed before it is there. */
  screensComing: string;
  screensFailed: string;
  tryAgain: string;
  standIn: (name: string) => string[];
  whichCard: (items: string[]) => string[];
  /** Hand card chosen, nothing ready: what to touch next, by name, else in general. */
  touchNext: (card: string, can: { take: boolean; build: boolean; raise: boolean; lay: boolean }, near: { take?: string; build?: { on: string; value: number }; raise?: { on: string; value: number } }) => string[];
  /** Said when a locked build is touched. */
  lockedWhy: string;
  /** The hand card and what is with it. "+" only ever adds up. */
  goOn: (card: string, items: string[]) => string[];
  question: (card: string, items: string[], verbs: string[]) => string[];
  /** A build among the cards touched. */
  itsBuild: (value: number, mine: boolean) => string;
  verb: (s: State, m: Move, names: Names) => string;
  verbOf: (kind: string) => string;
  button: (s: State, m: Move, among: Move[]) => string;
  mine: (s: State, m: Move, names: Names) => string[];
  theirs: (s: State, m: Move, names: Names) => string[];
  /** What a player says of their own move, to the person: whoever loses something is named. */
  bubble: (s: State, m: Move, names: Names) => string;
  /** The same move in three words and a drawing, beside whoever played it. */
  trace: (s: State, m: Move, names: Names) => Piece[];
  /** The order the moves were played in. */
  nth: (n: number) => string;
  /** Cards stolen, drawn just before these words. */
  stolenBy: (n: number, by: string) => [string, string];
  /**
   * On the board, what one person of your side lost, where it lay: two short lines, the first one in two parts. Two builds
   * in a round went to two different players: whoever took each has it written beside them.
   */
  taken: (l: readonly Loss[], by: string, mine: boolean) => [string, string, string];
  yourTurnShort: string;
  scores: string;
  /** What the move could take as well, or do first; empty when there is nothing to say. */
  also: (s: State, m: Move, bigger: Move, names: Names) => string;
  /** The card touched was already in the move: a yes, never a refusal. */
  yes: (s: State, m: Move, names: Names) => string[];
  /** The hint: what to play, why in four words, and the risk. */
  advice: (s: State, m: Move, names: Names, why: Why) => string[];
  refuse: (s: State, r: Refused, names: Names) => string[];
  /** The opponent's move stays said, in the past, until the person touches something. */
  /** What just happened, until your first touch. `idle`: every card can only be laid; `first`: the very first game still says what to do. */
  yourTurnAfter: (s: State, m: Move, names: Names, losses: readonly Loss[], how?: 'idle' | 'first') => string[];
  /** Several opponents: the round read aloud in one go. */
  round: (sentences: string[]) => string;
  sweep: (name: string | null, n: number) => string[];
  /** Who opens it; null is you. */
  secondDeal: (name: string | null) => string[];
  // end
  over: string;
  /** `first`: whoever has the most points, the person apart. */
  verdict: (r: Result, players: Players, first: string[]) => string;
  /** Three players: the place, with both scores in full: a gap alone reads like a score. */
  rank: (r: Result, first: string[]) => string;
  best: (sentence: string) => string;
  noBest: string;
  rows: { cards: string; spades: string; fiveSpades: string; mummy: string; spy: string; aces: string };
  again: (name: string) => string;
  against: (name: string) => string;
  againTable: string;
  changeTable: string;
  /** The same with one opponent. */
  changeOne: string;
  // sheets
  sound: string;
  pace: { title: string } & Record<Pace, string>;
  quit: string;
  quitNote: string;
  /** Before the person's first move there is nothing to come back to. */
  quitNothing: string;
  notKept: string;
  counter: string;
  /** On a small button. */
  counterShort: string;
  counterNote: string;
  /** Read aloud: no card of that value is left to see. */
  allSeen: string;
  won: string;
  /** The sheet of somebody at the table, and the one of a build. */
  card: {
    cards: (n: number) => string; spades: (n: number) => string; points: (n: number) => string;
    partner: string; opponent: string; scoring: string; none: string; last: string; latest: string; stolenSince: string;
    /** `name` null: yours. */
    build: (value: number, name: string | null, ours: boolean) => string;
    takes: (value: number, locked: boolean) => string;
  };
  say: string;
  quick: Record<Quick, string>;
  /** Four players: to the computer partner, aloud. */
  toPartner: (name: string) => string;
  allHear: string;
  order: Record<Order, string>;
  /** The order that holds, next to the partner. */
  ordered: Record<Order, string>;
  orderHint: Record<Order, string>;
  orderNotNow: Record<Order, string>;
  orderOff: string;
  orderHolds: (said: string) => string;
  understood: string;
  cries: { haibo: string; ebanah: string };
  announce: (v: number) => string;
  tabs: { title: string; take: string; none: string; dotted: string; inTurn: string };
  emptyJournal: string;
  lastOne: string;
  deal: (n: number) => string;
  /** One section per picture of Panneaux.tsx, for the rules in use. */
  rulesList: (rules: Facts, players: Players) => { title: string; text: string; lines?: string[] }[];
  presets: { title: string; name: Record<Preset, string>; intro: string; changes: (rules: Facts) => string[] };
  /** One letter each, on a computer. */
  keys: { confirm: string; hint: string; rules: string; menu: string };
  keyboard: { title: string; list: [keys: string[], what: string][] };
  suits: string[];
  ace: string;
}

/** For sentences that name nobody. */
const NOBODY: Names = { me: 0, of: () => '' };

export interface Names {
  /** The person's seat: that player is "you". */
  me: number;
  /** The name of whoever sits there. */
  of: (seat: number) => string;
}

export const QUICK = ['hello', 'wellPlayed', 'haibo', 'eish', 'hurry', 'ebanah'] as const;
export type Quick = (typeof QUICK)[number];

/** One thing taken: "takes their 10 with 10♦". Several: the card comes first, so that it is not lost at the end. */
const captured = (build: string[], groups: string[]) => build.length + groups.length === 1 && !/[+]/.test(groups[0] ?? '');
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** The Rules sheet opens on the game in progress: how the cards are dealt, and who plays with whom. */
const DEALS: Record<Lang, Record<Players, string>> = {
  fr: {
    2: 'À deux, vous recevez 10 cartes chacun, deux fois ; la table reste en place entre les deux donnes. Celui qui n’a pas commencé la première commence la deuxième, et on alterne aussi d’une partie à l’autre.',
    3: 'À trois, chacun pour soi : 13 cartes chacun, une carte sur la table, une seule donne. On tourne vers la droite.',
    4: 'À quatre, deux équipes : ton partenaire est en face, et vos prises s’additionnent. 10 cartes chacun, une seule donne. On tourne vers la droite. Avec sa valeur en main, tu peux grossir la construction de ton partenaire, ou la prendre pour vous deux. Jamais changer sa valeur.',
  },
  en: {
    2: 'With two players you each get 10 cards, twice; the table stays as it is between the two deals. Whoever did not start the first one starts the second, and you also take turns from one game to the next.',
    3: 'With three players, each alone: 13 cards each, one card on the table, one deal. Play goes to the right.',
    4: 'With four players, two teams: your partner sits across, and your captures add up. 10 cards each, one deal. Play goes to the right. Holding a card of its value, you can add to your partner’s build or take it for the team. You never change its value.',
  },
};
/** The rules of the South African table, that three short sentences tell; any other set is put together option by option. */
const plainSteals = (r: Facts) => !r.stealAlone && r.stealBase && r.stealNext && r.stealOn && r.stealGrow && !r.stealNew && !r.stealRaise && !r.stealHidden;
/** The last section: what changes at the other tables. */
const OTHERS: Record<Lang, Record<Players, (rules: Facts) => string>> = {
  fr: {
    2: () => 'À deux : 10 cartes chacun, deux donnes, commencées par l’un puis par l’autre. À la première, tu ne poses rien tant que tu as une construction.',
    3: (r) => `À trois, chacun pour soi : 13 cartes chacun, une seule donne. Ni le nombre de cartes ni celui des piques ne ${r.fiveSpades ? 'donne 2 points, mais 5 piques ou plus valent 1 point' : 'compte : il y a 7 points à prendre'}.`,
    4: () => 'À quatre, deux équipes : ton partenaire est en face, vos prises s’additionnent. 10 cartes chacun, une seule donne.',
  },
  en: {
    2: () => 'Two players: 10 cards each, two deals, each started by a different player. In the first one you lay nothing while you have a build.',
    3: (r) => `Three players, each alone: 13 cards each, one deal. Neither most cards nor most spades ${r.fiveSpades ? 'score 2 points, but 5 spades or more score 1' : 'score: there are 7 points to win'}.`,
    4: () => 'Four players, two teams: your partner sits across, and your captures add up. 10 cards each, one deal.',
  },
};

const fr: Texts = {
  lang: 'fr',
  subtitle: 'Casino sud-africain',
  goal: 'Prends des cartes avec les tiennes et marque le plus de points.',
  play: 'Jouer',
  resume: 'Reprendre',
  resumeOld: 'Reprendre au dernier coup enregistré',
  newGame: 'Nouvelle partie',
  replaces: 'Remplace la partie en cours',
  eraseIt: 'Effacer la partie en cours ?',
  eraseAgain: 'Touche encore pour confirmer.',
  newGameWith: (p, n) => (p === 2 ? `Nouvelle partie contre ${n[0]}` : p === 3 ? 'Nouvelle partie à trois' : 'Nouvelle partie en équipe'),
  facing: (p, n, x) => (p === 2 ? `Partie contre ${n[0]}` : p === 3 ? `Partie contre ${joinList(n, 'fr')}` : `Partie en équipe avec ${x}`),
  justDealt: 'Cartes distribuées, rien n’est encore joué.',
  resumeAt: (d, a, b) => `Donne ${d} sur 2. ${a > b ? `Tu mènes, ${a} cartes à ${b}.` : a < b ? `${b} cartes à ${a} contre toi.` : `Égalité, ${a} cartes partout.`}`,
  resumeThree: (x) => `Points : ${x.map(([n, p]) => `${n ?? 'toi'} ${p}`).join(', ')}.`,
  resumeFour: (a, b) => (a > b ? `Vous menez, ${a} cartes à ${b}.` : a < b ? `${b} cartes à ${a} contre vous.` : `Égalité, ${a} cartes partout.`),
  dealOf: (d) => `Donne ${d} sur 2`,
  lastMove: (x) => `Dernier coup : ${x}`,
  players: 'Joueurs',
  modes: { two: '2', three: '3', four: '4, en équipe', here: 'À deux ici' },
  pair: { won: ['Merci pour les points !', 'On remet ça quand tu veux.'], title: 'À deux sur ce téléphone', about: 'Vous vous le passez à chaque tour : personne ne voit la main de l’autre.', name: (n) => `Joueur ${n}`, newGame: 'Nouvelle partie à deux ici', head: (n, x) => `Changer la tête de ${n}${x ? `, ${x}` : ''}` },
  facingPair: (a, b) => `${a} contre ${b}`,
  resumePair: (d, a, x, b, y) => `Donne ${d} sur 2. ${a} : ${fr.cards(x)}. ${b} : ${fr.cards(y)}.`,
  passTo: (n) => `Passe le téléphone à ${n}`,
  passAfter: (n, k) => (k > 1 ? `${n} vient de jouer deux fois. Ses coups te seront montrés d’abord.` : `${n} vient de jouer. Son coup te sera montré d’abord.`),
  passAgain: 'C’est encore à toi : tu commences la deuxième donne.',
  passFirst: 'La partie commence par toi.',
  itsMe: 'C’est moi',
  verdictPair: (n, a, b) => (a === b ? `Égalité, ${a} partout` : `${n} gagne ${a} à ${b}`),
  tables: { title: 'Table', grenadine: 'Grenadine', vert: 'Tapis vert', ancienne: 'À l’ancienne' },
  styles: { title: 'Style', lampe: 'Sous la lampe', dimanche: 'Dimanche midi', papier: 'Théâtre de papier' },
  styleFailed: (n) => `« ${n} » n’est pas arrivé : la connexion a coupé.`,
  opponent: 'Adversaire',
  rules: 'Règles',
  help: 'Aide',
  helpDuring: 'Aide pendant la partie',
  language: 'Langue : français',
  otherLanguage: 'English',
  otherLanguageShort: 'EN',
  record: (w, p) => (w > 1 ? `${w} gagnées sur ${p}` : `${w} gagnée sur ${p}`),
  recordAgainst: (o, x, w, n) => `${x ? `Partenaire ${x}` : `Niveau${plural(o)} ${joinList(once(o), 'fr')}`} : ${fr.record(w, n)}`,
  newBest: (o, x, n) => `Nouveau record, ${x ? `partenaire ${x}` : `niveau${plural(o)} ${joinList(once(o), 'fr')}`} : ${fr.points(n)} !`,
  notCounted: (n) => `Un autre niveau a joué à la place ${de(n)} : partie non comptée.`,
  seats: { moi: 'Toi', droite: 'À ta droite', face: 'En face', gauche: 'À ta gauche' },
  partner: 'Ton partenaire',
  sameNames: 'Vous avez le même prénom : change une lettre à l’un des deux.',
  together: 'avec toi',
  us: 'Nous',
  them: 'Eux',
  ofSeven: 'sur 7',
  outOf: 'Points sur 7',
  threeTip: (p) => (p === 'pagat' ? 'À trois, seuls 10♦, 2♠, les as et 5 piques comptent.' : 'À trois, seuls 10♦, 2♠ et les as comptent.'),
  tabTip: 'Languette jaune : cette carte peut prendre.',
  starts: (n) => (n ? `${n} commence.` : 'Tu commences.'),
  teamTip: (v, n) => `Le ${v} ${de(n)} est à votre équipe.`,
  never: 'jamais joué',
  back: 'Accueil',
  menu: 'Menu',
  journal: 'Journal',
  hint: 'Indice',
  table: 'Table',
  yourHand: (n) => `Ta main : ${fr.cards(n)}${n > 1 ? ', flèches pour les autres' : ''}`,
  cardOf: (i, n) => `carte ${i} sur ${n}`,
  says: (a, b) => `${a} : ${b}`,
  yourPile: 'Ton tas',
  theirPile: (n) => `Tas ${de(n)}`,
  emptyPile: 'vide',
  inHand: (n) => `${n} en main`,
  cards: (n) => (n > 1 ? `${n} cartes` : `${n} carte`),
  spades: (n) => (n > 1 ? `${n} piques` : `${n} pique`),
  points: (n) => (n > 1 ? `${n} points` : `${n} point`),
  pointsShort: (n) => (n > 1 ? `${n} pts` : `${n} pt`),
  lastTaker: 'Dernière prise',
  lastTakerShort: 'dernière',
  locked: 'bloquée',
  lockedWhy: 'Bloquée : on peut la prendre, plus changer sa valeur.',
  you: 'toi',
  seeCards: (n) => `Voir les ${n} cartes`,
  about: (n) => (n ? `Fiche ${de(n)}` : 'Voir ta fiche'),
  buildName: (b, o, ours) => `Construction de ${b.value}, ${o ? `à ${o}${ours === undefined ? '' : ours ? ', de ton équipe' : ', adversaire'}` : 'à toi'}${b.sets > 1 ? ', bloquée' : ''}, ${b.cards.length} ${b.cards.length > 1 ? 'cartes' : 'carte'}`,
  tableRound: 'Table, on joue vers la droite',
  close: 'Fermer',
  confirm: 'Valider',
  confirmDo: (x) => `Valider : ${x}`,
  ask: (x) => `${cap(x)}…`,
  turnPhone: 'Tourne ton téléphone : la partie se joue debout.',
  state: { inTurn: 'dans ton coup', possible: 'possible', canTake: 'peut prendre', canBuild: 'peut construire', onlyLay: 'à poser', chosen: 'choisie' },
  yourTurn: ['À toi. Touche une carte.'],
  nothingToTake: ['Rien à prendre ni à construire. Pose une carte.'],
  buildNote: (s, m, safe) => {
    // Three and four players: half the width.
    const small = s.hands.length > 2;
    if (!m.take.length && !m.steals.length) return `Mets-le de côté : ton autre ${m.value} le prend au prochain tour.${safe ? '' : ` Risque : un autre ${m.value}.`}`;
    const kept = s.hands[s.toMove].find((c) => c !== m.card && RANK[c] === m.value);
    const cards = small ? 'Mets-les' : `Mets ${joinList(parts(s, m, 'fr', 'cards').groups, 'fr')}`;
    return `${cards} de côté : ton ${kept === undefined ? m.value : cardName(kept)} les prend ensuite.${safe ? '' : ` Risque : un autre ${m.value}.`}`;
  },
  thinking: (n) => [`${n} réfléchit.`],
  arriving: (n, p) => (p === null ? `${n} arrive…` : `${n} arrive : ${p} %`),
  notArrived: (n) => `${n} n’a pas pu venir : Redoutable jouera.`,
  screensComing: 'La table arrive…',
  screensFailed: 'La table n’est pas arrivée : la connexion a coupé.',
  tryAgain: 'Réessayer',
  standIn: (n) => [`Ce niveau n’a pas pu se charger. ${n} joue ici au niveau Redoutable.`, 'Niveau non chargé : Redoutable joue à la place.'],
  whichCard: (x) => [`${joinList(x, 'fr')} : avec quelle carte de ta main ?`, 'Avec quelle carte de ta main ?'],
  touchNext: (c, can, near) => {
    const lay = can.lay ? 'pose, ou ' : '';
    // Two things at most: the sentence is read at a glance. Then one, the first: it is always something to touch.
    const ways = [near.take && [near.take, 'prendre'], near.build && [near.build.on, `construire ${near.build.value}`], near.raise && [near.raise.on, `en faire ${near.raise.value}`]].filter(Boolean) as string[][];
    if (ways.length) return [...[ways.slice(0, 2), ways.slice(0, 1)].map((x) => `${c} : ${lay}touche ${x.map(([on, what]) => `${on} pour ${what}`).join(', ou ')}.`), `${c} : ${lay}touche ${ways[0][0]}.`];
    const verbs = [can.take && 'prendre', can.build && 'construire', can.raise && 'reprendre'].filter(Boolean) as string[];
    return [...(verbs.length ? [`${c} : ${lay}touche ce qui va avec, pour ${joinOr(verbs, 'fr')}.`] : []), `${c} : ${lay}touche ce qui va avec.`];
  },
  goOn: (c, x) => [`${c} avec ${joinList(x, 'fr')} : touche encore une carte.`, 'Touche encore une carte.'],
  question: (c, x, v) => {
    const who = x.length ? `${c} avec ${joinList(x, 'fr')}` : c;
    return [...(v.length > 1 ? [`${who} : ${v.slice(0, -1).join(', ')} ou ${v[v.length - 1]} ?`] : []), `${who} : que faire ?`];
  },
  itsBuild: (v, mine) => `${mine ? 'ton' : 'le'} ${v}`,
  verb: (s, m) => {
    const p = parts(s, m, 'fr', 'ranks');
    const pre = m.preValue ? (p.preOwn ? 'ajouter, puis ' : `construire ${m.preValue}, puis `) : '';
    if (m.type === 'discard') return `${pre}poser`;
    if (m.type === 'capture') return `${pre}prendre`;
    if (m.type === 'takeover') return `${pre}${m.preValue === m.value ? 'reprendre' : `monter à ${m.value}`}`;
    return p.joined ? `ajouter au ${m.value}` : `construire ${m.value}`;
  },
  verbOf: (k) => ({ capture: 'prendre', build: 'construire', takeover: 'reprendre', discard: 'poser', rest: 'autres coups' })[k] ?? k,
  button: (s, m) => fr.verb(s, m, NOBODY) + (m.type === 'discard' ? ` ${cardName(m.card)}` : ''),
  mine: (s, m, names) => {
    const say = (how: Naming): string => {
      const p = parts(s, m, 'fr', how, names);
      const c = nameOf(m.card, how);
      const build = p.captured ? [whoseFr(s, p.captured, names)] : [];
      const pre = m.preValue ? (p.preOwn ? (m.preSteals.length ? `Tu agrandis ton ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis ` : `Tu ajoutes ${joinList(p.pre, 'fr')} à ton ${m.preValue}, puis `) : `Tu construis ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis `) : '';
      switch (m.type) {
        case 'discard':
          return `${pre}tu poses ${cardName(m.card)}.`;
        case 'capture':
          return `${pre}${c} prend ${joinList([...build, ...p.groups], 'fr')}.`;
        case 'build':
          if (p.joined) return m.steals.length ? `Tu agrandis ${whoseFr(s, p.joined, names)} avec ${joinList(p.groups, 'fr')}.` : `Tu ajoutes ${joinList(p.groups, 'fr')} ${toWhoseFr(s, p.joined, names)}.`;
          if (!m.take.length && !m.steals.length) return `${c} seul : tu construis ${m.value}.`;
          return `Tu construis ${m.value} : ${joinList(p.groups, 'fr')}.`;
        case 'takeover':
          // Cards that make the new value join it: the sum first, so that their part is clear.
          if (p.groups.length && !p.joined) return `${pre}${p.sum} : tu reprends ${whoseFr(s, p.raised!, names)} avec ${p.raise}, et ${joinList(p.groups, 'fr')} ${p.groups.length > 1 ? 's’y ajoutent' : 's’y ajoute'}.`;
          return `${pre}tu reprends ${whoseFr(s, p.raised!, names)} avec ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'fr')}` : ''}. ${p.joined ? `Il rejoint ${whoseFr(s, p.joined, names)}` : `C’est ton ${m.value}`}.`;
      }
    };
    const n = m.take.length + m.steals.length + m.pre.length + m.preSteals.length;
    const joined = m.type === 'build' || m.type === 'takeover' ? s.builds.find((b) => b.value === m.value) : undefined;
    const theft = theftsFr(s, m, names, false);
    const stolen = !theft.length ? '' : ` Tu voles ${joinList(s.hands.length === 2 ? [m.preSteals.length + m.steals.length > 2 ? `${m.preSteals.length + m.steals.length} cartes` : joinList([...m.preSteals, ...m.steals].map(cardName), 'fr')] : theft.map((x) => x.replace(/^vole /, '')), 'fr')}.`;
    const short =
      (m.type === 'capture'
        ? `${nameOf(m.card, 'ranks')} prend ${fr.cards(cardsOf(s, m).length - 1)}.`
        : m.type === 'build'
          ? `${joined ? `Tu agrandis ${whoseFr(s, joined, names)}` : `Tu construis ${m.value}`}${n ? ` avec ${n + 1} cartes` : ''}.`
          : m.type === 'takeover'
            ? `Tu reprends le ${takeoverFrom(m)} : ${joined ? `il rejoint ${whoseFr(s, joined, names)}` : `c’est ton ${m.value}`}.`
            : m.preValue
              ? `${s.builds.some((b) => b.owner === s.toMove) ? 'Tu complètes ton' : 'Tu construis'} ${m.preValue}, puis tu poses ${cardName(m.card)}.`
              : say('ranks')) + stolen;
    return [cap(say('cards')), cap(say('ranks')), short];
  },
  theirs: (s, m, names) => toldFr(s, m, names, false),
  did: (s, m, names) => {
    const said = bare(toldFr(s, m, names, true, true), names.of(s.toMove));
    return [...said.slice(0, 2), ...crowdFr(s, m, names), said[2], ...tightFr(s, m, names)];
  },
  yourMove: 'À toi : touche une carte',
  yourLay: 'À toi : pose une carte',
  bubble: (s, m, names) => {
    const p = parts(s, m, 'fr', 'cards', names);
    const stolen = [...m.preSteals, ...m.steals];
    const foe = (b: Build | undefined): b is Build => !!b && !together(s, b.owner, p.me);
    if (m.type === 'capture' && p.captured && p.captured.owner !== p.me) return foe(p.captured) ? `Je prends ${whoseFr(s, p.captured, names)} !` : `Je prends notre ${m.value}.`;
    if (m.type === 'takeover') return `${cap(whoseFr(s, p.raised!, names))} devient ${p.joined && p.joined.owner !== p.me ? 'notre' : 'mon'} ${m.value}.`;
    if (stolen.length) {
      const owner = s.piles.findIndex((x) => x.includes(stolen[0]));
      return owner === names.me ? `Merci pour ton ${cardName(stolen[0])}.` : `Merci pour ton ${cardName(stolen[0])}, ${names.of(owner)}.`;
    }
    if (m.type === 'discard') return `Je pose ${cardName(m.card)}.`;
    if (m.type === 'build') return !p.joined ? `Je construis ${m.value}.` : p.joined.owner === p.me ? `Mon ${m.value} grossit.` : `J’ajoute à notre ${m.value}.`;
    if (p.captured) return `Mon ${m.value} est à l’abri.`;
    return `Mon ${cardName(m.card)} prend ${m.take.length === 1 ? cardName(m.take[0]) : `${m.take.length} cartes`}.`;
  },
  trace: (s, m, names) => piecesOf(s, m, names, TOLD.fr),
  nth: (n) => ['1er', '2e', '3e'][n - 1] ?? `${n}e`,
  stolenBy: (n, by) => (n > 1 ? ['', `volés par ${by}`] : ['volé', `par ${by}`]),
  taken: ([l, ...more], by, mine) =>
    more.length
      ? [`${mine ? 'Tes' : 'Ses'} ${both(l, more[0], 'fr')}`, '', 'perdus']
      : [`${mine ? 'Ton' : 'Son'} ${l.build}`, `, ${l.raised ? 'repris' : 'pris'}${l.ours ? ` par ${by}` : ''}`, l.ours ? 'pour vous deux' : `par ${by}`],
  yourTurnShort: 'À toi',
  scores: 'Les points',
  also: (s, m, bigger, names) => {
    const extra = [...bigger.take, ...bigger.steals].filter((c) => !m.take.includes(c) && !m.steals.includes(c));
    const before = [...bigger.pre, ...bigger.preSteals].filter((c) => !m.pre.includes(c) && !m.preSteals.includes(c));
    if (before.length) {
      const sets = setsText(setsOf(before, bigger.preValue, [], bigger.preSteals), bigger.preSteals, plainly(s, bigger.preSteals, names, 'fr'));
      return s.builds.some((b) => b.owner === s.toMove) || m.preValue ? `Possible avant : ajouter ${joinList(sets, 'fr')} à ton ${bigger.preValue}.` : `Possible avant : construire ${bigger.preValue} avec ${joinList(sets, 'fr')}.`;
    }
    if (!extra.length) return '';
    const sets = setsText(setsOf(extra, m.value, [], bigger.steals), bigger.steals, plainly(s, bigger.steals, names, 'fr'));
    return `Possible aussi : ${joinList(sets, 'fr')}.`;
  },
  advice: (s, m, names, { reason: r, risk }) => {
    const said = fr.mine(s, m, names).map((x) => `Indice : ${x.replace(/^Tu /, 'tu ')}`);
    const why = !r ? '' : r.kind === 'points' ? `${fr.points(r.n)} pour toi.` : r.kind === 'cards' ? `${fr.cards(r.n)} ${r.n > 2 ? 'd’un coup' : 'de plus'}.` : r.kind === 'keeps' ? `Ton ${cardName(r.card)} le prendra.` : r.kind === 'nothing' ? 'Rien à prendre ici.' : 'Elle ne vaut aucun point.';
    const but = !risk ? '' : risk.kind === 'card' ? `Risque : un autre ${risk.value}.` : risk.kind === 'raise' ? 'Risque : une reprise.' : 'Sans risque.';
    const more = [why, but].filter(Boolean).join(' ');
    // What takes the build later is never left out: without it the hint only says to give a card away.
    if (r?.kind === 'keeps') return [...said.map((x) => `${x} ${more}`), ...said.map((x) => `${x} ${why}`)];
    return more ? [...said.map((x) => `${x} ${more}`), ...said.map((x) => `${x} ${but || why}`), ...said] : said;
  },
  yes: (s, m, names) => fr.mine(s, m, names).map((x) => `Oui : ${x.replace(/^Tu /, 'tu ')}`),
  refuse: (s, r, names) => {
    if (r.why === 'partnerPile') return ['On ne vole pas son partenaire.'];
    if (r.why === 'noHand') return [r.count > 1 ? 'Aucune carte de ta main ne va avec tout ça.' : 'Aucune carte de ta main ne va avec celle-là.'];
    const c = wordName(r.card, 'fr');
    const cause = ((): string => {
      switch (r.why) {
        case 'keep':
          return `Garde ton ${c} : il doit prendre ta construction.`;
        case 'noLay':
          return `À la première donne, pas de pose avec un ${r.value} construit : prends, ou agrandis-le.`;
        case 'tooHigh':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, trop haut.`;
        case 'needCard':
          return `Pour construire ${r.value}, garde un ${r.value} en main.`;
        case 'haveBuild':
          return r.idle ? `Une seule construction à la fois : prends d’abord ton ${r.value}.` : 'Une construction à la fois.';
        case 'valueTaken':
          return `Il y a déjà un ${r.value} construit.`;
        case 'ownBuild':
          return `Ta construction reste à ${r.value}.`;
        case 'partnerNeeds':
          return r.sum ? `Il te faut un ${r.value} en main.` : `Il te faut un ${r.value} en main pour y ajouter des cartes.`;
        case 'partnerBuild':
          return `Le ${r.value} ${de(names.of(r.owner))} est à votre équipe : il reste à ${r.value}.`;
        case 'locked':
          return `Bloqué : seul un ${r.value} prend ce ${r.value}.`;
        case 'steal':
          return `${cardName(r.top)} seul ne fait pas ${r.value}.`;
        case 'stealHidden':
          return `${cardName(r.top)} était caché : il va seul ou avec la table.`;
        case 'stealValue':
          return `Ton ${c} ne prend pas ${cardName(r.top)}.`;
        case 'stealOnce':
          return 'Une seule carte volée par tas et par tour.';
        case 'stealRaise':
          return 'Pas de carte volée dans une reprise.';
        case 'stealBase':
          return `Pour voler avec ton ${c}, il faut déjà un ${c} sur la table.`;
        case 'stealNew':
          return 'Une carte volée ne commence pas une construction.';
        case 'stealSum':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, pas ${r.value}.`;
        case 'together':
          return 'Ces cartes ne vont pas ensemble.';
      }
    })();
    const ways = r.way && r.way.preValue === 0 ? wayFr(s, r.way, names) : [];
    // Cards still ticked: all of them are named, or none.
    if (r.held) ways.length = Math.min(ways.length, 1);
    return [...ways.map((w) => `${cause} ${w}`).filter((x) => wordCount(x) <= REFUSAL_WORDS), cause];
  },
  yourTurnAfter: (s, m, names, losses, how) => {
    const past = toldFr(s, m, names, true);
    // With somebody else to rob, a card stolen from you says so: beside one of your partner's, it would read as theirs.
    const others = s.hands.length > 2;
    const what = losses.flatMap((l) => {
      const theirs = l.from === names.me ? '' : names.of(l.from);
      return [l.build !== undefined && `${l.raised ? 'repris' : 'pris'} ${theirs ? `le ${l.build} ${de(theirs)}` : `ton ${l.build}`}`, l.cards.length > 0 && `${theirs || !others ? 'volé' : 't’a volé'} ${l.cards.length > 2 ? `${l.cards.length} cartes` : joinList(l.cards.map(cardName), 'fr')}${theirs ? ` à ${theirs}` : ''}`];
    });
    // The card played goes with the build it took; what was stolen comes after.
    const hit = what.filter((x, i) => x && i % 2 === 0) as string[];
    const stolen = what.filter((x, i) => x && i % 2 === 1) as string[];
    const all = hit.length ? [`${joinList(hit, 'fr')} avec ${cardName(m.card)}`, ...stolen] : stolen.length ? [`${joinList(stolen, 'fr')} avec ${cardName(m.card)}`] : [];
    const said = [past[0], past[1], ...(all.length && !others ? [] : [past[2]]), ...(all.length ? [`${names.of(s.toMove)} ${all[0].startsWith('t’a') ? '' : 'a '}${joinList(all, 'fr')}.`] : [])];
    return how === 'first' ? endings(said, [fr.yourTurn[0], 'Touche une carte.', 'À toi.']) : endings(said, how ? ['Rien à prendre : pose une carte.', 'Pose une carte.', 'À toi.'] : ['À toi.']);
  },
  round: (x) => ['À toi.', ...x].join(' '),
  sweep: (n, k) => [n ? `${n} a pris en dernier et ramasse ${k > 1 ? `les ${k} cartes` : 'la carte'} de la table.` : `Tu as pris en dernier : ${k > 1 ? `les ${k} cartes` : 'la carte'} de la table ${k > 1 ? 'sont' : 'est'} à toi.`],
  secondDeal: (n) => (n ? [`Deuxième donne : dix nouvelles cartes chacun. ${n} commence.`, `Deuxième donne. ${n} commence.`] : ['Deuxième donne : dix nouvelles cartes chacun. Tu commences.', 'Deuxième donne. Tu commences.']),
  over: 'Partie terminée',
  verdict: ({ mine: a, theirs: b, won, rank }, players, first) =>
    players === 3
      ? won ? `Tu gagnes avec ${fr.points(a)}` : rank === 1 ? `Égalité en tête, ${fr.points(a)}` : first.length > 1 ? `Égalité en tête : ${joinList(first, 'fr')}, ${fr.points(b)}` : `${first[0]} gagne avec ${fr.points(b)}`
      : players === 4
        ? a > b ? `Vous gagnez ${a} à ${b}` : a < b ? `Vous perdez ${a} à ${b}` : `Égalité, ${a} partout`
        : a > b ? `Tu gagnes ${a} à ${b}` : a < b ? `Tu perds ${a} à ${b}` : `Égalité, ${a} partout`,
  rank: ({ mine, theirs, rank, tied }, first) => {
    if (rank === 1) return tied ? `Tu es à égalité avec ${joinList(first, 'fr')}.` : `Le deuxième en a ${theirs}.`;
    return `${rank === 2 ? `Deuxième${tied ? ' à égalité' : ''}` : 'Troisième'} : tu as ${fr.points(mine)}, ${first.length > 1 ? 'les premiers en ont' : 'le premier en a'} ${theirs}.`;
  },
  best: (x) => `Ta plus belle prise : ${x.replace(/^Tu /, 'tu ')}`,
  noBest: 'Aucune prise cette fois.',
  rows: { cards: 'Plus de cartes', spades: 'Plus de piques', fiveSpades: '5 piques ou plus', mummy: '10♦ « Mummy »', spy: '2♠ « Spy two »', aces: 'As' },
  again: (n) => `Rejouer contre ${n}`,
  against: (n) => `Jouer contre ${n}`,
  againTable: 'Rejouer à la même table',
  changeTable: 'Changer de joueurs',
  changeOne: 'Changer de joueur',
  sound: 'Son',
  pace: { title: 'Vitesse', slow: 'Lente', normal: 'Normale', fast: 'Rapide' },
  quit: 'Quitter la partie',
  quitNote: 'Elle t’attend sur l’accueil.',
  quitNothing: 'Rien à garder pour l’instant.',
  notKept: 'Impossible d’enregistrer ici : quitter arrête la partie.',
  counter: 'Compteur de cartes',
  counterShort: 'Compteur',
  counterNote: 'En couleur, celles que tu n’as pas encore vues.',
  allSeen: 'toutes vues',
  won: 'Cartes à points déjà prises',
  card: {
    cards: (n) => (n > 1 ? 'cartes' : 'carte'), spades: (n) => (n > 1 ? 'piques' : 'pique'), points: (n) => (n > 1 ? 'points' : 'point'),
    partner: 'ton partenaire', opponent: 'adversaire', scoring: 'Cartes à points', none: 'aucune', last: 'Dernière prise', latest: 'La plus récente de la table', stolenSince: 'volée depuis',
    build: (v, n, ours) => (n === null ? `${v}, à toi` : ours ? `${v}, à ${n}, pour vous deux` : `${v}, à ${n}`),
    takes: (v, locked) => `Un ${v} la prend. ${locked ? 'Sa valeur ne change plus.' : 'Sa valeur peut encore monter.'}`,
  },
  say: 'Dire quelque chose',
  quick: { hello: 'Salut !', wellPlayed: 'Bien joué !', haibo: 'Haïbo !', eish: 'Eish…', hurry: 'Allez, on joue !', ebanah: 'Ebanaaah !' },
  cries: { haibo: 'Haïbo !', ebanah: 'Ebanaaah !' },
  toPartner: (n) => `À ${n}, ton partenaire`,
  allHear: 'Tout le monde entend.',
  order: { leave: 'Laisse-moi celle-là !', take: 'Prends-la !', protect: 'Protège les points !' },
  ordered: { leave: '« Laisse-la »', take: '« Prends-la »', protect: '« Protège »' },
  orderHint: { leave: 'Il ne la prend pas, mais peut y ajouter.', take: 'À son tour, il la prend s’il peut.', protect: 'Entre deux bons coups, le plus sûr.' },
  orderNotNow: { leave: 'Il te faut une construction.', take: 'Aucune construction à prendre.', protect: '' },
  orderOff: 'Joue comme tu veux.',
  orderHolds: (x) => `Annule « ${x} »`,
  understood: 'Compris.',
  announce: (v) => `Je construis ${v}.`,
  tabs: { title: 'Les signes', take: 'Languette jaune : la carte peut prendre.', none: 'Sans languette : elle ne prend rien pour l’instant.', dotted: 'Pointillé jaune : tu peux l’ajouter.', inTurn: 'Coche : c’est dans ton coup.' },
  emptyJournal: 'Aucun coup pour l’instant.',
  lastOne: 'Dernier coup',
  deal: (n) => (n === 1 ? 'Première donne' : 'Deuxième donne'),
  rulesList: (rules, players) => [
    { title: 'Le but', text: `Prends des cartes avec les tiennes et marque le plus de points. 40 cartes, de l’as (1) au 10. À ton tour, tu joues une seule carte. ${DEALS.fr[players]}` },
    { title: 'Prendre', text: 'Ta carte prend les cartes de même valeur, les groupes qui font sa somme et la construction de sa valeur. Elle prend tout ce qu’elle peut. ' + (rules.cardOnTop ? 'Elle finit sur ton tas, dessus : c’est elle qu’on pourra te voler.' : 'La plus petite carte prise finit sur le dessus de ton tas : c’est elle qu’on pourra te voler.') },
    { title: 'Poser', text: 'Une carte qui ne peut rien prendre peut être posée sur la table. ' + (players === 2 ? 'À la première donne, tu ne poses rien tant que tu as une construction.' : 'Tu peux poser même si tu as une construction.') },
    { title: 'Construire', text: `Pose une carte sur d’autres pour réserver une somme, 10 au plus. Garde en main la carte qui la prendra. Une seule construction à la fois, et un adversaire peut la prendre avant toi.${rules.announce ? ' Tu peux aussi annoncer une carte seule : pose un 9 et construis 9, si tu gardes un autre 9.' : ''}` },
    { title: 'Bloquer', text: 'Avec deux groupes de même valeur, la construction est bloquée : sa valeur ne change plus.' },
    { title: 'Reprendre', text: 'Monte la construction non bloquée d’un adversaire avec ta carte : elle devient la tienne, si tu as la nouvelle valeur en main. ' + (rules.raiseMore ? 'Les cartes de la table qui font la nouvelle valeur peuvent s’y joindre. ' : 'Rien d’autre ne s’y joint. ') + 'La tienne, tu ne changes jamais sa valeur.' },
    {
      title: 'Voler',
      text: plainSteals(rules) ? `Joue un coup permis avec ce que tu vois : prends une construction ou une carte de ta valeur, ou grossis ta construction. Le dessus d’un tas adverse s’y ajoute s’il fait la valeur, seul, avec la table${players > 2 && rules.stealPair ? ', avec le dessus d’un autre tas adverse' : ''} ou avec la carte que tu ajoutes à ta construction. Celui du dessous aussi, sans limite, seul ou avec la table. Une carte volée ne commence pas une construction et ne change pas la valeur de celle d’un adversaire.${players === 4 ? ' On ne vole jamais son partenaire.' : ''}` :
        (rules.stealAlone
          ? 'Ta carte peut prendre directement le dessus du tas adverse, seul ou dans un groupe. Il peut aussi grossir ta construction'
          : `Tu voles le dessus d’un tas adverse quand la carte que tu joues ${rules.stealBase ? 'prend une construction, prend une carte de sa valeur sur la table' : 'prend des cartes de la table'} ou grossit ta construction. Ce coup doit marcher avec ce que tu voyais au début du tour. Une carte volée peut grossir ta construction`) +
        (rules.stealNew ? ', en commencer une' : '') +
        (rules.stealRaise ? ' et aider à reprendre celle d’un adversaire.' : rules.stealNew ? ', mais pas aider à reprendre celle d’un adversaire.' : ', mais ni en commencer une, ni changer la valeur de celle d’un adversaire.') +
        (rules.stealNext
          ? ` Ensuite, vole autant que tu veux : chaque carte volée doit faire la valeur, seule ou avec la table${players > 2 && rules.stealPair ? ', ou avec le dessus du tas d’un autre adversaire' : ''}. ${rules.stealOn ? 'Chaque vol' : 'Un vol combiné avec une autre carte'} découvre la carte du dessous : elle se vole aussi${rules.stealHidden ? '' : ', seule ou avec la table'}.`
          : ' Une seule carte volée par tas et par tour.') +
        (players === 4 ? ' On ne vole jamais son partenaire.' : ''),
    },
    {
      title: 'Compter',
      lines: [...(players === 3 ? [] : ['Plus de cartes : 2 points.']), ...(rules.fiveSpades ? ['5 piques ou plus : 1 point.'] : players === 3 ? [] : ['Plus de piques : 2 points.']), '10♦ « Mummy » : 2 points.', '2♠ « Spy two » : 1 point.', 'Chaque as : 1 point.'],
      text: `${players === 3 ? `Ni le nombre de cartes ni celui des piques ne ${rules.fiveSpades ? 'donne 2 points à trois' : 'compte à trois : il y a 7 points à prendre'}.` : `${rules.fiveSpades ? 'Égalité de cartes' : 'Égalité de cartes ou de piques'} : 1 point ${players === 4 ? 'par équipe' : 'chacun'}.`} À la fin, le dernier à prendre ramasse la table. Le plus haut score gagne ; à égalité, personne.`,
    },
    {
      title: 'Avec d’autres joueurs',
      lines: ([2, 3, 4] as const).filter((n) => n !== players).map((n) => OTHERS.fr[n](rules)),
      text: 'Le reste ne change pas.',
    },
  ],
  presets: {
    title: 'Réglage des règles',
    name: { khasino: 'Sud-africaines', pagat: 'Pagat' },
    intro: 'Avec Pagat, l’essentiel change :',
    changes: (rules) =>
      [
        rules.stealAlone && 'Le dessus du tas adverse se prend directement, même sans carte de ta valeur sur la table.',
        !rules.stealNext && 'Une seule carte volée par tas et par tour.',
        !rules.raiseMore && 'Une reprise se fait avec ta carte seule : aucune carte de la table ne s’y joint.',
        !rules.announce && 'Pas de carte seule annoncée en construction.',
        !rules.cardOnTop && 'La plus petite carte prise finit sur le tas, pas celle qui a pris.',
        rules.fiveSpades && '5 piques ou plus valent 1 point, au lieu de 2 pour le plus de piques.',
      ].filter((x) => x !== false),
  },
  keys: { confirm: 'V', hint: 'I', rules: 'R', menu: 'M' },
  keyboard: {
    title: 'Au clavier',
    list: [
      [['1', '9'], 'Choisir la carte de cette valeur. Encore : la suivante.'],
      [['0'], 'Choisir un 10.'],
      [['Tab'], 'Passer de la table à la main, puis à Valider.'],
      [['←', '→'], 'Aller d’une carte à l’autre.'],
      [['Entrée'], 'Toucher la carte ou le bouton.'],
      [['V'], 'Valider.'],
      [['Échap'], 'Annuler le coup préparé.'],
      [['I'], 'Demander un indice.'],
      [['R'], 'Ouvrir les règles.'],
      [['M'], 'Ouvrir le menu.'],
    ],
  },
  suits: ['pique', 'cœur', 'carreau', 'trèfle'],
  ace: 'as',
};

/** A build, seen by the person who reads: "ton 7", "son 7" when the mover owns it, "le 7 de Virgule". */
const whoseFr = (s: State, b: Pick<Build, 'owner' | 'value'>, names: Names) => (b.owner === names.me ? `ton ${b.value}` : b.owner === s.toMove ? `son ${b.value}` : `le ${b.value} ${de(names.of(b.owner))}`);
const toWhoseFr = (s: State, b: Build, names: Names) => (b.owner === names.me ? `à ton ${b.value}` : b.owner === s.toMove ? `à son ${b.value}` : `au ${b.value} ${de(names.of(b.owner))}`);

/** Each sentence with the longest ending, then the last one with shorter ones, then that sentence alone: what happened is the last thing to go. */
function endings(said: string[], ends: string[]): string[] {
  const last = said[said.length - 1];
  return [...said.map((x) => `${x} ${ends[0]}`), ...ends.slice(1).map((x) => `${last} ${x}`), last];
}

/** More than four cards, all told by the same words: four of them, those that score first, and how many more. Not with a step before, nor when some are stolen: a list would hide it. */
function crowd(m: Move): string | null {
  if (m.preValue || m.steals.length) return null;
  // A build keeps the card played; a capture names it apart.
  const all = m.type === 'build' ? [m.card, ...m.take] : m.type === 'capture' ? m.take : [];
  return all.length > 4 ? `${pointsFirst(all).slice(0, 4).map(cardName).join(', ')} +${all.length - 4}` : null;
}
function crowdFr(s: State, m: Move, names: Names): string[] {
  const more = crowd(m);
  if (!more) return [];
  const { captured: hit, joined } = parts(s, m, 'fr', 'ranks', names);
  return [m.type === 'capture' ? `a pris ${hit ? `${whoseFr(s, hit, names)}, ` : ''}${more} avec ${cardName(m.card)}.` : `${joined ? `a agrandi ${whoseFr(s, joined, names)}` : `a construit ${m.value}`} : ${more}.`];
}
function crowdEn(s: State, m: Move, names: Names): string[] {
  const more = crowd(m);
  if (!more) return [];
  const { captured: hit, joined } = parts(s, m, 'en', 'ranks', names);
  return [m.type === 'capture' ? `took ${hit ? `${whoseEn(s, hit, names)}, ` : ''}${more} with ${cardName(m.card)}.` : `${joined ? `grew ${whoseEn(s, joined, names)}` : `built ${m.value}`}: ${more}.`];
}
/** How many cards the capture won, the played one, the stolen ones and an earlier step apart. */
const plainTaken = (s: State, m: Move) => cardsOf(s, m).length - 1 - m.steals.length - (m.preValue === m.value ? m.pre.length + m.preSteals.length : 0);
/** The last resort on a narrow line, when cards were stolen: how many, and how many of them were the person's. */
function tightFr(s: State, m: Move, names: Names): string[] {
  const from = thefts(s, m, names);
  if (!from.length) return [];
  const k = from.reduce((n, x) => n + x.cards.length, 0);
  const mine = from[0].from === names.me ? from[0].cards.length : 0;
  const whom = ` ${joinList(from.map((x) => `à ${x.from === names.me ? 'toi' : names.of(x.from)}`), 'fr')}`;
  const { captured: hit, joined, raised, preOwn } = parts(s, m, 'fr', 'ranks', names);
  const foe = hit && hit.owner !== s.toMove;
  if (m.type === 'capture' && !m.preValue && !foe) return [`a gagné ${fr.cards(cardsOf(s, m).length)} avec ${cardName(m.card)}, dont ${k} ${k > 1 ? 'volées' : 'volée'}${whom}.`];
  const n = plainTaken(s, m);
  const steps = [
    m.preValue && (preOwn ? `agrandi son ${m.preValue}` : `construit ${m.preValue}`),
    m.type === 'capture' ? (foe ? `pris ${whoseFr(s, hit, names)}` : n > 0 && `pris ${fr.cards(n)}`)
      : m.type === 'build' ? (joined ? `agrandi ${whoseFr(s, joined, names)}` : `construit ${m.value}`)
      : m.type === 'takeover' ? `repris ${whoseFr(s, raised!, names)}`
      : `posé ${cardName(m.card)}`,
    from.length === 1 && mine ? `t’a volé ${fr.cards(k)}` : `volé ${fr.cards(k)}${whom}`,
  ].filter((x) => x !== false && x !== 0) as string[];
  return [`a ${joinList(steps, 'fr')}.`];
}
function tightEn(s: State, m: Move, names: Names): string[] {
  const from = thefts(s, m, names);
  if (!from.length) return [];
  const k = from.reduce((n, x) => n + x.cards.length, 0);
  const mine = from[0].from === names.me ? from[0].cards.length : 0;
  const whom = ` from ${joinList(from.map((x) => (x.from === names.me ? 'you' : names.of(x.from))), 'en')}`;
  const { captured: hit, joined, raised, preOwn } = parts(s, m, 'en', 'ranks', names);
  const foe = hit && hit.owner !== s.toMove;
  if (m.type === 'capture' && !m.preValue && !foe) return [`won ${en.cards(cardsOf(s, m).length)} with ${cardName(m.card)}, ${k} stolen${whom}.`];
  const n = plainTaken(s, m);
  const steps = [
    m.preValue && (preOwn ? `grew their own ${m.preValue}` : `built ${m.preValue}`),
    m.type === 'capture' ? (foe ? `took ${whoseEn(s, hit, names)}` : n > 0 && `took ${en.cards(n)}`)
      : m.type === 'build' ? (joined ? `grew ${whoseEn(s, joined, names)}` : `built ${m.value}`)
      : m.type === 'takeover' ? `took over ${whoseEn(s, raised!, names)}`
      : `laid ${cardName(m.card)}`,
    `stole ${en.cards(k)}${whom}`,
  ].filter((x) => x !== false && x !== 0) as string[];
  return [`${joinList(steps, 'en')}.`];
}
const pointsFirst = (cards: readonly number[]) => [...cards].sort((a, b) => POINTS[b] - POINTS[a]);
/** Two builds lost by the same person in a round: "2 et 7", "deux 7". */
const both = (a: Loss, b: Loss, lang: Lang) => (a.build === b.build ? `${lang === 'fr' ? 'deux' : 'two'} ${a.build}${lang === 'fr' ? '' : 's'}` : joinList([`${a.build}`, `${b.build}`], lang));

/** Without the name each sentence starts with. */
const bare = (said: string[], name: string) => said.map((x) => (x.startsWith(`${name} `) ? x.slice(name.length + 1) : x));

/** `verb`: every sentence starts with whoever plays, then the verb. */
function toldFr(s: State, m: Move, names: Names, past: boolean, verb = false): string[] {
  const opp = names.of(s.toMove);
  const v = past ? { construire: 'a construit', poser: 'a posé', prendre: 'a pris', gagner: 'a gagné', ajouter: 'a ajouté', reprendre: 'a repris', agrandir: 'a agrandi' } : { construire: 'construit', poser: 'pose', prendre: 'prend', gagner: 'gagne', ajouter: 'ajoute', reprendre: 'reprend', agrandir: 'agrandit' };
  const say = (how: Naming): string => {
    const p = parts(s, m, 'fr', how, names);
    const c = nameOf(m.card, how);
    const pre = m.preValue ? (p.preOwn ? (m.preSteals.length ? `${v.agrandir} son ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis ` : `${v.ajouter} ${joinList(p.pre, 'fr')} à son ${m.preValue}, puis `) : `${v.construire} ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis `) : '';
    switch (m.type) {
      case 'discard':
        return `${opp} ${pre}${v.poser} ${cardName(m.card)}.`;
      case 'capture': {
        const build = p.captured ? [whoseFr(s, p.captured, names)] : [];
        // Beside something else, a card stolen alone has its own verb: "took 8♥ and stole 8♦ from you".
        const lone = p.alone.length > 0 && build.length + p.others.length > 0;
        const all = joinList([...build, ...(lone ? p.others : p.groups)], 'fr');
        const robbed = lone ? ` et ${robberies(theftsFr(s, { ...m, preSteals: [], steals: p.alone }, names, past), 'fr')}` : '';
        // Your partner takes your build: nothing is lost.
        const both = p.captured?.owner === names.me && together(s, names.me, s.toMove) ? ', pour vous deux' : '';
        return verb || pre || captured(build, p.groups) ? `${opp} ${pre}${v.prendre} ${all} avec ${c}${both}${robbed}.` : `Avec ${c}, ${opp} ${v.prendre} ${all}${both}${robbed}.`;
      }
      case 'build':
        // The robbed player and the owner of the build are kept apart in the sentence.
        if (p.joined) return m.steals.length ? `${opp} ${v.agrandir} ${whoseFr(s, p.joined, names)} avec ${joinList(p.groups, 'fr')}.` : `${opp} ${v.ajouter} ${joinList(p.groups, 'fr')} ${toWhoseFr(s, p.joined, names)}.`;
        if (!m.take.length && !m.steals.length) return `${opp} ${v.poser} ${cardName(m.card)} et ${v.construire} ${m.value}.`;
        return `${opp} ${v.construire} ${m.value} : ${joinList(p.groups, 'fr')}.`;
      case 'takeover':
        // Told once the round is over, the build may have changed hands again: only what was done then is said.
        if (past) return `${opp} ${pre}${v.reprendre} ${whoseFr(s, p.raised!, names)} avec ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'fr')},` : ''} ${p.joined ? `pour l’ajouter ${toWhoseFr(s, p.joined, names)}` : `pour faire ${m.value}`}.`;
        return `${opp} ${pre}${v.reprendre} ${whoseFr(s, p.raised!, names)} avec ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'fr')}` : ''}. ${p.joined ? `Il rejoint ${whoseFr(s, p.joined, names)}` : `C’est son ${m.value}`}.`;
    }
  };
  const { captured: hit, raised, joined } = parts(s, m, 'fr', 'ranks');
  const stolen = theftsFr(s, m, names, past);
  const also = stolen.length ? ` et ${robberies(stolen, 'fr')}` : '';
  const first = m.preValue ? `${s.builds.some((b) => b.owner === s.toMove) ? `${v.agrandir} son ${m.preValue}` : `${v.construire} ${m.preValue}`}, puis ` : '';
  const capture = (): string => {
    const c = `avec ${cardName(m.card)}`;
    if (hit && hit.owner !== s.toMove) return `${opp} ${first}${v.prendre} ${whoseFr(s, hit, names)} ${c}${also}.`;
    // One step: what their pile gains, the card played and the stolen ones included, like the "+4" on their case. Two: some went to the build, so they are told apart.
    if (!first) return `${opp} ${v.gagner} ${fr.cards(cardsOf(s, m).length)} ${c}${m.steals.length ? `, ${amongThem(s, m, names, 'fr')}` : ''}.`;
    const rest = plainTaken(s, m);
    return `${opp} ${first}${rest > 0 ? `${v.prendre} ${fr.cards(rest)} ${c}${also}` : `${robberies(stolen, 'fr')} ${c}`}.`;
  };
  const short =
    m.type === 'capture'
      ? capture()
      : m.type === 'takeover'
        ? `${opp} ${first}${v.reprendre} ${whoseFr(s, raised!, names)}${also || (past ? ` pour faire ${m.value}` : ` : ${joined ? `il rejoint ${whoseFr(s, joined, names)}` : `c’est son ${m.value}`}`)}.`
        : m.type === 'build'
          ? `${opp} ${first}${joined ? `${v.agrandir} ${whoseFr(s, joined, names)}` : `${v.construire} ${m.value}`}${also}.`
          : first || also ? `${opp} ${first}${v.poser} ${cardName(m.card)}${also}.` : say('ranks');
  return [say('cards'), say('ranks'), short];
}

function wayFr(s: State, m: Move, names: Names): string[] {
  const p = parts(s, m, 'fr', 'cards');
  const c = wordName(m.card, 'fr');
  switch (m.type) {
    case 'capture': {
      const all = [...(p.captured ? [whoseFr(s, p.captured, { ...names, me: p.me })] : []), ...p.groups];
      return [all, all.slice(0, 1)].map((x) => `Ton ${c} prend ${joinList(x, 'fr')}.`);
    }
    case 'build':
      return [p.joined ? `Ton ${c} peut aller sur ${whoseFr(s, p.joined, { ...names, me: p.me })}.` : `Ton ${c} peut construire ${m.value}.`];
    case 'takeover':
      return [`Ton ${c} peut reprendre le ${takeoverFrom(m)}.`];
    case 'discard':
      return [`Ton ${c} peut être posé.`];
  }
}

const en: Texts = {
  lang: 'en',
  subtitle: 'South African Casino',
  goal: 'Use your cards to take others and score the most points.',
  play: 'Play',
  resume: 'Resume',
  resumeOld: 'Resume from the last saved move',
  newGame: 'New game',
  replaces: 'Replaces the game in progress',
  eraseIt: 'Erase the game in progress?',
  eraseAgain: 'Tap again to confirm.',
  newGameWith: (p, n) => (p === 2 ? `New game against ${n[0]}` : p === 3 ? 'New game for three' : 'New game in teams'),
  facing: (p, n, x) => (p === 4 ? `Team game with ${x}` : `Game against ${joinList(n, 'en')}`),
  justDealt: 'Cards dealt, nothing played yet.',
  resumeAt: (d, a, b) => `Deal ${d} of 2. ${a > b ? `You lead, ${a} cards to ${b}.` : a < b ? `You’re behind, ${a} cards to ${b}.` : `Level, ${a} cards each.`}`,
  resumeThree: (x) => `Points: ${x.map(([n, p]) => `${n ?? 'you'} ${p}`).join(', ')}.`,
  resumeFour: (a, b) => (a > b ? `Your team leads, ${a} cards to ${b}.` : a < b ? `Your team is behind, ${a} cards to ${b}.` : `Level, ${a} cards each.`),
  dealOf: (d) => `Deal ${d} of 2`,
  lastMove: (x) => `Last move: ${x}`,
  players: 'Players',
  modes: { two: '2', three: '3', four: '4, in teams', here: 'Pass and play' },
  pair: { won: ['Thanks for the points!', 'Same again, any time.'], title: 'Two of you, one phone', about: 'You pass it on after each turn, so nobody sees the other’s hand.', name: (n) => `Player ${n}`, newGame: 'New game on this phone', head: (n, x) => `Change ${n}’s face${x ? `, ${x}` : ''}` },
  facingPair: (a, b) => `${a} against ${b}`,
  resumePair: (d, a, x, b, y) => `Deal ${d} of 2. ${a}: ${en.cards(x)}. ${b}: ${en.cards(y)}.`,
  passTo: (n) => `Pass the phone to ${n}`,
  passAfter: (n, k) => (k > 1 ? `${n} just played twice. You will see both moves first.` : `${n} just played. You will see that move first.`),
  passAgain: 'Your turn again: you start the second deal.',
  passFirst: 'You start this game.',
  itsMe: 'It’s me',
  verdictPair: (n, a, b) => (a === b ? `A draw, ${a} each` : `${n} wins ${a} to ${b}`),
  tables: { title: 'Table', grenadine: 'Burgundy', vert: 'Green baize', ancienne: 'Old school' },
  styles: { title: 'Style', lampe: 'Under the lamp', dimanche: 'Sunday lunch', papier: 'Paper theatre' },
  styleFailed: (n) => `“${n}” did not arrive: the connection dropped.`,
  opponent: 'Opponent',
  rules: 'Rules',
  help: 'Help',
  helpDuring: 'Help during the game',
  language: 'Language: English',
  otherLanguage: 'Français',
  otherLanguageShort: 'FR',
  record: (w, p) => `${w} won of ${p}`,
  recordAgainst: (o, x, w, n) => `${x ? `${x} partner` : `${joinList(once(o), 'en')} level${once(o).length > 1 ? 's' : ''}`}: ${en.record(w, n)}`,
  newBest: (o, x, n) => `New best, ${x ? `${x} partner` : `${joinList(once(o), 'en')} level${once(o).length > 1 ? 's' : ''}`}: ${en.points(n)}!`,
  notCounted: (n) => `Another level played for ${n}: this game is not counted.`,
  seats: { moi: 'You', droite: 'On your right', face: 'Across', gauche: 'On your left' },
  partner: 'Your partner',
  sameNames: 'You have the same name: change a letter in one of them.',
  together: 'with you',
  us: 'Us',
  them: 'Them',
  ofSeven: 'of 7',
  outOf: 'Points out of 7',
  threeTip: (p) => (p === 'pagat' ? 'With three players, only 10♦, 2♠, the aces and 5 spades score.' : 'With three players, only 10♦, 2♠ and the aces score.'),
  tabTip: 'Yellow tab: this card can capture.',
  starts: (n) => (n ? `${n} goes first.` : 'You go first.'),
  teamTip: (v, n) => `${n}’s ${v} belongs to your team.`,
  never: 'never played',
  back: 'Home',
  menu: 'Menu',
  journal: 'Game log',
  hint: 'Hint',
  table: 'Table',
  yourHand: (n) => `Your hand: ${en.cards(n)}${n > 1 ? ', arrow keys for the others' : ''}`,
  cardOf: (i, n) => `card ${i} of ${n}`,
  says: (a, b) => `${a}: ${b}`,
  yourPile: 'Your pile',
  theirPile: (n) => `${n}’s pile`,
  emptyPile: 'empty',
  inHand: (n) => `${n} in hand`,
  cards: (n) => (n === 1 ? '1 card' : `${n} cards`),
  spades: (n) => (n === 1 ? '1 spade' : `${n} spades`),
  points: (n) => (n === 1 ? '1 point' : `${n} points`),
  pointsShort: (n) => (n === 1 ? '1 pt' : `${n} pts`),
  lastTaker: 'Last capture',
  lastTakerShort: 'last',
  locked: 'locked',
  lockedWhy: 'Locked: it can be taken, but its value stays.',
  you: 'you',
  seeCards: (n) => `See the ${n} cards`,
  about: (n) => (n ? `About ${n}` : 'See your own sheet'),
  buildName: (b, o, ours) => `Build of ${b.value}, ${o ? `${o}’s${ours === undefined ? '' : ours ? ', your team' : ', opponents'}` : 'yours'}${b.sets > 1 ? ', locked' : ''}, ${b.cards.length} ${b.cards.length > 1 ? 'cards' : 'card'}`,
  tableRound: 'Table, play goes to the right',
  close: 'Close',
  confirm: 'Confirm',
  confirmDo: (x) => `Confirm: ${x}`,
  ask: (x) => `${cap(x)}…`,
  turnPhone: 'Turn your phone upright to play.',
  state: { inTurn: 'in your move', possible: 'possible', canTake: 'can capture', canBuild: 'can build', onlyLay: 'can be laid', chosen: 'chosen' },
  yourTurn: ['Your turn. Tap a card.'],
  nothingToTake: ['Nothing to capture or build. Lay a card.'],
  buildNote: (s, m, safe) => {
    const small = s.hands.length > 2;
    if (!m.take.length && !m.steals.length) return `Set it aside: your other ${m.value} takes it next turn.${safe ? '' : ` Risk: another ${m.value}.`}`;
    const kept = s.hands[s.toMove].find((c) => c !== m.card && RANK[c] === m.value);
    const cards = small ? 'them' : joinList(parts(s, m, 'en', 'cards').groups, 'en');
    return `Set ${cards} aside: your ${kept === undefined ? m.value : cardName(kept)} takes them next turn.${safe ? '' : ` Risk: another ${m.value}.`}`;
  },
  thinking: (n) => [`${n} is thinking.`],
  arriving: (n, p) => (p === null ? `${n} is on the way…` : `${n} is on the way: ${p}%`),
  notArrived: (n) => `${n} could not make it: Sharp will play.`,
  screensComing: 'The table is on its way…',
  screensFailed: 'The table did not arrive: the connection dropped.',
  tryAgain: 'Try again',
  standIn: (n) => [`This level could not load. ${n} plays at Sharp level for now.`, 'Level not loaded: Sharp plays instead.'],
  whichCard: (x) => [`${joinList(x, 'en')}: which card from your hand?`, 'Which card from your hand?'],
  touchNext: (c, can, near) => {
    const lay = can.lay ? 'lay it, or ' : '';
    const ways = [near.take && [near.take, 'take it'], near.build && [near.build.on, `build ${near.build.value}`], near.raise && [near.raise.on, `raise it to ${near.raise.value}`]].filter(Boolean) as string[][];
    if (ways.length) return [...[ways.slice(0, 2), ways.slice(0, 1)].map((x) => `${c}: ${lay}tap ${x.map(([on, what]) => `${on} to ${what}`).join(', or ')}.`), `${c}: ${lay}tap ${ways[0][0]}.`];
    const verbs = [can.take && 'capture', can.build && 'build', can.raise && 'take over'].filter(Boolean) as string[];
    return [...(verbs.length ? [`${c}: ${lay}tap what goes with it, to ${joinOr(verbs, 'en')}.`] : []), `${c}: ${lay}tap what goes with it.`];
  },
  goOn: (c, x) => [`${c} with ${joinList(x, 'en')}: tap one more card.`, 'Tap one more card.'],
  question: (c, x, v) => {
    const who = x.length ? `${c} with ${joinList(x, 'en')}` : c;
    return [...(v.length > 1 ? [`${who}: ${v.slice(0, -1).join(', ')} or ${v[v.length - 1]}?`] : []), `${who}: what now?`];
  },
  itsBuild: (v, mine) => `${mine ? 'your' : 'the'} ${v}`,
  verb: (s, m) => {
    const p = parts(s, m, 'en', 'ranks');
    const pre = m.preValue ? (p.preOwn ? 'add, then ' : `build ${m.preValue}, then `) : '';
    if (m.type === 'discard') return `${pre}lay`;
    if (m.type === 'capture') return `${pre}capture`;
    if (m.type === 'takeover') return `${pre}${m.preValue === m.value ? 'take over' : `raise to ${m.value}`}`;
    return p.joined ? `add to the ${m.value}` : `build ${m.value}`;
  },
  verbOf: (k) => ({ capture: 'capture', build: 'build', takeover: 'take over', discard: 'lay', rest: 'other moves' })[k] ?? k,
  button: (s, m) => en.verb(s, m, NOBODY) + (m.type === 'discard' ? ` ${cardName(m.card)}` : ''),
  mine: (s, m, names) => {
    const say = (how: Naming): string => {
      const p = parts(s, m, 'en', how, names);
      const c = nameOf(m.card, how);
      const build = p.captured ? [whoseEn(s, p.captured, names)] : [];
      const pre = m.preValue ? (p.preOwn ? (m.preSteals.length ? `You grow your ${m.preValue} with ${joinList(p.pre, 'en')}, then ` : `You add ${joinList(p.pre, 'en')} to your ${m.preValue}, then `) : `You build ${m.preValue} with ${joinList(p.pre, 'en')}, then `) : '';
      switch (m.type) {
        case 'discard':
          return `${pre}${pre ? 'you' : 'You'} lay ${cardName(m.card)}.`;
        case 'capture':
          return `${pre}${c} takes ${joinList([...build, ...p.groups], 'en')}.`;
        case 'build':
          if (p.joined) return m.steals.length ? `You grow ${whoseEn(s, p.joined, names)} with ${joinList(p.groups, 'en')}.` : `You add ${joinList(p.groups, 'en')} to ${whoseEn(s, p.joined, names)}.`;
          if (!m.take.length && !m.steals.length) return `You build ${m.value} with your ${c}.`;
          return `You build ${m.value}: ${joinList(p.groups, 'en')}.`;
        case 'takeover':
          if (p.groups.length && !p.joined) return `${pre}${p.sum}: you take over ${whoseEn(s, p.raised!, names)} with ${p.raise}, and ${joinList(p.groups, 'en')} ${p.groups.length > 1 ? 'join' : 'joins'} it.`;
          return `${pre}you take over ${whoseEn(s, p.raised!, names)} with ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'en')}` : ''}. ${p.joined ? `It joins ${whoseEn(s, p.joined, names)}` : `It’s your ${m.value} now`}.`;
      }
    };
    const n = m.take.length + m.steals.length + m.pre.length + m.preSteals.length;
    const joined = m.type === 'build' || m.type === 'takeover' ? s.builds.find((b) => b.value === m.value) : undefined;
    const taken = [...m.preSteals, ...m.steals];
    const stolen = !taken.length ? '' : ` You steal ${s.hands.length === 2 ? (taken.length > 2 ? `${taken.length} cards` : joinList(taken.map(cardName), 'en')) : joinList(theftsEn(s, m, names, false).map((x) => x.replace(/^steals /, '')), 'en')}.`;
    const short =
      (m.type === 'capture'
        ? `${nameOf(m.card, 'ranks')} takes ${en.cards(cardsOf(s, m).length - 1)}.`
        : m.type === 'build'
          ? `${joined ? `You grow ${whoseEn(s, joined, names)}` : `You build ${m.value}`}${n ? ` with ${n + 1} cards` : ''}.`
          : m.type === 'takeover'
            ? `You take over the ${takeoverFrom(m)}: ${joined ? `it joins ${whoseEn(s, joined, names)}` : `your ${m.value} now`}.`
            : m.preValue
              ? `You ${s.builds.some((b) => b.owner === s.toMove) ? 'add to your' : 'build'} ${m.preValue}, then lay ${cardName(m.card)}.`
              : say('ranks')) + stolen;
    return [cap(say('cards')), cap(say('ranks')), short];
  },
  theirs: (s, m, names) => toldEn(s, m, names, false),
  did: (s, m, names) => {
    const said = bare(toldEn(s, m, names, true, true), names.of(s.toMove));
    return [...said.slice(0, 2), ...crowdEn(s, m, names), said[2], ...tightEn(s, m, names)];
  },
  yourMove: 'Your turn: tap a card',
  yourLay: 'Your turn: lay a card',
  bubble: (s, m, names) => {
    const p = parts(s, m, 'en', 'cards', names);
    const stolen = [...m.preSteals, ...m.steals];
    if (m.type === 'capture' && p.captured && p.captured.owner !== p.me) return together(s, p.captured.owner, p.me) ? `I’m taking our ${m.value}.` : `Got ${whoseEn(s, p.captured, names)}!`;
    if (m.type === 'takeover') return `${cap(whoseEn(s, p.raised!, names))} is now ${p.joined && p.joined.owner !== p.me ? 'our' : 'my'} ${m.value}.`;
    if (stolen.length) {
      const owner = s.piles.findIndex((x) => x.includes(stolen[0]));
      return owner === names.me ? `Thanks for your ${cardName(stolen[0])}.` : `Thanks for your ${cardName(stolen[0])}, ${names.of(owner)}.`;
    }
    if (m.type === 'discard') return `I’ll put down ${cardName(m.card)}.`;
    if (m.type === 'build') return !p.joined ? `I’m building ${m.value}.` : p.joined.owner === p.me ? `My ${m.value} grows.` : `I’m adding to our ${m.value}.`;
    if (p.captured) return `My ${m.value} is safe.`;
    return `I’ll take ${m.take.length === 1 ? cardName(m.take[0]) : `${m.take.length} cards`} with my ${cardName(m.card)}.`;
  },
  trace: (s, m, names) => piecesOf(s, m, names, TOLD.en),
  nth: (n) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`,
  stolenBy: (n, by) => (n > 1 ? ['', `stolen by ${by}`] : ['stolen', `by ${by}`]),
  taken: ([l, ...more], by, mine) =>
    more.length
      ? [`${mine ? 'Your' : 'Their'} ${both(l, more[0], 'en')}`, '', 'are gone']
      : [`${mine ? 'Your' : 'Their'} ${l.build}`, `, ${l.raised ? 'raised' : 'taken'}${l.ours ? ` by ${by}` : ''}`, l.ours ? 'for the team' : `by ${by}`],
  yourTurnShort: 'Your turn',
  scores: 'Points',
  also: (s, m, bigger, names) => {
    const extra = [...bigger.take, ...bigger.steals].filter((c) => !m.take.includes(c) && !m.steals.includes(c));
    const before = [...bigger.pre, ...bigger.preSteals].filter((c) => !m.pre.includes(c) && !m.preSteals.includes(c));
    if (before.length) {
      const sets = setsText(setsOf(before, bigger.preValue, [], bigger.preSteals), bigger.preSteals, plainly(s, bigger.preSteals, names, 'en'));
      return s.builds.some((b) => b.owner === s.toMove) || m.preValue ? `You could first add ${joinList(sets, 'en')} to your ${bigger.preValue}.` : `You could first build ${bigger.preValue} with ${joinList(sets, 'en')}.`;
    }
    if (!extra.length) return '';
    const sets = setsText(setsOf(extra, m.value, [], bigger.steals), bigger.steals, plainly(s, bigger.steals, names, 'en'));
    return `Also possible: ${joinList(sets, 'en')}.`;
  },
  advice: (s, m, names, { reason: r, risk }) => {
    const said = en.mine(s, m, names).map((x) => `Hint: ${x.replace(/^You /, 'you ')}`);
    const why = !r ? '' : r.kind === 'points' ? `${en.points(r.n)} for you.` : r.kind === 'cards' ? `${r.n > 2 ? `${en.cards(r.n)} at once` : `${r.n} more cards`}.` : r.kind === 'keeps' ? `Your ${cardName(r.card)} takes it later.` : r.kind === 'nothing' ? 'Nothing to capture here.' : 'It scores nothing.';
    const but = !risk ? '' : risk.kind === 'card' ? `Risk: another ${risk.value}.` : risk.kind === 'raise' ? 'Risk: a take-over.' : 'No risk.';
    const more = [why, but].filter(Boolean).join(' ');
    // What takes the build later is never left out: without it the hint only says to give a card away.
    if (r?.kind === 'keeps') return [...said.map((x) => `${x} ${more}`), ...said.map((x) => `${x} ${why}`)];
    return more ? [...said.map((x) => `${x} ${more}`), ...said.map((x) => `${x} ${but || why}`), ...said] : said;
  },
  yes: (s, m, names) => en.mine(s, m, names).map((x) => `Yes: ${x.replace(/^You /, 'you ')}`),
  refuse: (s, r, names) => {
    if (r.why === 'partnerPile') return ['You don’t steal from your partner.'];
    if (r.why === 'noHand') return [r.count > 1 ? 'No card in your hand goes with all that.' : 'No card in your hand goes with that one.'];
    const c = wordName(r.card, 'en');
    const cause = ((): string => {
      switch (r.why) {
        case 'keep':
          return `Keep your ${c}: it has to take your build.`;
        case 'noLay':
          return `First deal, with a build of ${r.value}: no laying. Capture, or add to it.`;
        case 'tooHigh':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, too high.`;
        case 'needCard':
          return `To build ${r.value}, keep ${an(r.value)} in hand.`;
        case 'haveBuild':
          return r.idle ? `One build at a time: take your ${r.value} first.` : 'One build at a time.';
        case 'valueTaken':
          return `There is already a build of ${r.value}.`;
        case 'ownBuild':
          return `Your build stays at ${r.value}.`;
        case 'partnerNeeds':
          return r.sum ? `You need ${an(r.value)} in hand.` : `You need ${an(r.value)} in hand to add cards to it.`;
        case 'partnerBuild':
          return `${names.of(r.owner)}’s ${r.value} belongs to your team: it stays at ${r.value}.`;
        case 'locked':
          return `Locked: only ${an(r.value)} takes this ${r.value}.`;
        case 'steal':
          return `${cardName(r.top)} alone doesn’t make ${r.value}.`;
        case 'stealHidden':
          return `${cardName(r.top)} was hidden: it goes alone or with the table.`;
        case 'stealValue':
          return `Your ${c} doesn’t take ${cardName(r.top)}.`;
        case 'stealOnce':
          return 'Only one stolen card per pile and per turn.';
        case 'stealRaise':
          return 'No stolen cards in a take-over.';
        case 'stealBase':
          return `To steal with your ${c}, the table must already have ${c === 'ace' ? 'an ace' : an(r.value)}.`;
        case 'stealNew':
          return 'A stolen card can’t start a build.';
        case 'stealSum':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, not ${r.value}.`;
        case 'together':
          return 'These cards don’t go together.';
      }
    })();
    const ways = r.way && r.way.preValue === 0 ? wayEn(s, r.way, names) : [];
    if (r.held) ways.length = Math.min(ways.length, 1);
    return [...ways.map((w) => `${cause} ${w}`).filter((x) => wordCount(x) <= REFUSAL_WORDS), cause];
  },
  yourTurnAfter: (s, m, names, losses, how) => {
    const past = toldEn(s, m, names, true);
    const others = s.hands.length > 2;
    const what = losses.flatMap((l) => {
      const theirs = l.from === names.me ? '' : names.of(l.from);
      return [l.build !== undefined && `${l.raised ? 'took over' : 'took'} ${theirs ? `${theirs}’s` : 'your'} ${l.build}`, l.cards.length > 0 && `stole ${l.cards.length > 2 ? `${l.cards.length} cards` : joinList(l.cards.map(cardName), 'en')}${others ? ` from ${theirs || 'you'}` : ''}`];
    });
    const hit = what.filter((x, i) => x && i % 2 === 0) as string[];
    const stolen = what.filter((x, i) => x && i % 2 === 1) as string[];
    const all = hit.length ? [`${joinList(hit, 'en')} with ${cardName(m.card)}`, ...stolen] : stolen.length ? [`${joinList(stolen, 'en')} with ${cardName(m.card)}`] : [];
    const said = [past[0], past[1], ...(all.length && !others ? [] : [past[2]]), ...(all.length ? [`${names.of(s.toMove)} ${joinList(all, 'en')}.`] : [])];
    return how === 'first' ? endings(said, [en.yourTurn[0], 'Tap a card.', 'Your turn.']) : endings(said, how ? ['Nothing to capture: lay a card.', 'Lay a card.', 'Your turn.'] : ['Your turn.']);
  },
  round: (x) => ['Your turn.', ...x].join(' '),
  sweep: (n, k) => [n ? `${n} made the last capture and picks up ${k > 1 ? `the ${k} cards` : 'the card'} left on the table.` : `You made the last capture: ${k > 1 ? `the ${k} cards` : 'the card'} left on the table ${k > 1 ? 'are' : 'is'} yours.`],
  secondDeal: (n) => (n ? [`Second deal: ten new cards each. ${n} goes first.`, `Second deal. ${n} goes first.`] : ['Second deal: ten new cards each. You go first.', 'Second deal. You go first.']),
  over: 'Game over',
  verdict: ({ mine: a, theirs: b, won, rank }, players, first) =>
    players === 3
      ? won ? `You win with ${en.points(a)}` : rank === 1 ? `Level at the top, ${en.points(a)}` : first.length > 1 ? `Level at the top: ${joinList(first, 'en')}, ${en.points(b)}` : `${first[0]} wins with ${en.points(b)}`
      : players === 4
        ? a > b ? `Your team wins ${a} to ${b}` : a < b ? `Your team loses ${a} to ${b}` : `A draw, ${a} each`
        : a > b ? `You win ${a} to ${b}` : a < b ? `You lose ${a} to ${b}` : `A draw, ${a} each`,
  rank: ({ mine, theirs, rank, tied }, first) => {
    if (rank === 1) return tied ? `You are level with ${joinList(first, 'en')}.` : `Second place has ${theirs}.`;
    return `${rank === 2 ? (tied ? 'Level in second place' : 'Second') : 'Third'}: you have ${en.points(mine)}, ${first.length > 1 ? 'the leaders have' : 'the winner has'} ${theirs}.`;
  },
  best: (x) => `Your best capture: ${x.replace(/^You /, 'you ')}`,
  noBest: 'No captures this time.',
  rows: { cards: 'Most cards', spades: 'Most spades', fiveSpades: '5 spades or more', mummy: '10♦ “Mummy”', spy: '2♠ “Spy two”', aces: 'Aces' },
  again: (n) => `Play ${n} again`,
  against: (n) => `Play against ${n}`,
  againTable: 'Play the same table again',
  changeTable: 'Change players',
  changeOne: 'Change player',
  sound: 'Sound',
  pace: { title: 'Speed', slow: 'Slow', normal: 'Normal', fast: 'Fast' },
  quit: 'Leave the game',
  quitNote: 'It waits for you on the home screen.',
  quitNothing: 'Nothing to keep yet.',
  notKept: 'Can’t save on this device: leaving ends the game.',
  counter: 'Card tracker',
  counterShort: 'Tracker',
  counterNote: 'In colour, the ones you have not seen yet.',
  allSeen: 'all seen',
  won: 'Point cards already taken',
  card: {
    cards: (n) => (n === 1 ? 'card' : 'cards'), spades: (n) => (n === 1 ? 'spade' : 'spades'), points: (n) => (n === 1 ? 'point' : 'points'),
    partner: 'your partner', opponent: 'opponent', scoring: 'Scoring cards', none: 'none', last: 'Last capture', latest: 'The latest at the table', stolenSince: 'stolen since',
    build: (v, n, ours) => (n === null ? `${v}, yours` : ours ? `${v}, ${n}’s, for the team` : `${v}, ${n}’s`),
    takes: (v, locked) => `Any ${v} takes it. ${locked ? 'Its value is fixed.' : 'Its value can still go up.'}`,
  },
  say: 'Say something',
  quick: { hello: 'Howzit!', wellPlayed: 'Well played!', haibo: 'Haibo!', eish: 'Eish…', hurry: 'Come on, play!', ebanah: 'Ebanaaah!' },
  cries: { haibo: 'Haibo!', ebanah: 'Ebanaaah!' },
  toPartner: (n) => `To ${n}, your partner`,
  allHear: 'Everybody hears it.',
  order: { leave: 'Leave that one to me!', take: 'Take it!', protect: 'Protect the points!' },
  ordered: { leave: '“Leave it”', take: '“Take it”', protect: '“Protect”' },
  orderHint: { leave: 'They won’t take it, but may add to it.', take: 'On their turn, they take it if they can.', protect: 'Of two good moves, the safer one.' },
  orderNotNow: { leave: 'You need a build for that.', take: 'There is no build to take.', protect: '' },
  orderOff: 'Play as you like.',
  orderHolds: (x) => `Takes back “${x}”`,
  understood: 'Got it.',
  announce: (v) => `I’m building ${v}.`,
  tabs: { title: 'The signs', take: 'Yellow tab: the card can capture.', none: 'No tab: it captures nothing for now.', dotted: 'Dashed yellow line: you can add it.', inTurn: 'Tick: it is in your move.' },
  emptyJournal: 'No moves yet.',
  lastOne: 'Last move',
  deal: (n) => (n === 1 ? 'First deal' : 'Second deal'),
  rulesList: (rules, players) => [
    { title: 'The aim', text: `Use your cards to take others and score the most points. 40 cards, from ace (1) to 10. On your turn you play exactly one card. ${DEALS.en[players]}` },
    { title: 'Capture', text: 'Your card captures cards of the same value, groups that add up to it, and the build of its value. It captures everything it can. ' + (rules.cardOnTop ? 'It ends on top of your pile: that is the card others can steal.' : 'The smallest card captured ends on top of your pile: that is the one others can steal.') },
    { title: 'Lay', text: 'A card that can capture nothing can be laid on the table. ' + (players === 2 ? 'In the first deal you lay nothing while you have a build.' : 'You can lay a card even when you have a build.') },
    { title: 'Build', text: `Play a card onto others to set a sum aside, 10 at most. Keep the card that will take it. One build at a time, and an opponent can take it before you.${rules.announce ? ' You can also announce a card on its own: lay a 9 and build 9, if you keep another 9.' : ''}` },
    { title: 'Lock', text: 'With two groups of the same value the build is locked: its value never changes.' },
    { title: 'Take over', text: 'Raise an opponent’s unlocked build with your card: it becomes yours, if you hold the new value. ' + (rules.raiseMore ? 'Table cards that make the new value can join it. ' : 'Nothing else joins it. ') + 'You never change the value of your own.' },
    {
      title: 'Steal',
      text: plainSteals(rules) ? `Play a move that works with what you see: capture a build or a card of your value, or grow your build. An opponent’s top card joins in if it makes the value, alone, with the table${players > 2 && rules.stealPair ? ', with another opponent’s top card' : ''} or with the card you add to your build. So does the next one, without limit, alone or with the table. A stolen card never starts a build and never changes the value of an opponent’s.${players === 4 ? ' You never steal from your partner.' : ''}` :
        (rules.stealAlone
          ? 'Your card can take the top of an opponent’s pile directly, alone or in a group. It can also grow your build'
          : `You steal the top of an opponent’s pile when the card you play ${rules.stealBase ? 'captures a build, captures a card of its value on the table' : 'captures table cards'} or grows your build. That move must work with what you saw at the start of the turn. A stolen card can grow your build`) +
        (rules.stealNew ? ', start one' : '') +
        (rules.stealRaise ? ' and help you take over an opponent’s.' : rules.stealNew ? ', but not help you take over an opponent’s.' : ', but neither start one nor change the value of an opponent’s.') +
        (rules.stealNext
          ? ` Then steal as much as you like: each stolen card must make the value, alone or with the table${players > 2 && rules.stealPair ? ', or with the top of another opponent’s pile' : ''}. ${rules.stealOn ? 'Each steal' : 'A steal combined with another card'} uncovers the card beneath: you can steal it too${rules.stealHidden ? '' : ', alone or with the table'}.`
          : ' Only one stolen card per pile and per turn.') +
        (players === 4 ? ' You never steal from your partner.' : ''),
    },
    {
      title: 'Score',
      lines: [...(players === 3 ? [] : ['Most cards: 2 points.']), ...(rules.fiveSpades ? ['5 spades or more: 1 point.'] : players === 3 ? [] : ['Most spades: 2 points.']), '10♦ “Mummy”: 2 points.', '2♠ “Spy two”: 1 point.', 'Each ace: 1 point.'],
      text: `${players === 3 ? `With three players, neither most cards nor most spades ${rules.fiveSpades ? 'score 2 points' : 'score: there are 7 points to win'}.` : `${rules.fiveSpades ? 'If you tie on cards' : 'If you tie on cards or spades'}: 1 point ${players === 4 ? 'per team' : 'each'}.`} At the end, the last to capture picks up the table. The higher score wins; if level, nobody does.`,
    },
    {
      title: 'With other players',
      lines: ([2, 3, 4] as const).filter((n) => n !== players).map((n) => OTHERS.en[n](rules)),
      text: 'The rest stays the same.',
    },
  ],
  presets: {
    title: 'Rules in use',
    name: { khasino: 'South African', pagat: 'Pagat' },
    intro: 'With Pagat, the main things change:',
    changes: (rules) =>
      [
        rules.stealAlone && 'The top of an opponent’s pile can be taken directly, even with no card of your value on the table.',
        !rules.stealNext && 'Only one stolen card per pile and per turn.',
        !rules.raiseMore && 'A take-over uses your card alone: no table card joins it.',
        !rules.announce && 'You can’t build with a single card.',
        !rules.cardOnTop && 'The smallest card captured ends on top of the pile, not the one that captured.',
        rules.fiveSpades && '5 spades or more score 1 point, instead of 2 for most spades.',
      ].filter((x) => x !== false),
  },
  keys: { confirm: 'C', hint: 'H', rules: 'R', menu: 'M' },
  keyboard: {
    title: 'With the keyboard',
    list: [
      [['1', '9'], 'Choose the card of that value. Again: the next one.'],
      [['0'], 'Choose a 10.'],
      [['Tab'], 'Go from the table to your hand, then to Confirm.'],
      [['←', '→'], 'Go from card to card.'],
      [['Enter'], 'Press the card or the button.'],
      [['C'], 'Confirm.'],
      [['Esc'], 'Cancel the move you prepared.'],
      [['H'], 'Ask for a hint.'],
      [['R'], 'Open the rules.'],
      [['M'], 'Open the menu.'],
    ],
  },
  suits: ['spades', 'hearts', 'diamonds', 'clubs'],
  ace: 'ace',
};

/** "your 7", "their own 7" when the mover owns it, "Digit’s 7". */
const whoseEn = (s: State, b: Pick<Build, 'owner' | 'value'>, names: Names) => (b.owner === names.me ? `your ${b.value}` : b.owner === s.toMove ? `their own ${b.value}` : `${names.of(b.owner)}’s ${b.value}`);

function toldEn(s: State, m: Move, names: Names, past: boolean, verb = false): string[] {
  const opp = names.of(s.toMove);
  const v = past ? { build: 'built', lay: 'laid', take: 'took', win: 'won', add: 'added', raise: 'took over', grow: 'grew' } : { build: 'builds', lay: 'lays', take: 'takes', win: 'wins', add: 'adds', raise: 'takes over', grow: 'grows' };
  const say = (how: Naming): string => {
    const p = parts(s, m, 'en', how, names);
    const c = nameOf(m.card, how);
    const pre = m.preValue ? (p.preOwn ? (m.preSteals.length ? `${v.grow} their own ${m.preValue} with ${joinList(p.pre, 'en')}, then ` : `${v.add} ${joinList(p.pre, 'en')} to their own ${m.preValue}, then `) : `${v.build} ${m.preValue} with ${joinList(p.pre, 'en')}, then `) : '';
    switch (m.type) {
      case 'discard':
        return `${opp} ${pre}${v.lay} ${cardName(m.card)}.`;
      case 'capture': {
        const build = p.captured ? [whoseEn(s, p.captured, names)] : [];
        // Beside something else, a card stolen alone has its own verb: "took 8♥ and stole 8♦ from you".
        const lone = p.alone.length > 0 && build.length + p.others.length > 0;
        const all = joinList([...build, ...(lone ? p.others : p.groups)], 'en');
        const robbed = lone ? ` and ${robberies(theftsEn(s, { ...m, preSteals: [], steals: p.alone }, names, past), 'en')}` : '';
        // Your partner takes your build: nothing is lost.
        const both = p.captured?.owner === names.me && together(s, names.me, s.toMove) ? ' for the team' : '';
        return verb || pre || captured(build, p.groups) ? `${opp} ${pre}${v.take} ${all} with ${c}${both}${robbed}.` : `With ${c}, ${opp} ${v.take} ${all}${both}${robbed}.`;
      }
      case 'build':
        if (p.joined) return m.steals.length ? `${opp} ${v.grow} ${whoseEn(s, p.joined, names)} with ${joinList(p.groups, 'en')}.` : `${opp} ${v.add} ${joinList(p.groups, 'en')} to ${whoseEn(s, p.joined, names)}.`;
        if (!m.take.length && !m.steals.length) return `${opp} ${v.lay} ${cardName(m.card)} and ${v.build} ${m.value}.`;
        return `${opp} ${v.build} ${m.value}: ${joinList(p.groups, 'en')}.`;
      case 'takeover':
        if (past) return `${opp} ${pre}${v.raise} ${whoseEn(s, p.raised!, names)} with ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'en')},` : ''} ${p.joined ? `to add it to ${whoseEn(s, p.joined, names)}` : `to make ${m.value}`}.`;
        return `${opp} ${pre}${v.raise} ${whoseEn(s, p.raised!, names)} with ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'en')}` : ''}. ${p.joined ? `It joins ${whoseEn(s, p.joined, names)}` : `It’s ${s.hands.length > 2 ? `${opp}’s` : 'their'} ${m.value} now`}.`;
    }
  };
  const { captured: hit, raised, joined } = parts(s, m, 'en', 'ranks');
  const stolen = theftsEn(s, m, names, past);
  const also = stolen.length ? ` and ${robberies(stolen, 'en')}` : '';
  const first = m.preValue ? `${s.builds.some((b) => b.owner === s.toMove) ? `${v.grow} their own ${m.preValue}` : `${v.build} ${m.preValue}`}, then ` : '';
  const capture = (): string => {
    const c = `with ${cardName(m.card)}`;
    if (hit && hit.owner !== s.toMove) return `${opp} ${first}${v.take} ${whoseEn(s, hit, names)} ${c}${also}.`;
    if (!first) return `${opp} ${v.win} ${en.cards(cardsOf(s, m).length)} ${c}${m.steals.length ? `, ${amongThem(s, m, names, 'en')}` : ''}.`;
    const rest = plainTaken(s, m);
    return `${opp} ${first}${rest > 0 ? `${v.take} ${en.cards(rest)} ${c}${also}` : `${robberies(stolen, 'en')} ${c}`}.`;
  };
  const short =
    m.type === 'capture'
      ? capture()
      : m.type === 'takeover'
        ? `${opp} ${first}${v.raise} ${whoseEn(s, raised!, names)}${also || (past ? ` to make ${m.value}` : `: ${joined ? `it joins ${whoseEn(s, joined, names)}` : `${s.hands.length > 2 ? `${opp}’s` : 'their'} ${m.value} now`}`)}.`
        : m.type === 'build'
          ? `${opp} ${first}${joined ? `${v.grow} ${whoseEn(s, joined, names)}` : `${v.build} ${m.value}`}${also}.`
          : first || also ? `${opp} ${first}${v.lay} ${cardName(m.card)}${also}.` : say('ranks');
  return [say('cards'), say('ranks'), short];
}

function wayEn(s: State, m: Move, names: Names): string[] {
  const p = parts(s, m, 'en', 'cards');
  const c = wordName(m.card, 'en');
  switch (m.type) {
    case 'capture': {
      const all = [...(p.captured ? [whoseEn(s, p.captured, { ...names, me: p.me })] : []), ...p.groups];
      return [all, all.slice(0, 1)].map((x) => `Your ${c} takes ${joinList(x, 'en')}.`);
    }
    case 'build':
      return [p.joined ? `Your ${c} can join ${whoseEn(s, p.joined, { ...names, me: p.me })}.` : `Your ${c} can build ${m.value}.`];
    case 'takeover':
      return [`Your ${c} can take over the ${takeoverFrom(m)}.`];
    case 'discard':
      return [`Your ${c} can be laid.`];
  }
}

export const TEXTS: Record<Lang, Texts> = { fr, en };

/** A sentence as it is read aloud: "9♦" becomes "9 de carreau". */
export function aloud(text: string, t: Texts): string {
  return text
    .replace(/(A|10|[2-9])([♠♥♦♣])/g, (_, r: string, s: string) => {
      const suit = t.suits['♠♥♦♣'.indexOf(s)];
      const rank = r === 'A' ? t.ace : r;
      return t.lang === 'fr' ? `${rank} de ${suit}` : `${rank} of ${suit}`;
    })
.replace(/(^|[ +])A(?=( \+|,|\.| volé| et | and |$))/g, (_, before: string) => before + t.ace)
    .replace(/ \+ /g, ' plus ');
}
export const cardAloud = (c: number, t: Texts) => aloud(cardName(c), t);
