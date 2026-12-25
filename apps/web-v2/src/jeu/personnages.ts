// The opponents, one per level: who they are and how they talk. Each look draws them (src/styles/*/bustes.ts), in skins
// that are deliberately unreal. A level this file does not know still gets a seat (see personaOf).
import type { Lang } from '../textes.ts';

export type Mood = '' | 'oh' | 'aie' | 'content';
export type Drawing = 'nuage' | 'gourmand' | 'virgule' | 'malice' | 'legende' | 'enigme';

export interface Persona {
  /** The name of their drawing, and of their colours, in every look (src/styles). */
  drawing: Drawing;
  name: Record<Lang, string>;
  /** The two others who play at this level, and at no other: see guestsAt in convives.ts. Never the name of a suit or of a card. */
  others: Record<Lang, [string, string]>;
  /** The level, written next to the name. */
  level: Record<Lang, string>;
  /** The same, where six levels stand side by side. */
  short?: Record<Lang, string>;
  about: Record<Lang, string>;
}

const PERSONAS: Record<string, Persona> = {
  rookie: {
    drawing: 'nuage',
    name: { fr: 'Nuage', en: 'Cloudy' },
    others: { fr: ['Brume', 'Flocon'], en: ['Misty', 'Drizzle'] },
    level: { fr: 'Débutant', en: 'Rookie' },
    about: { fr: 'Rate des sommes, ne construit pas, vole très rarement.', en: 'Misses sums, never builds, very rarely steals.' },
  },
  casual: {
    drawing: 'gourmand',
    name: { fr: 'Gourmand', en: 'Munch' },
    others: { fr: ['Miette', 'Tartine'], en: ['Nibble', 'Muffin'] },
    level: { fr: 'Détendu', en: 'Casual' },
    about: { fr: 'Prend la plus belle prise du moment. Ne construit pas.', en: 'Grabs the best capture of the moment. Never builds.' },
  },
  regular: {
    drawing: 'virgule',
    name: { fr: 'Virgule', en: 'Digit' },
    others: { fr: ['Tiret', 'Crayon'], en: ['Dash', 'Pencil'] },
    level: { fr: 'Habitué', en: 'Regular' },
    about: { fr: 'Pèse ses constructions et prévoit ta réponse.', en: 'Weighs each build and plans for your reply.' },
  },
  sharp: {
    drawing: 'malice',
    name: { fr: 'Malice', en: 'Mischief' },
    others: { fr: ['Ruse', 'Filou'], en: ['Rascal', 'Caper'] },
    level: { fr: 'Redoutable', en: 'Sharp' },
    about: { fr: 'Imagine de nombreuses donnes avant chaque coup.', en: 'Plays out many deals before each move.' },
  },
  master: {
    drawing: 'legende',
    name: { fr: 'Légende', en: 'Legend' },
    others: { fr: ['Mythe', 'Saga'], en: ['Myth', 'Saga'] },
    level: { fr: 'Maître', en: 'Master' },
    about: { fr: 'A appris sur un très grand nombre de parties.', en: 'Learned from a very large number of games.' },
  },
  deep: {
    drawing: 'enigme',
    name: { fr: 'Énigme', en: 'Riddle' },
    others: { fr: ['Mystère', 'Rébus'], en: ['Mystery', 'Puzzle'] },
    level: { fr: 'Expérimental', en: 'Experimental' },
    short: { fr: 'Essai', en: 'Trial' },
    about: { fr: 'Voit plus loin que Maître. À l’essai, plus lent.', en: 'Looks further ahead than Master. Still being tested, a bit slower.' },
  },
};

/** Whatever levels the bots' package lists, each one gets a persona. */
export function personaOf(level: string): Persona {
  return PERSONAS[level] ?? { ...PERSONAS.deep, name: { fr: level, en: level }, others: { fr: [`${level} 2`, `${level} 3`], en: [`${level} 2`, `${level} 3`] }, level: { fr: level, en: level }, about: { fr: 'Un nouveau niveau, à l’essai.', en: 'A new level, still being tested.' } };
}

