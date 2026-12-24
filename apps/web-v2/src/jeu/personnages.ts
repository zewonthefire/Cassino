// The opponents, one per level, drawn for Cassino 40 (shapes from the "La tablée" mock-up).
// Skins are deliberately unreal. A level this file does not know still gets a seat (see personaOf).
import type { Lang } from '../textes.ts';

export type Mood = '' | 'oh' | 'aie' | 'content';
type Drawing = 'nuage' | 'gourmand' | 'virgule' | 'malice' | 'legende' | 'enigme';

export interface Persona {
  drawing: Drawing;
  colour: string;
  name: Record<Lang, string>;
  /** The level, written next to the name. */
  level: Record<Lang, string>;
  about: Record<Lang, string>;
}

const PERSONAS: Record<string, Persona> = {
  rookie: {
    drawing: 'nuage',
    colour: '#F7A8D0',
    name: { fr: 'Nuage', en: 'Cloudy' },
    level: { fr: 'Débutant', en: 'Rookie' },
    about: { fr: 'Rate des sommes, ne construit pas, vole très rarement.', en: 'Misses sums, never builds, very rarely steals.' },
  },
  casual: {
    drawing: 'gourmand',
    colour: '#7CCBEA',
    name: { fr: 'Gourmand', en: 'Munch' },
    level: { fr: 'Détendu', en: 'Casual' },
    about: { fr: 'Prend la plus belle prise du moment. Ne construit pas.', en: 'Grabs the best capture of the moment. Never builds.' },
  },
  regular: {
    drawing: 'virgule',
    colour: '#CBB0F2',
    name: { fr: 'Virgule', en: 'Digit' },
    level: { fr: 'Habitué', en: 'Regular' },
    about: { fr: 'Pèse ses constructions et prévoit ta réponse.', en: 'Weighs each build and plans for your reply.' },
  },
  sharp: {
    drawing: 'malice',
    colour: '#FF7D66',
    name: { fr: 'Malice', en: 'Mischief' },
    level: { fr: 'Redoutable', en: 'Sharp' },
    about: { fr: 'Imagine de nombreuses donnes avant chaque coup.', en: 'Plays out many deals before each move.' },
  },
  master: {
    drawing: 'legende',
    colour: '#6FD0BF',
    name: { fr: 'Légende', en: 'Legend' },
    level: { fr: 'Maître', en: 'Master' },
    about: { fr: 'A appris sur un très grand nombre de parties.', en: 'Learned from a very large number of games.' },
  },
  deep: {
    drawing: 'enigme',
    colour: '#DDD08F',
    name: { fr: 'Énigme', en: 'Riddle' },
    level: { fr: 'Expérimental', en: 'Experimental' },
    about: { fr: 'Voit plus loin que Maître. À l’essai, plus lent.', en: 'Looks further ahead than Master. On trial, slower.' },
  },
};

/** Whatever levels the bots' package lists, each one gets a persona. */
export function personaOf(level: string): Persona {
  return PERSONAS[level] ?? { ...PERSONAS.deep, name: { fr: level, en: level }, level: { fr: level, en: level }, about: { fr: 'Un nouveau niveau, à l’essai.', en: 'A new level, on trial.' } };
}

