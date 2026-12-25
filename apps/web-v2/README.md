# Cassino 40, v2 interface

A new interface for the same game: the rules (`packages/engine`) and the computer players (`packages/bots`) are
shared with `apps/web`, which stays as it is. This version plays with two, three or four players,
you against the computers, with a computer partner across the table at four; or two people passing one
phone.

```
npm install                              # once, at the root
npm run dev -w @kassino/web-v2           # while working
npm run build -w @kassino/web-v2         # writes apps/web-v2/dist, which works from any folder
npx vitest run apps/web-v2               # tests
node apps/web-v2/essais/mise-en-page.mjs # layout at thirteen window sizes, and four with text at 130 % (build first): `- 360x560 papier vol,repos` for less
node apps/web-v2/essais/gestes.mjs       # drag, keyboard, resume, sheets, in a real browser (build first); STYLE=papier in front for another look
node apps/web-v2/essais/pages.mjs        # the pages and sheets around the game, ten sizes, both languages: `- 360x560 papier` for less
node apps/web-v2/essais/contrastes.mjs   # every word of those pages against the picture under it, three looks, three tables
```

The browser scripts need Playwright and its Chromium, which are not dependencies of this repository.

## Test helpers

Add these to the address. They can be combined.

| Address | What it does |
| --- | --- |
| `?position=<name>` | Opens the game on a prepared table. Nothing is saved or counted. |
| `?vitesse=4` | Plays every animation and wait 4 times faster (0.25 to 20). |
| `?graine=123` | Deals the same cards at every new game, and the computer answers the same way. |
| `?joueurs=3` | Sets the number of players: 2, 3 or 4. Works with `?graine`. |
| `?style=dimanche` | Opens in that look: `lampe`, `dimanche` or `papier`. Kept too. |
| `?table=vert` | Opens on that table: `grenadine`, `vert` or `ancienne`. It is kept, like a choice made on the home screen. |

Positions:

| Name | Table |
| --- | --- |
| `repos` | Your turn: a build of 7 against you, three loose cards, ten cards in hand |
| `vol` | 9♦ takes 9♠, and the top of the computer's pile could join |
| `refus` | A step that is not allowed, with its reason |
| `deux-coups` | The same cards make two moves: two buttons |
| `trois-coups` | The same cards make three moves: three buttons |
| `reprise-subie` | The computer takes your build of 9 and steals from your pile |
| `grandes-constructions` | A build of eleven cards and one of seven, summed up |
| `derniere-carte` | One card each: last capture, the table picked up, the score |
| `reprise-montee` | The computer takes over your build of 7 |
| `trois-joueurs` | Three players: a build on each side against you |
| `trois-pagat` | Three players with the Pagat rules, where spades score too |
| `quatre-joueurs` | Four players: your partner's build and a locked one against you |
| `quatre-constructions` | Four players: every place taken, two builds summed up |
| `table-pleine` | Four players, the fullest board: eight loose cards and four builds |
| `cinquieme-carte`, `sixieme-carte` | With two players, then with four: the row is full, the card to lay waits on your own row |
| `perte-double` | Four players: a card is stolen from you, then your build is taken, in the same round |
| `pertes-et-points` | Four players: losses next to builds that stand, and many scoring cards won |
| `vols-en-chaine` | 9♦ takes 9♠ and three cards of the same pile |
| `vols-subis` | The computer steals three cards of your pile in one turn |
| `vols-a-trois` | Three players: the tops of two piles stolen together, then the cards beneath |
| `passage` | Two people on one phone: the screen between two turns |
| `main-13` | Three players: a full hand of 13 cards |

## Layout of the code

| Path | Role |
| --- | --- |
| `src/jeu/tour.ts` | The turn being composed. The engine's list of legal moves is the only source of truth. |
| `src/jeu/partie.ts` | One game: deal, moves, saving, what is drawn where |
| `src/jeu/convives.ts` | Who sits where: places, names and colours around the table, the partner |
| `src/jeu/regles.ts` | What the rules in use allow, asked to the engine: the refusals and the Rules sheet read it |
| `src/jeu/plan.ts` | Every place on screen, from the size of the window and the number of players |
| `src/styles/` | The three looks, one folder each, loaded on demand: see `STYLES.md` |
| `src/css/` | The style sheets common to the three looks, one per zone |
| `src/jeu/scene.ts` | Moves told beat by beat; one clock for every wait and animation |
| `src/jeu/retour.ts` | What Escape and the phone's back button close |
| `src/jeu/reseau.ts` | The networks of the strongest levels: how far their download is, and waiting for them |
| `src/ecrans.ts` | The game and its result, in a second script loaded right after the home screen |
| `src/jeu/ajuster.ts` | Labels that get smaller when they do not fit: `data-ajuste` on the element (the same name on several: they shrink together), `data-pousse` when it may take a second line; never under 14 px on the glass |
| `src/jeu/tables.ts`, `src/composants/Tapis.tsx` | The three tables, and the pickers of a table and of a look; contrasts are measured in `test/couleurs.test.ts` |
| `src/composants/Partie.tsx` | The game screen: `Fond` (room and table), `Sieges` (people, cases, traces), `Haut` (scores, menu, lamp), `Table` (the play area), `Main`, `Phrase` |
| `src/composants/Duo.tsx` | Two people on one phone: no hand is on the page before "It's me" |
| `src/composants/Dire.tsx` | The button that talks, and the sheet of messages it opens |
| `src/composants/Page.tsx` | What the pages around the game share: their width, the small table with its people, tabs, switches, the two buttons |
| `src/composants/Panneaux.tsx`, `Fin.tsx`, `Accueil.tsx` | The sheets, the result, the home screen |
| `src/jeu/glisser.ts`, `son.ts`, `voix.ts`, `personnages.ts` | Dragging, sounds, table talk, characters |
| `src/jeu/positions.ts` | The prepared tables above |
| `src/textes.ts` | Every word, French and English. A sentence is a list, longest first: the first that fits is shown. |
| `src/composants/` | React components |

Settings, one game in progress for each way of playing (`partie.2`, `.3`, `.4`, `.ici`) and the results are kept in the browser under `cassino40.v2.`, apart from the first
version's. The page makes no request to another site.

`tour.ts` and the texts reuse `apps/web/src/game/describe.ts`, `talk.ts` and `ai.ts`: a change there reaches both versions.

## Loading

`index.html` shows the name and a moving bar until the first script is there (about 123 KB compressed); `src/ecrans.ts` follows
(18 KB). The build writes `dist/reseaux.json`: the script and the size of each network. The home screen reads it to show how much of a
strong level has arrived. Where a host refuses that file, the level loads all the same, without a percentage.

A window lower than the game, such as a browser enlarged to 175 or 200 %, scrolls. Only a phone lying down is asked to turn.

## Typefaces

Each look brings its own, under the SIL Open Font License 1.1, in its folder; the licences are in `public`.
