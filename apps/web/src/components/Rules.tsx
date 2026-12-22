import { useI18n, type Lang } from '../i18n.ts';

// Plain-language rules, written from the project's rules document (R1 to R19, Khasino preset)
// and the project rules Alex set on 2026-12-21.
const RULES: Record<Lang, { title: string; items: string[] }[]> = {
  en: [
    {
      title: 'The deal',
      items: [
        'Cards from ace (1) to 10 in four suits: 40 cards. An ace counts 1, every other card its number.',
        'Each player gets 10 cards and the table starts empty. When both hands are empty, the last 20 cards are dealt, 10 each, onto the same table.',
        'Each turn you play exactly one card from your hand.',
      ],
    },
    {
      title: 'Capture',
      items: [
        'A card takes the loose cards of the same value, any groups of loose cards that add up to its value, and the build of its value, whoever owns it. A 9 takes a 9, 5 + 4 and 6 + 2 + 1 in one go.',
        'A capture must take everything it can. A card that could capture may not be laid on the table.',
        'Captured cards go on your pile, lowest card on top. Only the top card of each pile can be seen.',
      ],
    },
    {
      title: 'Builds',
      items: [
        'A build is a pile of table cards announced as one value from 2 to 10, to be captured later as a unit. Play a card onto table cards and announce the total: a 3 on a 5 builds 8.',
        'You must hold a card of the build’s value, and keep one until you capture it. Each player owns at most one build, and two builds never share a value.',
        'You may also lay a card on its own and announce “I’m building 9”, as long as you keep another 9. That card is then your build: you can add groups and stolen cards to it on later turns. Laid without announcing, it is just a card on the table.',
        'Add another group of the same value to your build and it becomes locked: 5 + 3 next to a loose 8 makes “eights”. A locked build’s value never changes.',
        'You can never change the value of your own build. An opponent can raise your single (unlocked) build with one card from hand, up to 10, and it becomes theirs. They may add your pile’s top card to that raise (your 7 + their 2 + your stolen ace = 10), and table cards making the new value join it, which locks it.',
        'A build never joins a sum, and is never split.',
      ],
    },
    {
      title: 'Stealing from a pile',
      items: [
        'Only the top card of your opponent’s pile shows, and it can be stolen, but never on its own and never just to dig into the pile.',
        'Captured cards keep their order on your pile: a build stays as it was built (5, 3, 6, 2), and the card you captured with ends on top.',
        'A stolen card must be used at once: it joins a build you already own, it raises with your card an opponent’s build you take over, or it goes into a capture that has a base: a card or build of the capturing value already on the table (your 9 takes the 9 on the table + a 4 + the stolen 5).',
        'If the stolen card is combined with a table or hand card, the card beneath it is uncovered and can be stolen in the same turn under the same conditions. A stolen card used alone uncovers nothing.',
        'You cannot build and steal in the same turn when you create a build: a stolen card never goes into a new build. It can only grow a build you already own, or raise an opponent’s build you take over.',
      ],
    },
    {
      title: 'Laying a card',
      items: [
        'If your card cannot capture, you may lay it loose on the table.',
        'With two players, you may not lay a card during the first deal while you own a build.',
      ],
    },
    {
      title: 'End and scoring (11 points)',
      items: [
        'When all 40 cards are played, the last player to capture takes the cards left on the table.',
        'Most cards 2, most spades 2 (a tie gives 1 each), the 10♦ “mummy” 2, the 2♠ “spy two” 1, each ace 1. The higher score wins.',
        'Pagat table rules: any side with 5 or more spades scores 1 instead, and a pile top can also be captured directly.',
      ],
    },
    {
      title: 'Three or four players',
      items: [
        'Play goes anticlockwise: the next player sits on your right.',
        'Three players: 13 cards each and the last card face up on the table, one deal. Most cards and most spades do not score, so a game is worth 7 points.',
        'Four players: two teams, partners sitting opposite. 10 cards each, one deal. Partners’ piles count together: 11 points.',
        'You may steal from any opponent’s pile, even from several piles in the same turn, never from your partner’s. You can never change the value of your partner’s build, but you may add a group of its value to it (holding a card of that value), join a take-over to it, or capture it.',
      ],
    },
  ],
  fr: [
    {
      title: 'La donne',
      items: [
        'Les cartes de l’as (1) au 10 dans les quatre couleurs : 40 cartes. L’as vaut 1, les autres cartes leur chiffre.',
        'Chaque joueur reçoit 10 cartes, la table est vide au départ. Quand les deux mains sont vides, les 20 dernières cartes sont distribuées, 10 chacun, sur la même table.',
        'À chaque tour, tu joues exactement une carte de ta main.',
      ],
    },
    {
      title: 'Prendre',
      items: [
        'Une carte prend les cartes libres de même valeur, tous les groupes de cartes libres dont la somme fait sa valeur, et la construction de sa valeur, quel qu’en soit le propriétaire. Un 9 prend un 9, 5 + 4 et 6 + 2 + 1 d’un coup.',
        'Une prise doit tout prendre ce qu’elle peut. Une carte qui pourrait prendre ne peut pas être posée sur la table.',
        'Les cartes prises vont sur ton tas, la plus petite dessus. Seule la carte du dessus de chaque tas est visible.',
      ],
    },
    {
      title: 'Construire',
      items: [
        'Une construction est un paquet de cartes de la table annoncé comme une seule valeur de 2 à 10, à prendre plus tard d’un bloc. Pose une carte sur des cartes de la table et annonce le total : un 3 sur un 5 construit 8.',
        'Tu dois avoir en main une carte de la valeur de ta construction, et en garder une jusqu’à la prendre. Chaque joueur a au plus une construction, et deux constructions n’ont jamais la même valeur.',
        'Tu peux aussi poser une carte seule en annonçant « je construis 9 », si tu gardes un autre 9. Cette carte devient ta construction : aux tours suivants, tu peux y ajouter des groupes et des cartes volées. Posée sans annonce, c’est une simple carte sur la table.',
        'Ajoute un autre groupe de même valeur et ta construction est bloquée : 5 + 3 à côté d’un 8 libre fait « des huit ». La valeur d’une construction bloquée ne change plus.',
        'Tu ne peux jamais changer la valeur de ta propre construction. L’adversaire peut monter ta construction simple (non bloquée) avec une carte de sa main, jusqu’à 10, et elle devient la sienne. Il peut ajouter à cette montée la carte du dessus de ton tas (ton 7 + son 2 + ton as volé = 10), et des cartes de la table qui font la nouvelle valeur la rejoignent, ce qui la bloque.',
        'Une construction n’entre jamais dans une somme et ne se sépare jamais.',
      ],
    },
    {
      title: 'Voler dans un tas',
      items: [
        'Seule la carte du dessus du tas adverse est visible. Elle peut être volée, mais jamais seule et jamais pour creuser dans le tas.',
        'Les cartes prises gardent leur ordre dans ton tas : une construction reste comme elle a été faite (5, 3, 6, 2), et la carte avec laquelle tu as pris finit dessus.',
        'Une carte volée doit servir tout de suite : elle rejoint une construction que tu possèdes déjà, elle monte avec ta carte une construction adverse que tu reprends, ou elle entre dans une prise qui a une base : une carte ou une construction de la valeur qui prend, déjà sur le tapis (ton 9 prend le 9 du tapis + un 4 + le 5 volé).',
        'Si la carte volée est combinée avec une carte de la table ou de la main, la carte en dessous est découverte et peut être volée dans le même tour, aux mêmes conditions. Une carte volée utilisée seule ne découvre rien.',
        'Tu ne peux pas créer une construction et voler dans le même tour : une carte volée n’entre jamais dans une nouvelle construction. Elle peut seulement grossir une construction que tu possèdes déjà, ou monter une construction adverse que tu reprends.',
      ],
    },
    {
      title: 'Poser une carte',
      items: [
        'Si ta carte ne peut rien prendre, tu peux la poser libre sur la table.',
        'À deux joueurs, tu ne peux pas poser de carte pendant la première donne tant que tu possèdes une construction.',
      ],
    },
    {
      title: 'Fin et décompte (11 points)',
      items: [
        'Quand les 40 cartes sont jouées, le dernier joueur à avoir pris ramasse les cartes restées sur la table.',
        'Plus de cartes 2, plus de piques 2 (égalité : 1 chacun), le 10♦ « mummy » 2, le 2♠ « spy two » 1, chaque as 1. Le plus haut score gagne.',
        'Règles Pagat : chaque camp qui a 5 piques ou plus marque 1 à la place, et le dessus d’un tas peut aussi être pris directement.',
      ],
    },
    {
      title: 'À trois ou à quatre',
      items: [
        'On joue dans le sens inverse des aiguilles d’une montre : le joueur suivant est à ta droite.',
        'À trois : 13 cartes chacun et la dernière face visible sur le tapis, une seule donne. « Plus de cartes » et « plus de piques » ne comptent pas : une partie vaut 7 points.',
        'À quatre : deux équipes, les partenaires face à face. 10 cartes chacun, une seule donne. Les tas des partenaires comptent ensemble : 11 points.',
        'Tu peux voler dans le tas de n’importe quel adversaire, et même dans plusieurs tas pendant le même tour, jamais dans celui de ton partenaire. Tu ne peux jamais changer la valeur de la construction de ton partenaire, mais tu peux y ajouter un groupe de sa valeur (avec une carte de cette valeur en main), y joindre une reprise, ou la prendre.',
      ],
    },
  ],
};

