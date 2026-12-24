// Every word of the second version, in French and English. One whole sentence per language: a sentence is
// never glued together from translated pieces. Card names (9♦) are written plainly; the interface draws them.
// Functions returning a list give the same sentence from longest to shortest: the screen keeps the longest that fits.
import { RANK, cardName, orderBuildCards, takeoverFrom, type Build, type Move, type Preset, type State } from '@kassino/engine';
import type { Loss } from './jeu/partie.ts';
import type { TableLook } from './jeu/tables.ts';
import type { Refusal } from './jeu/tour.ts';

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

interface Words {
  stolen: (c: string) => string;
  and: string;
}
const W: Record<Lang, Words> = {
  fr: { stolen: (c) => `${c} volé`, and: ' et ' },
  en: { stolen: (c) => `stolen ${c}`, and: ' and ' },
};
const joinList = (parts: string[], lang: Lang) => (parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + W[lang].and + parts[parts.length - 1]);
const sumText = (set: readonly number[], stolen: readonly number[], how: Naming, lang: Lang) =>
  // The stolen card is said last: "3 + 6 volé".
  [...set.filter((c) => !stolen.includes(c)), ...set.filter((c) => stolen.includes(c))].map((c) => (stolen.includes(c) ? W[lang].stolen(nameOf(c, how)) : nameOf(c, how))).join(' + ');
const setsText = (sets: number[][], stolen: readonly number[], how: Naming, lang: Lang) => sets.map((x) => sumText(x, stolen, how, lang));

/** The pieces of a move the sentences need. */
function parts(s: State, m: Move, lang: Lang, how: Naming) {
  const me = s.toMove;
  const captured = m.type === 'capture' ? s.builds.find((b) => b.value === m.value) : undefined;
  const raiseSteal = m.type === 'takeover' && takeoverFrom(m) + RANK[m.card] < m.value ? m.steals.slice(0, 1) : [];
  const extra = m.type === 'takeover' ? [...m.take, ...m.steals.slice(raiseSteal.length)] : [...m.take, ...m.steals];
  const withCard = m.type === 'build' ? [m.card, ...extra] : extra;
  return {
    me,
    captured,
    raised: m.type === 'takeover' ? s.builds.find((b) => b.value === takeoverFrom(m) && b.owner !== me) : undefined,
    /** Own build this move grows. */
    own: m.type === 'build' || m.type === 'takeover' ? s.builds.find((b) => b.value === m.value && b.owner === me) : undefined,
    raise: [m.card, ...raiseSteal].map((c) => (raiseSteal.includes(c) ? W[lang].stolen(nameOf(c, how)) : nameOf(c, how))).join(' + '),
    groups: setsText(setsOf(withCard, m.value, [m.card], m.steals), m.steals, how, lang),
    pre: m.preValue ? setsText(setsOf([...m.pre, ...m.preSteals], m.preValue, [], m.preSteals), m.preSteals, how, lang) : [],
    preOwn: s.builds.some((b) => b.owner === me),
  };
}

// ---------------------------------------------------------------- the dictionaries

