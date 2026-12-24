# The three looks

One game, dressed three ways: **Sous la lampe** (`lampe`, the default), **Dimanche midi** (`dimanche`), **Théâtre de
papier** (`papier`). A look brings colours, materials and drawings, always under the same names. It never decides where
things lie, how large they are, when they move or what they say. Each look also dresses the three tables (`grenadine`,
`vert`, `ancienne`), which stay a separate choice.

## A look is a folder

`src/styles/<look>/`, downloaded only when it is chosen, typeface included. `src/styles/contrat.ts` is the contract:
the `Style` interface, with a comment on each drawing.

| File | What it holds |
| --- | --- |
| `index.ts` | `export default` of an object that fits `Style`; imports its two style sheets |
| `variables.css` | `@font-face`, then every `--variable`, under `[data-style='<look>']`; the two other tables change some of them |
| `matieres.css` | What each piece is made of: grounds, edges, shadows, letters. Every rule sits under `[data-style='<look>']` |
| `carte.ts`, `bustes.ts`, `construction.ts`, `etuis.ts`, `icones.ts`, `table.ts` | The drawings: functions that return a string of SVG or HTML |
| `*.woff2` | Its typeface; the licence goes in `public/OFL-<name>.txt` |

`dimanche` and `papier` are provisional copies of `lampe`: replace their files, keep the names.

## Rules

- **Same names.** Start from `lampe`: all its variables, all the classes of its `matieres.css`, all its drawings. A look may add its own; the common code never reads those.
- **No places, no sizes.** They come from `src/jeu/plan.ts` and `src/css/`. A drawing fills the frame it is given.
- **Colours of people** are classes: `de-<key>` sets `--c` (ground) and `--cb` (edge). Keys: `moi`, the six characters, `<character>-bis` and `-ter` when the same one sits twice.
- **Us or them** is a shape, not a colour: a smooth edge for our side, a scalloped one for theirs.
- **`--action` means only this**: possible, chosen, confirm, can take. A star is a point; a riveted plate is a build whose value is fixed; a tab is "can take, or be taken, now".
- **A loose card is always whole**, with the shape of a real one (84 x 118). Under 59 px wide on the glass it is drawn small: the class `menue` is on the card, for its marks, and on its `recto` (the drawing gets it as `cl`), with the size of the rank in `--rang`. The look writes `.recto.menue`: a larger rank and suit, the star in the free corner. `tassee`, on the cards of a tight row, only shortens the shadow.
- **Text has the colour of its ground**: `--sur-piece` and `--sur-piece-doux` on the room (`body` takes the first), `--papier` and `--doux` on the cloth, `--sur-etiquette` on `--etiquette`, `--encre` on paper and on the colour of a person.
- **Words in a place that cannot grow** (names, traces, counts, bubbles, prints) get their size from the game in `--corps`: `src/css/` applies it, a look only sets their weight and typeface.
- `foyer-moi` is the light that falls on the person; `bord-etui` the edge that sets a case off from the table under it.
- **Only `transform` and `opacity` move**, and nothing moves at rest. No `backdrop-filter`, no filter on something that moves.
- **A drawing never holds words from outside**, such as a name: the components write those.
- **SVG ids** start with the look's own prefix. `visages()` is put on the page once; medallions reuse it by `vis-<key>`.
- `<Dessin html>` puts a drawing on the page inside a `<span class="dessin">` that has no box. For a direct child, write `.valeur > .dessin > svg`, not `.valeur > svg`.
- `src/css/` holds what is common, and is written for the class names above. The pages around the game (home, result, sheets, two people) sit under `.page` and use the same variables.
- Text is 14 px at least, sizes in `px`, targets 48 px. Contrasts: 7:1 for a rank, 4.5:1 for words, 3:1 for shapes. On a gradient or something see-through, both bounds count.

## How it is loaded

`src/styles/charger.ts`. `chargerStyle(name)` fetches the folder and waits for the typeface, then puts `data-style` on the page and draws the
components again: the game and the move being prepared stay. When something is missing, the look in use stays and the app says so. Components
read `useStyle()`, the animations `styleCourant()`. The choice is kept in the settings; `?style=dimanche` opens on a look.

## To add one

1. Copy `src/styles/lampe` to `src/styles/<look>`; change `nom`, `polices`, the selectors and the SVG id prefix.
2. Add the name to `StyleNom` and `STYLES` in `contrat.ts`, its import in `charger.ts`, its picture in `vignettes.ts`, its name in `textes.ts` (`styles`).
3. `npx vitest run apps/web-v2/test/styles.test.ts apps/web-v2/test/couleurs.test.ts`: every drawing, every variable, every contrast on the three tables.
4. Build, then `node apps/web-v2/essais/mise-en-page.mjs`, and look at `?position=quatre-constructions&style=<look>` at 360x560, 390x844 and 1280x800.

## Who changes what, during the December 2026 redesign

| Files | Owner |
| --- | --- |
| `src/jeu/plan.ts`, `scene.ts`, `glisser.ts`; `Partie`, `Table`, `Haut`, `Sieges`, `Fond`; `src/css/partie.css`, `sieges.css`, `table.css`; `contrat.ts`, `charger.ts`; the two scripts in `essais/` | Développeur table |
| `Accueil`, `Fin`, `Panneaux`, `Duo`, `Dire`, `Phrase`, `Main`, `Tapis`, `dessins`; `src/css/base.css`, `cartes.css`, `main.css`, `phrase.css`, `dire.css`, `pages.css`; `vignettes.ts`; `src/styles/lampe/` | Développeur habillage |
| `src/styles/dimanche/`, `src/styles/papier/` | Développeur styles |

`src/textes.ts` is shared: add your words next to their screen, in both languages. To change the contract, ask the Développeur table first.