const HOW: Record<Lang, string[]> = {
  en: [
    'Build your move step by step: drag a card from your hand onto a table card, a build or the opponent’s pile top, or tap the cards one after another. What you can still add lights up.',
    'When you steal the pile top, the card beneath appears and can be added in turn.',
    'Nothing is played until you press Confirm. Cancel (or Escape) starts the move again.',
  ],
  fr: [
    'Construis ton coup étape par étape : glisse une carte de ta main sur une carte de la table, une construction ou le dessus du tas adverse, ou touche les cartes l’une après l’autre. Ce que tu peux encore ajouter s’allume.',
    'Quand tu voles le dessus du tas, la carte d’en dessous apparaît et peut être ajoutée à son tour.',
    'Rien n’est joué avant d’appuyer sur Valider. Annuler (ou Échap) recommence le coup.',
  ],
};

export function Rules({ onBack }: { onBack: () => void }) {
  const { lang, t } = useI18n();
  return (
    <div className="page rules">
      <header className="topbar">
        <button type="button" className="ghost" onClick={onBack} aria-label={t.back}>
          ←
        </button>
        <h1>{t.rules}</h1>
        <span />
      </header>
      <section>
        <h2>{t.howToPlay}</h2>
        <ul>
          {HOW[lang].map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
      {RULES[lang].map((sec) => (
        <section key={sec.title}>
          <h2>{sec.title}</h2>
          <ul>
            {sec.items.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