const INK = '#2A0E1C';
const PAPER = '#FFFDF8';
const line = (d: string, w = 3.4) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** SVG markup of a face. Static drawings of our own: nothing here comes from outside the file. */
export function faceSvg(d: Drawing, mood: Mood, colour: string): string {
  let g = '';
  if (d === 'nuage')
    g = `<path d="M20 100q2-20 30-20t30 20z" fill="#3E7FA6"/><path d="M42 78h16v9q-8 6-16 0z" fill="#DD7FB4"/>
  <g transform="rotate(-9 50 50)"><circle cx="19" cy="54" r="6" fill="#DD7FB4"/><circle cx="81" cy="54" r="6" fill="#DD7FB4"/>
  <circle cx="50" cy="51" r="31" fill="${colour}"/>
  <path d="M20 45q-1-26 25-28 4-13 15-12-6 5-4 11 25 3 25 28-9-9-17-8-3-6-9-7 0 6-5 8-16-3-30 8z" fill="#7B1F5A"/>
  <circle cx="38" cy="50" r="8.5" fill="${PAPER}"/><circle cx="62" cy="50" r="8.5" fill="${PAPER}"/>
  <circle cx="${mood === 'oh' ? 38 : 40}" cy="${mood === 'oh' ? 50 : mood === 'aie' ? 54 : 45}" r="4" fill="${INK}"/><circle cx="${mood === 'oh' ? 62 : 64}" cy="${mood === 'oh' ? 50 : mood === 'aie' ? 54 : 45}" r="4" fill="${INK}"/>
  <circle cx="28" cy="63" r="4.5" fill="#E878B2"/><circle cx="72" cy="63" r="4.5" fill="#E878B2"/>
  ${mood === 'content' ? line('M41 65q9 9 18 0') : mood === 'aie' ? line('M43 71q7-6 14 0') : `<ellipse cx="51" cy="68" rx="4.2" ry="${mood === 'oh' ? 6 : 3.6}" fill="${INK}"/>`}</g>`;
  if (d === 'gourmand')
    g = `<path d="M10 100q3-19 40-19t40 19z" fill="#E2603F"/><path d="M40 76h20v10q-10 6-20 0z" fill="#4FA3C6"/>
  <rect x="14" y="26" width="72" height="56" rx="26" fill="${colour}"/>
  <path d="M14 44q0-29 36-29t36 29q-20-7-36-7T14 44z" fill="#E2603F"/><path d="M12 45q18-12 46-10 8 1 9 6-28-4-52 8-4-1-3-4z" fill="#B8432A"/>
  ${mood === 'oh' || mood === 'aie' ? `<circle cx="35" cy="54" r="5" fill="${INK}"/><circle cx="65" cy="54" r="5" fill="${INK}"/>` : line('M29 55q6-7 12 0') + line('M59 55q6-7 12 0')}
  ${mood === 'oh' ? `<ellipse cx="50" cy="70" rx="7" ry="6" fill="${INK}"/>` : mood === 'aie' ? line('M38 72q12-9 24 0') : `<path d="M28 62h44q-3 16-22 16T28 62z" fill="${INK}"/><path d="M31 62h38l-1.500 5h-35z" fill="${PAPER}"/>`}`;
  if (d === 'virgule')
    g = `<path d="M18 100q2-17 32-17t32 17z" fill="#4B2A78"/><path d="M41 78h18v10q-9 5-18 0z" fill="#A587D6"/>
  <path d="M50 90l-13-6v13zM50 90l13-6v13z" fill="${PAPER}"/><path d="M22 52q-5-40 29-42 32 0 28 42l-3 14H24z" fill="#4B2A78"/>
  <rect x="27" y="22" width="46" height="60" rx="18" fill="${colour}"/>
  <path d="M26 40q0-22 22-24 24-2 26 22-16 0-24-13-6 13-24 15z" fill="#4B2A78"/>
  <circle cx="38" cy="50" r="10" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><circle cx="62" cy="50" r="10" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>${line('M48 49q2-2 4 0', 3)}
  <circle cx="39" cy="${mood === 'aie' ? 54 : 51}" r="3.6" fill="${INK}"/><circle cx="61" cy="${mood === 'aie' ? 54 : 51}" r="3.6" fill="${INK}"/>
  ${mood === 'oh' ? line('M30 36q7-6 14-2M56 34q7-4 14 2', 3) + `<ellipse cx="50" cy="70" rx="4.500" ry="5.500" fill="${INK}"/>` : mood === 'aie' ? line('M42 72q8-6 16 0') : mood === 'content' ? line('M41 69q9 7 18 0') : line('M43 70h14')}`;
  if (d === 'malice')
    g = `<path d="M16 100l12-15 22-4 22 4 12 15z" fill="#5E1330"/><path d="M42 74h16v13q-8 7-16 0z" fill="#D9543F"/>
  <path d="M19 30Q30 8 50 8t31 22l5 36q-6 5-13-6H27q-7 11-13 6z" fill="#5E1330"/>
  <path d="M23 32q27-10 54 0l-3 26q-6 25-24 25T26 58z" fill="${colour}"/>
  <path d="M20 34Q28 12 54 13q26 1 27 25-18 0-29-12-10 13-32 18z" fill="#5E1330"/>
  ${line('M31 45q6-5 13-1', 3.6)}${line('M57 42q7-4 13 2', 3.6)}
  <circle cx="38" cy="54" r="6" fill="${PAPER}"/><circle cx="63" cy="54" r="6" fill="${PAPER}"/><circle cx="40" cy="54" r="3" fill="${INK}"/><circle cx="65" cy="54" r="3" fill="${INK}"/>
  ${mood === 'oh' ? `<ellipse cx="50" cy="70" rx="4" ry="5" fill="${INK}"/>` : mood === 'aie' ? line('M43 72q7-5 14 0') : mood === 'content' ? line('M39 66q11 12 22-1') : line('M42 69q9 5 16-3')}`;
  if (d === 'legende')
    g = `<path d="M14 100q4-19 36-19t36 19z" fill="#1F5C62"/><path d="M41 76h18v10q-9 6-18 0z" fill="#4BAA99"/>
  <circle cx="50" cy="11" r="11" fill="#E6DCE4"/><path d="M19 60q-6-43 31-43t31 43q-6 8-10 4V44H29v20q-4 4-10-4z" fill="#E6DCE4"/>
  <path d="M27 42q3-15 23-15t23 15v18q0 24-23 24T27 60z" fill="${colour}"/><path d="M27 45q8-13 23-13t23 13q2-19-23-20-25 1-23 20z" fill="#E6DCE4"/>
  ${mood === 'oh' ? `<circle cx="39" cy="53" r="3.500" fill="${INK}"/><circle cx="61" cy="53" r="3.500" fill="${INK}"/>` : line('M32 53q7 5 13 0') + line('M55 53q7 5 13 0')}
  ${line('M31 45q6-4 12-1', 3)}${line('M69 45q-6-4-12-1', 3)}<path d="M32 61l4 2M68 61l-4 2M50 56v8" stroke="#3C8F81" stroke-width="2.500" stroke-linecap="round" fill="none"/>
  ${line(mood === 'content' ? 'M42 72q8 5 16 0' : mood === 'aie' ? 'M43 75q7-4 14 0' : 'M44 73h12', 3)}`;
  if (d === 'enigme')
    g = `<g transform="translate(0 5)"><path d="M12 100q4-19 38-19t38 19z" fill="#4D5A22"/><path d="M41 76h18v11q-9 6-18 0z" fill="#B7A85F"/><path d="M36 83l14 8 14-8 3 6-17 9-17-9z" fill="#B8432A"/>
  <circle cx="24" cy="56" r="6" fill="#B7A85F"/><circle cx="76" cy="56" r="6" fill="#B7A85F"/>
  <path d="M25 50q0-25 25-25t25 25v7q0 26-25 28-25-2-25-28z" fill="${colour}"/>
  <path d="M25 47q1-22 25-22t25 22q-25-10-50 0z" fill="#4D5A22"/><path d="M50 30q0-8 7-11 7-4 5-10-3-6-10-5-6 1-7 7" fill="none" stroke="#4D5A22" stroke-width="7" stroke-linecap="round"/>
  <circle cx="38" cy="56" r="6" fill="${PAPER}"/><circle cx="62" cy="55" r="10" fill="${PAPER}" stroke="${INK}" stroke-width="3"/><path d="M72 58q4 8 2 18" fill="none" stroke="${INK}" stroke-width="2"/>
  <circle cx="${mood === 'content' ? 40 : 38}" cy="${mood === 'aie' ? 58 : 56}" r="3.200" fill="${INK}"/><circle cx="${mood === 'content' ? 64 : 62}" cy="${mood === 'aie' ? 58 : 55}" r="4" fill="${INK}"/>
  ${mood === 'oh' ? line('M31 44q7-4 12 0', 3) : line('M31 47q7-3 13 1', 3)}
  ${mood === 'oh' ? `<ellipse cx="49" cy="74" rx="4" ry="4.500" fill="${INK}"/>` : mood === 'aie' ? line('M42 76q7-5 14 0', 3) : mood === 'content' ? line('M40 71q9 9 18 0', 3) : line('M43 74q7 2 12-3', 3)}</g>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${g}</svg>`;
}