/** The three who play at a level, always the same ones. */
export function peopleOf(level: string): Record<Lang, string>[] {
  const { name, others } = personaOf(level);
  return [name, ...[0, 1].map((i) => ({ fr: others.fr[i], en: others.en[i] }))];
}

/** Lines of character, rare and always alone (see voix.ts). First pair of each list: the culture review's annex. */
export type LineKind = 'start' | 'capture' | 'steal' | 'burned' | 'lost' | 'won';
const LINES: Record<Drawing, Record<Lang, Record<LineKind, string[]>>> = {
  nuage: {
    fr: { start: ['On joue à quoi, déjà ?', 'Je pose où, moi ?', 'C’est joli, les cartes.'], capture: ['Tiens, ça marche !', 'C’est pour moi, ça ?'], steal: ['J’ai volé, là ?', 'Oups. Je garde.'], burned: ['Hé, j’étais là !', 'C’est parti où ?'], lost: ['Déjà fini ?', 'C’était bien quand même.'], won: ['J’ai gagné ? Moi ?', 'Pas fait exprès !'] },
    en: { start: ['What are we playing again?', 'Where do I put mine?', 'Pretty cards, aren’t they?'], capture: ['Oh, that works!', 'Is that mine?'], steal: ['Did I just steal?', 'Oops. Keeping it.'], burned: ['Hey, I was there!', 'Where did it go?'], lost: ['Is it over?', 'Still had fun.'], won: ['I won? Me?', 'Pure fluke!'] },
  },
  gourmand: {
    fr: { start: ['J’ai une petite faim.', 'On grignote une partie ?', 'Elle sent bon, cette table.'], capture: ['Miam.', 'Encore une bouchée !'], steal: ['Je goûte, c’est tout.', 'Ça allait refroidir.'], burned: ['Mon assiette !', 'J’avais pas fini !'], lost: ['J’ai encore faim.', 'Qui a tout mangé ?'], won: ['Quel festin !', 'Je me ressers.'] },
    en: { start: ['Getting a bit hungry.', 'Time for a quick bite?', 'This table smells good.'], capture: ['Yum.', 'One more bite!'], steal: ['Just a taste.', 'It was getting cold.'], burned: ['My plate!', 'I wasn’t done!'], lost: ['Still hungry.', 'Who ate it all?'], won: ['What a feast!', 'Seconds, please!'] },
  },
  virgule: {
    fr: { start: ['Quarante cartes. Vérifié.', 'Lunettes propres. On y va.', 'Cartes bien alignées.'], capture: ['Tout est rangé.', 'C’est noté.'], steal: ['Petite correction.', 'Je range ça ici.'], burned: ['Ce n’était pas prévu.', 'Je refais mes comptes.'], lost: ['Vérifié. C’est juste.', 'Erreur de calcul.'], won: ['Point final.', 'Le compte y est.'] },
    en: { start: ['Forty cards. I counted.', 'Glasses clean. Let’s go.', 'Cards all lined up.'], capture: ['That adds up.', 'Noted.'], steal: ['Minor correction.', 'Filing that here.'], burned: ['Not in my notes.', 'Back to my sums.'], lost: ['Checked. It’s right.', 'I miscounted.'], won: ['That settles it.', 'Checked it twice.'] },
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
    fr: { start: ['Devine ce que j’ai en main.', 'Tout a un sens. Cherche.', 'Je vois plusieurs fins.'], capture: ['C’était écrit.', 'Un indice de plus.'], steal: ['Quelle carte ?', 'Rien ne se perd.'], burned: ['Je ne l’avais pas vu venir.', 'Intéressant.'], lost: ['La réponse était ailleurs.', 'Une fin que j’ignorais.'], won: ['Langue au chat ?', 'La solution était là.'] },
    en: { start: ['Guess what I’m holding.', 'It all means something.', 'I can see several endings.'], capture: ['It was on the cards.', 'One more clue.'], steal: ['What card?', 'Nothing is ever lost.'], burned: ['Didn’t see that coming.', 'Interesting.'], lost: ['The answer was elsewhere.', 'An ending I had missed.'], won: ['Do you give up?', 'The answer was right there.'] },
  },
};