export interface Texts {
  lang: Lang;
  subtitle: string;
  goal: string;
  play: string;
  resume: string;
  newGame: string;
  newGameWith: (name: string) => string;
  facing: (name: string) => string;
  resumeAt: (deal: number, mine: number, theirs: number) => string;
  lastMove: (sentence: string) => string;
  players: string;
  modes: { two: string; three: string; four: string; here: string };
  soon: string;
  tables: { title: string } & Record<TableLook, string>;
  opponent: string;
  rules: string;
  help: string;
  helpOn: string;
  helpOff: string;
  language: string;
  otherLanguage: string;
  record: (won: number, played: number) => string;
  recordAgainst: (name: string, won: number, played: number) => string;
  never: string;
  // table
  back: string;
  menu: string;
  journal: string;
  hint: string;
  table: string;
  yourHand: string;
  yourPile: string;
  theirPile: (name: string) => string;
  emptyPile: string;
  inHand: (n: number) => string;
  cards: (n: number) => string;
  spades: (n: number) => string;
  points: (n: number) => string;
  lastTaker: string;
  /** Same, on the pile's own label. */
  lastTakerShort: string;
  locked: string;
  you: string;
  seeCards: (n: number) => string;
  ghostHere: string;
  buildName: (b: Build, owner: string | null) => string;
  takenFromYou: (value: number, name: string) => string;
  stolenTag: (card: string) => string;
  /** Under the person's pile, after several cards were stolen. */
  stolenMany: (n: number) => string;
  close: string;
  signs: string;
  confirm: string;
  confirmDo: (what: string) => string;
  ask: (what: string) => string;
  turnPhone: string;
  widen: string;
  // states read aloud
  state: { inTurn: string; possible: string; canTake: string; canBuild: string; onlyLay: string; chosen: string };
  // the sentence
  yourTurn: string[];
  nothingToTake: string[];
  /** Said once per device, next to the first build: what it is for, and the risk. */
  buildNote: (s: State, m: Move) => string;
  thinking: (name: string) => string[];
  standIn: (name: string) => string[];
  whichCard: (items: string) => string[];
  /** Hand card chosen, nothing ready: what to touch next. */
  touchNext: (card: string, can: { take: boolean; build: boolean; raise: boolean; lay: boolean }) => string[];
  goOn: (cards: string) => string[];
  question: (card: string, verbs: string[]) => string[];
  verb: (s: State, m: Move, names: Names) => string;
  verbOf: (kind: string) => string;
  button: (s: State, m: Move, among: Move[]) => string;
  mine: (s: State, m: Move, names: Names) => string[];
  theirs: (s: State, m: Move, names: Names) => string[];
  bubble: (s: State, m: Move) => string;
  /** What the move could take as well, or do first; empty when there is nothing to say. */
  also: (s: State, m: Move, bigger: Move) => string;
  /** The card touched was already in the move: a yes, never a refusal. */
  yes: (s: State, m: Move, names: Names) => string[];
  /** The hint: what to play, as advice. */
  advice: (s: State, m: Move, names: Names) => string[];
  refuse: (s: State, r: Refusal & { way: Move | null }, names: Names) => string[];
  /** The opponent's move stays said, in the past, until the person touches something. */
  yourTurnAfter: (s: State, m: Move, names: Names, loss: Loss | null, idle: boolean) => string[];
  sweep: (name: string | null, n: number) => string[];
  secondDeal: string[];
  // end
  over: string;
  verdict: (mine: number, theirs: number) => string;
  best: (sentence: string) => string;
  noBest: string;
  rows: { cards: string; spades: string; fiveSpades: string; mummy: string; spy: string; aces: string };
  again: (name: string) => string;
  against: (name: string) => string;
  // sheets
  sound: string;
  fast: string;
  on: string;
  off: string;
  quit: string;
  quitNote: string;
  /** Before the person's first move there is nothing to come back to. */
  quitNothing: string;
  notKept: string;
  counter: string;
  counterNote: string;
  won: string;
  say: string;
  quick: Record<Quick, string>;
  reply: Record<Quick, string>;
  cries: { haibo: string; ebanah: string };
  announce: (v: number) => string;
  tabs: { title: string; take: string; build: string; none: string; dotted: string; inTurn: string };
  emptyJournal: string;
  lastOne: string;
  deal: (n: number) => string;
  /** One section per picture of Panneaux.tsx, for the rules in use. */
  rulesList: (preset: Preset) => { title: string; text: string }[];
  presets: { title: string; name: Record<Preset, string>; intro: string; changes: string[] };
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

export const QUICK = ['wellPlayed', 'thanks', 'haibo', 'eish', 'ebanah', 'hurry'] as const;
export type Quick = (typeof QUICK)[number];

/** One thing taken: "takes their 10 with 10♦". Several: the card comes first, so that it is not lost at the end. */
const captured = (build: string[], groups: string[]) => build.length + groups.length === 1 && !/[+]/.test(groups[0] ?? '');
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

const fr: Texts = {
  lang: 'fr',
  subtitle: 'Casino sud-africain',
  goal: 'Prends des cartes avec les tiennes, et marque plus de points que l’autre.',
  play: 'Jouer',
  resume: 'Reprendre',
  newGame: 'Nouvelle partie',
  newGameWith: (n) => `Nouvelle partie contre ${n}`,
  facing: (n) => `Partie contre ${n}`,
  resumeAt: (d, a, b) => `Donne ${d} sur 2. ${a > b ? `Tu mènes, ${a} cartes à ${b}.` : a < b ? `${b} cartes à ${a} contre toi.` : `Égalité, ${a} cartes partout.`}`,
  lastMove: (x) => `Dernier coup : ${x}`,
  players: 'Joueurs',
  modes: { two: '2', three: '3', four: '4, en équipe', here: 'À deux ici' },
  soon: 'bientôt',
  tables: { title: 'La table', grenadine: 'Grenadine', vert: 'Tapis vert', ancienne: 'À l’ancienne' },
  opponent: 'Adversaire',
  rules: 'Règles',
  help: 'Aide',
  helpOn: 'Aide activée',
  helpOff: 'Aide coupée',
  language: 'Langue : français',
  otherLanguage: 'English',
  record: (w, p) => (w > 1 ? `${w} gagnées sur ${p}` : `${w} gagnée sur ${p}`),
  recordAgainst: (o, w, n) => `Contre ${o} : ${fr.record(w, n)}`,
  never: 'jamais joué',
  back: 'Accueil',
  menu: 'Menu',
  journal: 'Journal',
  hint: 'Indice',
  table: 'Table',
  yourHand: 'Ta main',
  yourPile: 'Ton tas',
  theirPile: (n) => `Tas ${de(n)}`,
  emptyPile: 'vide',
  inHand: (n) => `${n} en main`,
  cards: (n) => (n > 1 ? `${n} cartes` : `${n} carte`),
  spades: (n) => (n > 1 ? `${n} piques` : `${n} pique`),
  points: (n) => (n > 1 ? `${n} points` : `${n} point`),
  lastTaker: 'Dernière prise',
  lastTakerShort: 'dernière',
  locked: 'bloquée',
  you: 'toi',
  seeCards: (n) => `Voir les ${n} cartes`,
  ghostHere: 'Il ira ici',
  buildName: (b, o) => `Construction de ${b.value}, ${o ? `à ${o}` : 'à toi'}${b.sets > 1 ? ', bloquée' : ''}, ${b.cards.length} ${b.cards.length > 1 ? 'cartes' : 'carte'}`,
  takenFromYou: (v, n) => `Ton ${v}, pris par ${n}`,
  stolenTag: (c) => `${c} volé`,
  stolenMany: (n) => `${n} volées`,
  close: 'Fermer',
  signs: 'Languette pleine : la carte peut prendre. Languette vide : elle peut construire ou reprendre.',
  confirm: 'Valider',
  confirmDo: (x) => `Valider : ${x}`,
  ask: (x) => `${cap(x)}…`,
  turnPhone: 'Tourne ton téléphone : la partie se joue debout.',
  widen: 'Agrandis la fenêtre : la table n’a plus la place.',
  state: { inTurn: 'dans ton coup', possible: 'possible', canTake: 'peut prendre', canBuild: 'peut construire', onlyLay: 'à poser', chosen: 'choisie' },
  yourTurn: ['À toi. Touche une carte.'],
  nothingToTake: ['Rien à prendre ni à construire. Pose une carte.'],
  buildNote: (s, m) => {
    const cards = parts(s, m, 'fr', 'cards').groups;
    return `Tu réserves ${joinList(cards, 'fr')} pour ton ${m.value}. Attention, un autre ${m.value} peut le prendre.`;
  },
  thinking: (n) => [`${n} réfléchit.`],
  standIn: (n) => [`Ce niveau n’a pas pu se charger. ${n} joue avec le cerveau de Redoutable.`, 'Niveau non chargé : Redoutable joue à la place.'],
  whichCard: (x) => [`${x} : avec quelle carte de ta main ?`, 'Avec quelle carte de ta main ?'],
  touchNext: (c, can) => {
    const verbs = [can.take && 'prendre', can.build && 'construire', can.raise && 'reprendre'].filter(Boolean) as string[];
    const what = verbs.length > 1 ? `${verbs.slice(0, -1).join(', ')} ou ${verbs[verbs.length - 1]}` : verbs[0];
    return can.lay ? [`${c} : pose, ou touche la table pour ${what}.`, `${c} : pose, ou touche la table.`] : [`${c} : touche ce que tu veux ${what}.`, `${c} : touche la table.`];
  },
  goOn: (c) => [`${c} : touche encore une carte.`, 'Touche encore une carte.'],
  question: (c, v) => [`${c} : ${v.slice(0, -1).join(', ')} ou ${v[v.length - 1]} ?`, `${c} : que faire ?`],
  verb: (s, m) => {
    const p = parts(s, m, 'fr', 'ranks');
    const pre = m.preValue ? (p.preOwn ? 'ranger, puis ' : `construire ${m.preValue}, puis `) : '';
    if (m.type === 'discard') return `${pre}poser`;
    if (m.type === 'capture') return `${pre}prendre`;
    if (m.type === 'takeover') return `${pre}reprendre${m.preValue === m.value ? '' : ` à ${m.value}`}`;
    return p.own ? `ajouter au ${m.value}` : `construire ${m.value}`;
  },
  verbOf: (k) => ({ capture: 'prendre', build: 'construire', takeover: 'reprendre', discard: 'poser', rest: 'autres coups' })[k] ?? k,
  button: (s, m) => fr.verb(s, m, NOBODY) + (m.type === 'discard' ? ` ${cardName(m.card)}` : ''),
  mine: (s, m, names) => {
    const say = (how: Naming): string => {
      const p = parts(s, m, 'fr', how);
      const c = nameOf(m.card, how);
      const build = p.captured ? [p.captured.owner === p.me ? `ton ${m.value}` : `le ${m.value} ${de(names.of(p.captured.owner))}`] : [];
      const pre = m.preValue ? (p.preOwn ? `${joinList(p.pre, 'fr')} dans ton ${m.preValue}, puis ` : `Tu construis ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis `) : '';
      switch (m.type) {
        case 'discard':
          return pre ? `${pre}tu poses ${c}.` : `Tu poses ${c}.`;
        case 'capture':
          return `${pre}${c} prend ${joinList([...build, ...p.groups], 'fr')}.`;
        case 'build':
          if (p.own) return `Tu ajoutes ${joinList(p.groups, 'fr')} à ton ${m.value}.`;
          if (!m.take.length && !m.steals.length) return `${c} seul : tu construis ${m.value}.`;
          return `Tu construis ${m.value} : ${joinList(p.groups, 'fr')}.`;
        case 'takeover':
          return `${pre}tu montes le ${takeoverFrom(m)} ${de(names.of(p.raised!.owner))} à ${m.value} avec ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'fr')}` : ''}.`;
      }
    };
    const n = m.take.length + m.steals.length + m.pre.length + m.preSteals.length;
    const short =
      m.type === 'capture'
        ? `${nameOf(m.card, 'ranks')} prend ${n + (s.builds.find((b) => b.value === m.value)?.cards.length ?? 0)} cartes.`
        : m.type === 'build'
          ? `Tu construis ${m.value} avec ${n + 1} cartes.`
          : m.type === 'takeover'
            ? `Tu montes le ${takeoverFrom(m)} à ${m.value}.`
            : m.preValue
              ? `${s.builds.some((b) => b.owner === s.toMove) ? 'Tu complètes ton' : 'Tu construis'} ${m.preValue}, puis tu poses ${cardName(m.card)}.`
              : say('ranks');
    return [cap(say('cards')), cap(say('ranks')), short];
  },
  theirs: (s, m, names) => toldFr(s, m, names, false),
  bubble: (s, m) => {
    const p = parts(s, m, 'fr', 'cards');
    const stolen = [...m.preSteals, ...m.steals];
    if (m.type === 'capture' && p.captured && p.captured.owner !== p.me) return `Je prends ton ${m.value} !`;
    if (m.type === 'takeover') return `Ton ${takeoverFrom(m)} devient mon ${m.value}.`;
    if (stolen.length) return `Merci pour ton ${cardName(stolen[0])}.`;
    if (m.type === 'discard') return `Je pose ${cardName(m.card)}.`;
    if (m.type === 'build') return p.own ? `Mon ${m.value} grossit.` : `Je construis ${m.value}.`;
    if (p.captured) return `Mon ${m.value} est à l’abri.`;
    return `Mon ${cardName(m.card)} prend ${m.take.length === 1 ? cardName(m.take[0]) : `${m.take.length} cartes`}.`;
  },
  also: (s, m, bigger) => {
    const extra = [...bigger.take, ...bigger.steals].filter((c) => !m.take.includes(c) && !m.steals.includes(c));
    const before = [...bigger.pre, ...bigger.preSteals].filter((c) => !m.pre.includes(c) && !m.preSteals.includes(c));
    if (before.length) {
      const sets = setsText(setsOf(before, bigger.preValue, [], bigger.preSteals), bigger.preSteals, 'ranks', 'fr');
      return s.builds.some((b) => b.owner === s.toMove) || m.preValue ? `Possible avant : ranger ${joinList(sets, 'fr')} dans ton ${bigger.preValue}.` : `Possible avant : construire ${bigger.preValue} avec ${joinList(sets, 'fr')}.`;
    }
    if (!extra.length) return '';
    const sets = setsText(setsOf(extra, m.value, [], bigger.steals), bigger.steals, 'ranks', 'fr');
    return `Possible aussi : ${joinList(sets, 'fr')}.`;
  },
  advice: (s, m, names) => fr.mine(s, m, names).map((x) => `Conseil : ${x.replace(/^Tu /, 'tu ')}`),
  yes: (s, m, names) => fr.mine(s, m, names).map((x) => `Oui : ${x.replace(/^Tu /, 'tu ')}`),
  refuse: (s, r, names) => {
    if (r.why === 'noHand') return [r.count > 1 ? 'Aucune carte de ta main ne va avec tout ça.' : 'Aucune carte de ta main ne va avec celle-là.'];
    const c = wordName(r.card, 'fr');
    const cause = ((): string => {
      switch (r.why) {
        case 'keep':
          return `Garde ton ${c} : il doit prendre ta construction.`;
        case 'noLay':
          return `Tu as un ${r.value} construit : à la première donne, on ne pose pas.`;
        case 'tooHigh':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, trop haut.`;
        case 'needCard':
          return `Construire ${r.value} demande un ${r.value} en main.`;
        case 'haveBuild':
          return 'Une construction à la fois.';
        case 'valueTaken':
          return `Il y a déjà un ${r.value} construit.`;
        case 'ownBuild':
          return `Ta construction reste à ${r.value}.`;
        case 'locked':
          return `Bloqué : seul un ${r.value} prend ce ${r.value}.`;
        case 'steal':
          return 'On ne vole pas une carte seule.';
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
    return [...ways.map((w) => `${cause} ${w}`).filter((x) => wordCount(x) <= REFUSAL_WORDS), cause];
  },
  yourTurnAfter: (s, m, names, l, idle) => {
    const end = idle ? 'Rien à prendre : pose une carte.' : 'À toi.';
    const what = l && [l.build !== undefined && `${l.raised ? 'repris' : 'pris'} ton ${l.build}`, l.cards.length > 0 && `volé ${l.cards.length > 2 ? `${l.cards.length} cartes` : l.cards.map(cardName).join(' + ')}`].filter(Boolean).join(' et ');
    const past = toldFr(s, m, names, true);
    return [past[0], past[1], what ? `${names.of(s.toMove)} a ${what} avec ${cardName(m.card)}.` : past[2]].flatMap((x, i, all) => (i === all.length - 1 && idle ? [`${x} ${end}`, `${x} À toi.`] : [`${x} ${end}`])).concat(end);
  },
  sweep: (n, k) => [n ? `${n} a pris en dernier et ramasse ${k > 1 ? `les ${k} cartes` : 'la carte'} de la table.` : `Tu as pris en dernier : ${k > 1 ? `les ${k} cartes` : 'la carte'} de la table ${k > 1 ? 'sont' : 'est'} à toi.`],
  secondDeal: ['Deuxième donne : dix nouvelles cartes chacun.'],
  over: 'Partie terminée',
  verdict: (a, b) => (a > b ? `Tu gagnes ${a} à ${b}` : a < b ? `Tu perds ${a} à ${b}` : `Égalité, ${a} partout`),
  best: (x) => `Ta belle prise : ${x}`,
  noBest: 'Aucune prise cette fois.',
  rows: { cards: 'Plus de cartes', spades: 'Plus de piques', fiveSpades: '5 piques ou plus', mummy: '10♦ « Mummy »', spy: '2♠ « Spy two »', aces: 'As' },
  again: (n) => `Rejouer contre ${n}`,
  against: (n) => `Jouer contre ${n}`,
  sound: 'Son',
  fast: 'Jeu rapide',
  on: 'activé',
  off: 'coupé',
  quit: 'Quitter la partie',
  quitNote: 'Elle t’attend sur l’accueil.',
  quitNothing: 'Rien à garder pour l’instant.',
  notKept: 'Cet appareil refuse d’enregistrer : la partie s’arrêtera si tu quittes.',
  counter: 'Compteur de cartes',
  counterNote: 'Cartes que tu n’as pas encore vues.',
  won: 'Cartes à points déjà prises',
  say: 'Dire quelque chose',
  quick: { wellPlayed: 'Bien joué !', thanks: 'Merci !', haibo: 'Haïbo !', eish: 'Eish…', hurry: 'Allez, on joue !', ebanah: 'Ebanaaah !' },
  reply: { wellPlayed: 'Sharp sharp !', thanks: 'Garde-les bien.', haibo: 'Quoi ? J’ai rien fait !', eish: 'Eish, je sais.', hurry: 'Du calme, je compte.', ebanah: 'Attends un peu…' },
  cries: { haibo: 'Haïbo !', ebanah: 'Ebanaaah !' },
  announce: (v) => `Je construis ${v}.`,
  tabs: { title: 'Les signes', take: 'Languette pleine : la carte peut prendre.', build: 'Languette vide : elle peut construire ou reprendre.', none: 'Sans languette : elle ne peut rien prendre.', dotted: 'Pointillé jaune : tu peux l’ajouter.', inTurn: 'Coche : c’est dans ton coup.' },
  emptyJournal: 'Aucun coup pour l’instant.',
  lastOne: 'Dernier coup',
  deal: (n) => (n === 1 ? 'Première donne' : 'Deuxième donne'),
  rulesList: (preset) => [
    { title: 'Le jeu', text: '40 cartes, de l’as (1) au 10. Vous en recevez 10 chacun, deux fois ; la table reste en place entre les deux donnes. À ton tour, tu joues une seule carte.' },
    { title: 'Prendre', text: 'Ta carte prend les cartes de même valeur, les groupes qui font sa somme et la construction de sa valeur. Elle prend tout ce qu’elle peut.' },
    { title: 'Poser', text: 'Une carte qui ne peut rien prendre peut être posée sur la table. À la première donne, tu ne poses rien tant que tu as une construction.' },
    { title: 'Construire', text: `Pose une carte sur d’autres pour réserver une somme, 10 au plus. Garde en main la carte qui la prendra. Une seule construction à la fois, et l’autre peut la prendre avant toi.${preset === 'khasino' ? ' Tu peux aussi annoncer une carte seule : pose un 9 et construis 9, si tu gardes un autre 9.' : ''}` },
    { title: 'Bloquer', text: 'Avec deux groupes de même valeur, la construction est bloquée : sa valeur ne change plus.' },
    { title: 'Reprendre', text: 'Monte la construction simple de l’autre avec ta carte : elle devient la tienne, si tu as la nouvelle valeur en main. La tienne, tu ne changes jamais sa valeur.' },
    {
      title: 'Voler',
      text:
        preset === 'khasino'
          ? 'Seul le dessus du tas adverse se vole, et jamais seul. Pour l’ajouter à une prise, il faut déjà une carte ou une construction de ta valeur sur la table. Il peut aussi grossir ta construction ou aider à reprendre celle de l’autre, mais pas en commencer une. Volé avec une autre carte, il découvre la suivante, que tu peux voler aussi.'
          : 'Ta carte peut prendre directement le dessus du tas adverse, seul ou dans un groupe. Il peut aussi grossir ta construction, mais pas en commencer une. Un seul vol par tour.',
    },
    { title: 'Compter', text: `Plus de cartes 2 (1 chacun si égalité). ${preset === 'khasino' ? 'Plus de piques 2 (1 chacun si égalité).' : '5 piques ou plus : 1.'} 10♦ 2, 2♠ 1, chaque as 1. À la fin, le dernier à prendre ramasse la table. Le score le plus haut gagne ; à égalité, personne.` },
  ],
  presets: {
    title: 'Réglage des règles',
    name: { khasino: 'Sud-africaines', pagat: 'Pagat' },
    intro: 'Avec Pagat, trois choses changent :',
    changes: ['Le dessus du tas adverse se prend directement, même sans carte de ta valeur sur la table.', 'Un seul vol par tour, et pas de carte seule annoncée en construction.', '5 piques ou plus valent 1 point, au lieu de 2 pour le plus de piques.'],
  },
  suits: ['pique', 'cœur', 'carreau', 'trèfle'],
  ace: 'as',
};

function toldFr(s: State, m: Move, names: Names, past: boolean): string[] {
  const opp = names.of(s.toMove);
  const yours = (owner: number, v: number) => (owner === names.me ? `ton ${v}` : `le ${v} ${de(names.of(owner))}`);
  const v = past ? { ranger: 'a rangé', construire: 'a construit', poser: 'a posé', prendre: 'a pris', ajouter: 'a ajouté', monter: 'a monté' } : { ranger: 'range', construire: 'construit', poser: 'pose', prendre: 'prend', ajouter: 'ajoute', monter: 'monte' };
  const say = (how: Naming): string => {
    const p = parts(s, m, 'fr', how);
    const c = nameOf(m.card, how);
    const build = p.captured ? [p.captured.owner === p.me ? `son ${m.value}` : yours(p.captured.owner, m.value)] : [];
    const pre = m.preValue ? (p.preOwn ? `${v.ranger} ${joinList(p.pre, 'fr')} dans son ${m.preValue}, puis ` : `${v.construire} ${m.preValue} avec ${joinList(p.pre, 'fr')}, puis `) : '';
    switch (m.type) {
      case 'discard':
        return `${opp} ${pre}${v.poser} ${c}.`;
      case 'capture':
        return captured(build, p.groups) ? `${opp} ${pre}${v.prendre} ${joinList([...build, ...p.groups], 'fr')} avec ${c}.` : `Avec ${c}, ${opp} ${pre}${v.prendre} ${joinList([...build, ...p.groups], 'fr')}.`;
      case 'build':
        if (p.own) return `${opp} ${v.ajouter} ${joinList(p.groups, 'fr')} à son ${m.value}.`;
        if (!m.take.length && !m.steals.length) return `${opp} ${v.poser} ${c} et ${v.construire} ${m.value}.`;
        return `${opp} ${v.construire} ${m.value} : ${joinList(p.groups, 'fr')}.`;
      case 'takeover':
        return `${opp} ${pre}${v.monter} ${yours(p.raised!.owner, takeoverFrom(m))} à ${m.value} avec ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'fr')}` : ''}.`;
    }
  };
  const raised = m.type === 'takeover' ? s.builds.find((b) => b.value === takeoverFrom(m) && b.owner !== s.toMove) : undefined;
  const hit = s.builds.find((b) => b.value === m.value && b.owner !== s.toMove);
  const n = 1 + m.take.length + m.steals.length + (m.type === 'capture' ? (s.builds.find((b) => b.value === m.value)?.cards.length ?? 0) : 0);
  const short =
    m.type === 'capture' ? (hit ? `${opp} ${v.prendre} ${yours(hit.owner, m.value)} avec ${cardName(m.card)}.` : `${opp} ${v.prendre} ${n} cartes avec ${cardName(m.card)}.`) : m.type === 'takeover' ? `${opp} ${v.monter} ${yours(raised!.owner, takeoverFrom(m))} à ${m.value}.` : m.type === 'build' ? `${opp} ${v.construire} ${m.value}.` : say('ranks');
  return [say('cards'), say('ranks'), short];
}

function wayFr(s: State, m: Move, names: Names): string[] {
  const p = parts(s, m, 'fr', 'cards');
  const c = wordName(m.card, 'fr');
  switch (m.type) {
    case 'capture': {
      const all = [...(p.captured ? [p.captured.owner === p.me ? `ton ${m.value}` : `le ${m.value} ${de(names.of(p.captured.owner))}`] : []), ...p.groups];
      return [all, all.slice(0, 1)].map((x) => `Ton ${c} prend ${joinList(x, 'fr')}.`);
    }
    case 'build':
      return [p.own ? `Ton ${c} peut aller sur ton ${m.value}.` : `Ton ${c} peut construire ${m.value}.`];
    case 'takeover':
      return [`Ton ${c} peut reprendre le ${takeoverFrom(m)}.`];
    case 'discard':
      return [`Ton ${c} peut être posé.`];
  }
}

const en: Texts = {
  lang: 'en',
  subtitle: 'South African Casino',
  goal: 'Use your cards to take others, and score more points than your opponent.',
  play: 'Play',
  resume: 'Resume',
  newGame: 'New game',
  newGameWith: (n) => `New game against ${n}`,
  facing: (n) => `Game against ${n}`,
  resumeAt: (d, a, b) => `Deal ${d} of 2. ${a > b ? `You lead, ${a} cards to ${b}.` : a < b ? `You’re behind, ${a} cards to ${b}.` : `Level, ${a} cards each.`}`,
  lastMove: (x) => `Last move: ${x}`,
  players: 'Players',
  modes: { two: '2', three: '3', four: '4, in teams', here: 'Two on this phone' },
  soon: 'soon',
  tables: { title: 'Table', grenadine: 'Grenadine', vert: 'Green baize', ancienne: 'Old school' },
  opponent: 'Opponent',
  rules: 'Rules',
  help: 'Help',
  helpOn: 'Help on',
  helpOff: 'Help off',
  language: 'Language: English',
  otherLanguage: 'Français',
  record: (w, p) => `${w} won of ${p}`,
  recordAgainst: (o, w, n) => `Against ${o}: ${en.record(w, n)}`,
  never: 'never played',
  back: 'Home',
  menu: 'Menu',
  journal: 'Game log',
  hint: 'Hint',
  table: 'Table',
  yourHand: 'Your hand',
  yourPile: 'Your pile',
  theirPile: (n) => `${n}’s pile`,
  emptyPile: 'empty',
  inHand: (n) => `${n} in hand`,
  cards: (n) => (n === 1 ? '1 card' : `${n} cards`),
  spades: (n) => (n === 1 ? '1 spade' : `${n} spades`),
  points: (n) => (n === 1 ? '1 point' : `${n} points`),
  lastTaker: 'Last capture',
  lastTakerShort: 'last',
  locked: 'locked',
  you: 'you',
  seeCards: (n) => `See the ${n} cards`,
  ghostHere: 'It goes here',
  buildName: (b, o) => `Build of ${b.value}, ${o ? `${o}’s` : 'yours'}${b.sets > 1 ? ', locked' : ''}, ${b.cards.length} ${b.cards.length > 1 ? 'cards' : 'card'}`,
  takenFromYou: (v, n) => `Your ${v}, taken by ${n}`,
  stolenTag: (c) => `${c} stolen`,
  stolenMany: (n) => `${n} stolen`,
  close: 'Close',
  signs: 'Solid tab: the card can capture. Hollow tab: it can build or take over.',
  confirm: 'Confirm',
  confirmDo: (x) => `Confirm: ${x}`,
  ask: (x) => `${cap(x)}…`,
  turnPhone: 'Turn your phone upright to play.',
  widen: 'Make the window taller: the table has no room left.',
  state: { inTurn: 'in your move', possible: 'possible', canTake: 'can capture', canBuild: 'can build', onlyLay: 'can be laid', chosen: 'chosen' },
  yourTurn: ['Your turn. Tap a card.'],
  nothingToTake: ['Nothing to capture or build. Lay a card.'],
  buildNote: (s, m) => {
    const cards = parts(s, m, 'en', 'cards').groups;
    return `You set ${joinList(cards, 'en')} aside for your ${m.value}. Careful: another ${m.value} can take it.`;
  },
  thinking: (n) => [`${n} is thinking.`],
  standIn: (n) => [`This level could not load. Sharp is playing for ${n}.`, 'Level not loaded: Sharp plays instead.'],
  whichCard: (x) => [`${x}: which card from your hand?`, 'Which card from your hand?'],
  touchNext: (c, can) => {
    const verbs = [can.take && 'capture', can.build && 'build', can.raise && 'take over'].filter(Boolean) as string[];
    const what = verbs.length > 1 ? `${verbs.slice(0, -1).join(', ')} or ${verbs[verbs.length - 1]}` : verbs[0];
    return can.lay ? [`${c}: lay it, or tap the table to ${what}.`, `${c}: lay it, or tap the table.`] : [`${c}: tap the table to ${what}.`, `${c}: tap the table.`];
  },
  goOn: (c) => [`${c}: tap one more card.`, 'Tap one more card.'],
  question: (c, v) => [`${c}: ${v.slice(0, -1).join(', ')} or ${v[v.length - 1]}?`, `${c}: what now?`],
  verb: (s, m) => {
    const p = parts(s, m, 'en', 'ranks');
    const pre = m.preValue ? (p.preOwn ? 'tuck, then ' : `build ${m.preValue}, then `) : '';
    if (m.type === 'discard') return `${pre}lay`;
    if (m.type === 'capture') return `${pre}capture`;
    if (m.type === 'takeover') return `${pre}${m.preValue === m.value ? 'take over' : `raise to ${m.value}`}`;
    return p.own ? `add to the ${m.value}` : `build ${m.value}`;
  },
  verbOf: (k) => ({ capture: 'capture', build: 'build', takeover: 'take over', discard: 'lay', rest: 'other moves' })[k] ?? k,
  button: (s, m) => en.verb(s, m, NOBODY) + (m.type === 'discard' ? ` ${cardName(m.card)}` : ''),
  mine: (s, m, names) => {
    const say = (how: Naming): string => {
      const p = parts(s, m, 'en', how);
      const c = nameOf(m.card, how);
      const build = p.captured ? [p.captured.owner === p.me ? `your ${m.value}` : `${names.of(p.captured.owner)}’s ${m.value}`] : [];
      const pre = m.preValue ? (p.preOwn ? `${joinList(p.pre, 'en')} into your ${m.preValue}, then ` : `You build ${m.preValue} with ${joinList(p.pre, 'en')}, then `) : '';
      switch (m.type) {
        case 'discard':
          return `${pre}${pre ? 'you' : 'You'} lay ${c}.`;
        case 'capture':
          return `${pre}${c} takes ${joinList([...build, ...p.groups], 'en')}.`;
        case 'build':
          if (p.own) return `You add ${joinList(p.groups, 'en')} to your ${m.value}.`;
          if (!m.take.length && !m.steals.length) return `${c} alone: you build ${m.value}.`;
          return `You build ${m.value}: ${joinList(p.groups, 'en')}.`;
        case 'takeover':
          return `${pre}you raise ${names.of(p.raised!.owner)}’s ${takeoverFrom(m)} to ${m.value} with ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'en')}` : ''}.`;
      }
    };
    const n = m.take.length + m.steals.length + m.pre.length + m.preSteals.length;
    const short =
      m.type === 'capture'
        ? `${nameOf(m.card, 'ranks')} takes ${n + (s.builds.find((b) => b.value === m.value)?.cards.length ?? 0)} cards.`
        : m.type === 'build'
          ? `You build ${m.value} with ${n + 1} cards.`
          : m.type === 'takeover'
            ? `You raise the ${takeoverFrom(m)} to ${m.value}.`
            : m.preValue
              ? `You ${s.builds.some((b) => b.owner === s.toMove) ? 'add to your' : 'build'} ${m.preValue}, then lay ${cardName(m.card)}.`
              : say('ranks');
    return [cap(say('cards')), cap(say('ranks')), short];
  },
  theirs: (s, m, names) => toldEn(s, m, names, false),
  bubble: (s, m) => {
    const p = parts(s, m, 'en', 'cards');
    const stolen = [...m.preSteals, ...m.steals];
    if (m.type === 'capture' && p.captured && p.captured.owner !== p.me) return `I’ll take your ${m.value}!`;
    if (m.type === 'takeover') return `Your ${takeoverFrom(m)} is now my ${m.value}.`;
    if (stolen.length) return `Thanks for your ${cardName(stolen[0])}.`;
    if (m.type === 'discard') return `I lay ${cardName(m.card)}.`;
    if (m.type === 'build') return p.own ? `My ${m.value} grows.` : `I’m building ${m.value}.`;
    if (p.captured) return `My ${m.value} is safe.`;
    return `My ${cardName(m.card)} takes ${m.take.length === 1 ? cardName(m.take[0]) : `${m.take.length} cards`}.`;
  },
  also: (s, m, bigger) => {
    const extra = [...bigger.take, ...bigger.steals].filter((c) => !m.take.includes(c) && !m.steals.includes(c));
    const before = [...bigger.pre, ...bigger.preSteals].filter((c) => !m.pre.includes(c) && !m.preSteals.includes(c));
    if (before.length) {
      const sets = setsText(setsOf(before, bigger.preValue, [], bigger.preSteals), bigger.preSteals, 'ranks', 'en');
      return s.builds.some((b) => b.owner === s.toMove) || m.preValue ? `You could first tuck ${joinList(sets, 'en')} into your ${bigger.preValue}.` : `You could first build ${bigger.preValue} with ${joinList(sets, 'en')}.`;
    }
    if (!extra.length) return '';
    const sets = setsText(setsOf(extra, m.value, [], bigger.steals), bigger.steals, 'ranks', 'en');
    return `Also possible: ${joinList(sets, 'en')}.`;
  },
  advice: (s, m, names) => en.mine(s, m, names).map((x) => `Hint: ${x.replace(/^You /, 'you ')}`),
  yes: (s, m, names) => en.mine(s, m, names).map((x) => `Yes: ${x.replace(/^You /, 'you ')}`),
  refuse: (s, r, names) => {
    if (r.why === 'noHand') return [r.count > 1 ? 'No card in your hand goes with all that.' : 'No card in your hand goes with that one.'];
    const c = wordName(r.card, 'en');
    const cause = ((): string => {
      switch (r.why) {
        case 'keep':
          return `Keep your ${c}: it has to take your build.`;
        case 'noLay':
          return `You have a build of ${r.value}: no laying cards in the first deal.`;
        case 'tooHigh':
          return `${r.terms.join(' + ')} = ${total(r.terms)}, too high.`;
        case 'needCard':
          return `Building ${r.value} needs ${an(r.value)} in hand.`;
        case 'haveBuild':
          return 'One build at a time.';
        case 'valueTaken':
          return `There is already a build of ${r.value}.`;
        case 'ownBuild':
          return `Your build stays at ${r.value}.`;
        case 'locked':
          return `Locked: only ${an(r.value)} takes this ${r.value}.`;
        case 'steal':
          return 'A card can’t be stolen alone.';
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
    return [...ways.map((w) => `${cause} ${w}`).filter((x) => wordCount(x) <= REFUSAL_WORDS), cause];
  },
  yourTurnAfter: (s, m, names, l, idle) => {
    const end = idle ? 'Nothing to capture: lay a card.' : 'Your turn.';
    const what = l && [l.build !== undefined && `${l.raised ? 'took over' : 'took'} your ${l.build}`, l.cards.length > 0 && `stole ${l.cards.length > 2 ? `${l.cards.length} cards` : l.cards.map(cardName).join(' + ')}`].filter(Boolean).join(' and ');
    const past = toldEn(s, m, names, true);
    return [past[0], past[1], what ? `${names.of(s.toMove)} ${what} with ${cardName(m.card)}.` : past[2]].flatMap((x, i, all) => (i === all.length - 1 && idle ? [`${x} ${end}`, `${x} Your turn.`] : [`${x} ${end}`])).concat(end);
  },
  sweep: (n, k) => [n ? `${n} made the last capture and picks up ${k > 1 ? `the ${k} cards` : 'the card'} left on the table.` : `You made the last capture: ${k > 1 ? `the ${k} cards` : 'the card'} left on the table ${k > 1 ? 'are' : 'is'} yours.`],
  secondDeal: ['Second deal: ten new cards each.'],
  over: 'Game over',
  verdict: (a, b) => (a > b ? `You win ${a} to ${b}` : a < b ? `You lose ${a} to ${b}` : `A draw, ${a} each`),
  best: (x) => `Your best capture: ${x}`,
  noBest: 'No captures this time.',
  rows: { cards: 'Most cards', spades: 'Most spades', fiveSpades: '5 spades or more', mummy: '10♦ “Mummy”', spy: '2♠ “Spy two”', aces: 'Aces' },
  again: (n) => `Play ${n} again`,
  against: (n) => `Play against ${n}`,
  sound: 'Sound',
  fast: 'Fast play',
  on: 'on',
  off: 'off',
  quit: 'Leave the game',
  quitNote: 'It waits for you on the home screen.',
  quitNothing: 'Nothing to keep yet.',
  notKept: 'This device refuses to save: the game ends if you leave.',
  counter: 'Card counter',
  counterNote: 'Cards you have not seen yet.',
  won: 'Point cards already taken',
  say: 'Say something',
  quick: { wellPlayed: 'Well played!', thanks: 'Thanks!', haibo: 'Haibo!', eish: 'Eish…', hurry: 'Come on, play!', ebanah: 'Ebanaaah!' },
  reply: { wellPlayed: 'Sharp sharp!', thanks: 'Look after them.', haibo: 'What? I did nothing!', eish: 'Eish, I know.', hurry: 'Easy, I’m counting.', ebanah: 'Just you wait…' },
  cries: { haibo: 'Haibo!', ebanah: 'Ebanaaah!' },
  announce: (v) => `I’m building ${v}.`,
  tabs: { title: 'The signs', take: 'Solid tab: the card can capture.', build: 'Hollow tab: it can build or take over.', none: 'No tab: it can only be laid.', dotted: 'Yellow dots: you can add it.', inTurn: 'Tick: it is in your move.' },
  emptyJournal: 'No moves yet.',
  lastOne: 'Last move',
  deal: (n) => (n === 1 ? 'First deal' : 'Second deal'),
  rulesList: (preset) => [
    { title: 'The game', text: '40 cards, from ace (1) to 10. You each get 10, twice; the table stays as it is between the two deals. On your turn you play exactly one card.' },
    { title: 'Capture', text: 'Your card captures cards of the same value, groups that add up to it, and the build of its value. It captures everything it can.' },
    { title: 'Lay', text: 'A card that can capture nothing can be laid on the table. In the first deal you lay nothing while you have a build.' },
    { title: 'Build', text: `Play a card onto others to set a sum aside, 10 at most. Keep the card that will take it. One build at a time, and the other player can take it before you.${preset === 'khasino' ? ' You can also announce a card on its own: lay a 9 and build 9, if you keep another 9.' : ''}` },
    { title: 'Lock', text: 'With two groups of the same value the build is locked: its value never changes.' },
    { title: 'Take over', text: 'Raise the other player’s single build with your card: it becomes yours, if you hold the new value. You never change the value of your own.' },
    {
      title: 'Steal',
      text:
        preset === 'khasino'
          ? 'Only the top of the other pile can be stolen, and never on its own. To add it to a capture, the table must already have a card or a build of your value. It can also grow your build or help you take over the other one, but not start one. Stolen with another card, it uncovers the next one, which you can steal too.'
          : 'Your card can take the top of the other pile directly, alone or in a group. It can also grow your build, but not start one. One steal per turn.',
    },
    { title: 'Score', text: `Most cards 2 (1 each if level). ${preset === 'khasino' ? 'Most spades 2 (1 each if level).' : '5 spades or more: 1.'} 10♦ 2, 2♠ 1, each ace 1. At the end, the last to capture picks up the table. The higher score wins; if level, nobody does.` },
  ],
  presets: {
    title: 'Rules in use',
    name: { khasino: 'South African', pagat: 'Pagat' },
    intro: 'With Pagat, three things change:',
    changes: ['The top of the other pile can be taken directly, even with no card of your value on the table.', 'One steal per turn, and no lone card announced as a build.', '5 spades or more score 1 point, instead of 2 for most spades.'],
  },
  suits: ['spades', 'hearts', 'diamonds', 'clubs'],
  ace: 'ace',
};

function toldEn(s: State, m: Move, names: Names, past: boolean): string[] {
  const opp = names.of(s.toMove);
  const yours = (owner: number, v: number) => (owner === names.me ? `your ${v}` : `${names.of(owner)}’s ${v}`);
  const v = past ? { tuck: 'tucked', build: 'built', lay: 'laid', take: 'took', add: 'added', raise: 'raised' } : { tuck: 'tucks', build: 'builds', lay: 'lays', take: 'takes', add: 'adds', raise: 'raises' };
  const say = (how: Naming): string => {
    const p = parts(s, m, 'en', how);
    const c = nameOf(m.card, how);
    const build = p.captured ? [p.captured.owner === p.me ? `their own ${m.value}` : yours(p.captured.owner, m.value)] : [];
    const pre = m.preValue ? (p.preOwn ? `${v.tuck} ${joinList(p.pre, 'en')} into the ${m.preValue}, then ` : `${v.build} ${m.preValue} with ${joinList(p.pre, 'en')}, then `) : '';
    switch (m.type) {
      case 'discard':
        return `${opp} ${pre}${v.lay} ${c}.`;
      case 'capture':
        return captured(build, p.groups) ? `${opp} ${pre}${v.take} ${joinList([...build, ...p.groups], 'en')} with ${c}.` : `With ${c}, ${opp} ${pre}${v.take} ${joinList([...build, ...p.groups], 'en')}.`;
      case 'build':
        if (p.own) return `${opp} ${v.add} ${joinList(p.groups, 'en')} to the ${m.value}.`;
        if (!m.take.length && !m.steals.length) return `${opp} ${v.lay} ${c} and ${v.build} ${m.value}.`;
        return `${opp} ${v.build} ${m.value}: ${joinList(p.groups, 'en')}.`;
      case 'takeover':
        return `${opp} ${pre}${v.raise} ${yours(p.raised!.owner, takeoverFrom(m))} to ${m.value} with ${p.raise}${p.groups.length ? `, plus ${joinList(p.groups, 'en')}` : ''}.`;
    }
  };
  const raised = m.type === 'takeover' ? s.builds.find((b) => b.value === takeoverFrom(m) && b.owner !== s.toMove) : undefined;
  const hit = s.builds.find((b) => b.value === m.value && b.owner !== s.toMove);
  const n = 1 + m.take.length + m.steals.length + (m.type === 'capture' ? (s.builds.find((b) => b.value === m.value)?.cards.length ?? 0) : 0);
  const short = m.type === 'capture' ? (hit ? `${opp} ${v.take} ${yours(hit.owner, m.value)} with ${cardName(m.card)}.` : `${opp} ${v.take} ${n} cards with ${cardName(m.card)}.`) : m.type === 'takeover' ? `${opp} ${v.raise} ${yours(raised!.owner, takeoverFrom(m))} to ${m.value}.` : m.type === 'build' ? `${opp} ${v.build} ${m.value}.` : say('ranks');
  return [say('cards'), say('ranks'), short];
}

function wayEn(s: State, m: Move, names: Names): string[] {
  const p = parts(s, m, 'en', 'cards');
  const c = wordName(m.card, 'en');
  switch (m.type) {
    case 'capture': {
      const all = [...(p.captured ? [p.captured.owner === p.me ? `your ${m.value}` : `${names.of(p.captured.owner)}’s ${m.value}`] : []), ...p.groups];
      return [all, all.slice(0, 1)].map((x) => `Your ${c} takes ${joinList(x, 'en')}.`);
    }
    case 'build':
      return [p.own ? `Your ${c} can join your ${m.value}.` : `Your ${c} can build ${m.value}.`];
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