/** Lines of character, rare and always alone (see voix.ts). First pair of each list: the culture review's annex. */
export type LineKind = 'start' | 'capture' | 'steal' | 'burned' | 'lost' | 'won';
const LINES: Record<Drawing, Record<Lang, Record<LineKind, string[]>>> = {
  nuage: {
    fr: { start: ['On joue à quoi, déjà ?', 'Je pose où, moi ?', 'C’est joli, les cartes.'], capture: ['Tiens, ça marche !', 'C’est pour moi, ça ?'], steal: ['J’ai volé, là ?', 'Oups. Je garde.'], burned: ['Hé, j’étais là !', 'C’est parti où ?'], lost: ['Déjà fini ?', 'C’était bien quand même.'], won: ['J’ai gagné ? Moi ?', 'Pas fait exprès !'] },
    en: { start: ['What are we playing again?', 'Where do I put mine?', 'Pretty cards, aren’t they?'], capture: ['Oh, that works!', 'Is that mine?'], steal: ['Did I just steal?', 'Oops. Keeping it.'], burned: ['Hey, I was there!', 'Where did it go?'], lost: ['Is it over?', 'Still had fun.'], won: ['I won? Me?', 'Total accident!'] },
  },
  gourmand: {
    fr: { start: ['J’ai une petite faim.', 'On grignote une partie ?', 'Elle sent bon, cette table.'], capture: ['Miam.', 'Encore une bouchée !'], steal: ['Je goûte, c’est tout.', 'Ça allait refroidir.'], burned: ['Mon assiette !', 'J’avais pas fini !'], lost: ['J’ai encore faim.', 'Qui a tout mangé ?'], won: ['Quel festin !', 'Je me ressers.'] },
    en: { start: ['Getting a bit hungry.', 'Fancy a bite of a game?', 'This table smells good.'], capture: ['Yum.', 'One more bite!'], steal: ['Just a taste.', 'It was getting cold.'], burned: ['My plate!', 'I wasn’t done!'], lost: ['Still hungry.', 'Who ate it all?'], won: ['What a feast!', 'Seconds, please!'] },
  },
  virgule: {
    fr: { start: ['Quarante cartes. Vérifié.', 'Lunettes propres. On y va.', 'Dix chacun. Le compte y est.'], capture: ['Tout est rangé.', 'C’est noté.'], steal: ['Petite correction.', 'Je range ça ici.'], burned: ['Ce n’était pas prévu.', 'Je refais mes comptes.'], lost: ['Vérifié. C’est juste.', 'Erreur de calcul.'], won: ['Point final.', 'Le compte y est.'] },
    en: { start: ['Forty cards. I counted.', 'Glasses clean. Let’s go.', 'Ten each. That adds up.'], capture: ['That adds up.', 'Noted.'], steal: ['Minor correction.', 'Filing that here.'], burned: ['Not in my notes.', 'Back to my sums.'], lost: ['Checked. It’s right.', 'I miscounted.'], won: ['That settles it.', 'Checked it twice.'] },
  },
  malice: {
    fr: { start: ['Installe-toi. À ton aise.', 'Prends ton temps. Ou pas.', 'Surveille bien ton tas.'], capture: ['Trop facile.', 'Comme c’est gentil.'], steal: ['Ni vu ni connu.', 'Fallait surveiller.'], burned: ['Joli. Pour cette fois.', 'Je m’en souviendrai.'], lost: ['On remet ça ?', 'Ça n’arrivera pas deux fois.'], won: ['Sans forcer.', 'Je m’y attendais.'] },
    en: { start: ['Do sit down. Get comfy.', 'Take your time. Or don’t.', 'Do watch your pile.'], capture: ['Too easy.', 'How very kind.'], steal: ['Nobody saw that.', 'Should’ve watched it.'], burned: ['Nice. I’ll allow it, once.', 'I’ll remember that.'], lost: ['Go again?', 'Won’t happen twice.'], won: ['Didn’t even try.', 'Saw that coming.'] },
  },
  legende: {
    fr: { start: ['Encore une ? Avec plaisir.', 'Je connais cette table.', 'Voyons ce que tu tentes.'], capture: ['Voilà.', 'Déjà vu.'], steal: ['Un classique.', 'Un tas, ça se garde.'], burned: ['Ah. Joli.', 'Ça faisait longtemps.'], lost: ['On apprend toujours.', 'Bien joué.'], won: ['Encore une.', 'Belle partie.'] },
    en: { start: ['Another one? Gladly.', 'I know this table.', 'Let’s see what you try.'], capture: ['There.', 'Seen it before.'], steal: ['An old favourite.', 'Piles need guarding.'], burned: ['Ah. Nice one.', 'It’s been a while.'], lost: ['Always learning.', 'Well played.'], won: ['Another one.', 'Good game.'] },
  },
  enigme: {
    fr: { start: ['Devine ce que j’ai en main.', 'Tout a un sens. Cherche.', 'Je vois plusieurs fins.'], capture: ['C’était écrit.', 'Un indice de plus.'], steal: ['Ta carte ? Quelle carte ?', 'Rien ne se perd.'], burned: ['Ça, je ne l’ai pas vu.', 'Intéressant.'], lost: ['Tu as trouvé la réponse.', 'Une fin que j’ignorais.'], won: ['Tu donnes ta langue ?', 'La solution était là.'] },
    en: { start: ['Guess what I’m holding.', 'It all means something.', 'I can see several endings.'], capture: ['It was written.', 'One more clue.'], steal: ['Your card? What card?', 'Nothing is ever lost.'], burned: ['I didn’t see that one.', 'Interesting.'], lost: ['You found the answer.', 'An ending I had missed.'], won: ['Do you give up?', 'The answer was right there.'] },
  },
};

export const linesOf = (level: string, lang: Lang, kind: LineKind): string[] => LINES[personaOf(level).drawing][lang][kind];