/** What each one answers to the words of the bubble: two answers, given in turn. None supposes that a move was just played. */
export type ReplyKind = 'hello' | 'wellPlayed' | 'haibo' | 'eish' | 'ebanah' | 'hurry' | 'hurryYou';
const REPLIES: Record<Drawing, Record<Lang, Record<ReplyKind, [string, string]>>> = {
  nuage: {
    fr: { hello: ['Oh, salut !', 'Salut, toi !'], wellPlayed: ['C’est vrai ?', 'Merci, je crois.'], haibo: ['Quoi, quoi ?', 'J’ai fait un truc ?'], eish: ['Ça va aller.', 'Moi aussi, eish.'], ebanah: ['C’était pas moi !', 'Oh là là !'], hurry: ['Attends, je réfléchis.', 'C’est à moi ? Ah oui.'], hurryYou: ['C’est pas à toi ?', 'Je crois que c’est toi.'] },
    en: { hello: ['Oh, hello!', 'Hi, you!'], wellPlayed: ['Really?', 'Thanks, I think.'], haibo: ['What, what?', 'Did I do something?'], eish: ['It’ll be fine.', 'Eish, me too.'], ebanah: ['Wasn’t me!', 'Oh dear, oh dear!'], hurry: ['Wait, I’m thinking.', 'My turn? Oh, right.'], hurryYou: ['Isn’t it your turn?', 'I think it’s you.'] },
  },
  gourmand: {
    fr: { hello: ['Salut ! T’as mangé ?', 'Salut ! On s’installe ?'], wellPlayed: ['Un délice, hein ?', 'Je me suis régalé.'], haibo: ['J’ai rien mangé !', 'Quoi ? C’est permis.'], eish: ['Eish, un creux.', 'Prends un biscuit.'], ebanah: ['Pas touche à mon plat !', 'C’était pas moi !'], hurry: ['Je mâche, une seconde.', 'Ça mijote, patience.'], hurryYou: ['C’est à toi, ça refroidit !', 'À toi de te servir !'] },
    en: { hello: ['Hi! Have you eaten?', 'Hello! Pull up a chair.'], wellPlayed: ['Tasty, right?', 'I enjoyed that.'], haibo: ['I ate nothing!', 'What? It’s allowed.'], eish: ['Eish, I’m peckish.', 'Have a biscuit.'], ebanah: ['Hands off my plate!', 'Wasn’t me!'], hurry: ['Still chewing, one second.', 'It’s simmering. Patience.'], hurryYou: ['Your turn, it’s getting cold!', 'Help yourself, your turn!'] },
  },
  virgule: {
    fr: { hello: ['Bonjour. Tout est prêt.', 'Salut. Cartes comptées.'], wellPlayed: ['Merci, c’était calculé.', 'Sharp sharp !'], haibo: ['C’est dans les règles.', 'Vérifie, c’est permis.'], eish: ['Eish, je sais.', 'Ça arrive une fois sur deux.'], ebanah: ['Je n’ai rien fait !', 'Je note la plainte.'], hurry: ['Du calme, je compte.', 'Encore une addition.'], hurryYou: ['C’est à toi, je crois.', 'D’après mes notes, à toi.'] },
    en: { hello: ['Hello. All set.', 'Hi. Cards counted.'], wellPlayed: ['Thanks, it was planned.', 'Sharp sharp!'], haibo: ['It’s in the rules.', 'Check it, it’s allowed.'], eish: ['Eish, I know.', 'Happens one time in two.'], ebanah: ['Wasn’t me!', 'Complaint noted.'], hurry: ['Easy, I’m counting.', 'One more sum.'], hurryYou: ['It’s your turn, I believe.', 'My notes say it’s you.'] },
  },
  malice: {
    fr: { hello: ['Tiens, te voilà.', 'Salut. Tu vas aimer.'], wellPlayed: ['Trop aimable.', 'Je sais, merci.'], haibo: ['Quoi ? C’est permis.', 'Moi ? Jamais.'], eish: ['Pauvre de toi.', 'Eish, dur dur.'], ebanah: ['Je n’ai rien fait !', 'Prouve-le.'], hurry: ['Je savoure.', 'On est pressé ?'], hurryYou: ['Mais c’est à toi !', 'On t’attend, tu sais.'] },
    en: { hello: ['Ah, there you are.', 'Hi. You’ll like this.'], wellPlayed: ['Too kind.', 'I know, thanks.'], haibo: ['What? It’s allowed.', 'Me? Never.'], eish: ['Poor you.', 'Eish, tough one.'], ebanah: ['Wasn’t me!', 'Prove it.'], hurry: ['I’m enjoying this.', 'In a hurry, are we?'], hurryYou: ['But it’s your turn!', 'We’re waiting, you know.'] },
  },
  legende: {
    fr: { hello: ['Bienvenue à la table.', 'Salut, ça fait plaisir.'], wellPlayed: ['C’est gentil.', 'Merci, vraiment.'], haibo: ['On voit de tout, ici.', 'C’est permis, tu sais.'], eish: ['Ça passe, tu verras.', 'Eish, j’ai connu pire.'], ebanah: ['Du calme, du calme.', 'Quelle voix !'], hurry: ['Tout vient à point.', 'Je prends mon temps.'], hurryYou: ['Quand tu veux, c’est à toi.', 'À toi. Sans te presser.'] },
    en: { hello: ['Welcome to the table.', 'Hi, good to see you.'], wellPlayed: ['That’s kind.', 'Thank you, truly.'], haibo: ['You see it all here.', 'It’s allowed, you know.'], eish: ['It passes, you’ll see.', 'Eish, I’ve seen worse.'], ebanah: ['Easy now, easy.', 'What a voice!'], hurry: ['All in good time.', 'I’m taking my time.'], hurryYou: ['Whenever you like, your turn.', 'Your turn. No rush.'] },
  },
  enigme: {
    fr: { hello: ['Je t’attendais.', 'Salut. Ou au revoir ?'], wellPlayed: ['Tu as compris, alors.', 'Un détail parmi d’autres.'], haibo: ['Tout s’explique.', 'Étrange, non ?'], eish: ['Tout a une fin.', 'Cherche encore.'], ebanah: ['Qui donc ? Pas moi.', 'Le mystère demeure.'], hurry: ['La réponse approche.', 'Je vois plus loin.'], hurryYou: ['La question est pour toi.', 'À toi de répondre.'] },
    en: { hello: ['I was expecting you.', 'Hello. Or goodbye?'], wellPlayed: ['So you understood.', 'One detail among many.'], haibo: ['There’s a reason for it.', 'Strange, isn’t it?'], eish: ['Everything has an end.', 'Keep looking.'], ebanah: ['Who? Not me.', 'The mystery remains.'], hurry: ['The answer is near.', 'I’m looking further.'], hurryYou: ['The question is yours.', 'Your turn to answer.'] },
  },
};
/** Whoever plays on the person's side never teases: the same kind words from any character. */
const PARTNER: Record<Lang, Record<ReplyKind, [string, string]>> = {
  fr: { hello: ['Salut, partenaire !', 'Salut ! À nous deux.'], wellPlayed: ['Merci, toi aussi !', 'On fait équipe !'], haibo: ['Eh oui !', 'Haïbo, comme tu dis.'], eish: ['Courage, on est deux.', 'On va se rattraper.'], ebanah: ['Rien n’est perdu.', 'On garde le cap.'], hurry: ['Je cherche pour nous deux.', 'Une seconde, j’y suis.'], hurryYou: ['À toi, prends ton temps.', 'C’est à toi. Je te suis.'] },
  en: { hello: ['Hello, partner!', 'Hi! Let’s do this.'], wellPlayed: ['Thanks, you too!', 'We’re a team!'], haibo: ['I know!', 'Haibo indeed.'], eish: ['Chin up, there’s two of us.', 'We’ll make it up.'], ebanah: ['Nothing is lost yet.', 'We keep going.'], hurry: ['Thinking for us both.', 'One second, nearly there.'], hurryYou: ['Your turn, no rush.', 'Over to you, partner.'] },
};
export const repliesOf = (level: string, lang: Lang, kind: ReplyKind, partner = false): [string, string] => (partner ? PARTNER : REPLIES[personaOf(level).drawing])[lang][kind];

export const linesOf = (level: string, lang: Lang, kind: LineKind): string[] => LINES[personaOf(level).drawing][lang][kind];
