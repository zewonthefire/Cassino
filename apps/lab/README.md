# Labo Kassino

Labo d'entraînement d'IA pour le **Casino sud-africain** (40 cartes, règles canoniques R1-R19), à 2 joueurs, et à 3 et 4 joueurs
pour le réseau de neurones.
Il contient le moteur de règles, cinq bots de niveaux différents (plus un bot à réseau de neurones, le niveau Maître du jeu), une arène multi-cœurs et un
entraînement par auto-apprentissage (les IA jouent des milliers de parties entre elles).

Les parties tournent sur le processeur (16 threads sur ce PC). La carte graphique (RX 9070 XT, ROCm 7.2.1 détecté)
ne sert qu'à l'entraînement du réseau de neurones, et elle est facultative (voir « Réseau de neurones »).

## Où est le code

Le labo fait partie du dépôt du jeu. Le moteur de règles est partagé avec le jeu web :
`packages/engine/src` (cards, rng, engine, plus `exhaustive.ts`, le générateur complet qui sert d'oracle),
et les bots dans `packages/bots/src` (bots, features). Ce dossier garde les outils du labo : arène, entraînement,
statistiques, workers. Les poids livrés avec le jeu sont copiés dans `packages/bots/weights/best.json`.

## Installation

Node.js 22.18 ou plus récent est nécessaire (Node 24 est installé dans `~/.local/node`).
Le lanceur `./kassino` le trouve tout seul. Aucune dépendance à l'exécution.

```bash
cd cassino/apps/lab      # dans le dépôt
./kassino help
```

Pour les tests et la vérification des types (une seule fois : `npm install` à la racine du dépôt, qui installe TypeScript) :

```bash
export PATH="$HOME/.local/node/bin:$PATH"   # pour cette session de terminal seulement
npm install                                 # à la racine du dépôt
node --test test/*.test.ts                  # 83 tests (ou `npm run test:lab` à la racine)
npx tsc --noEmit
```

## Les commandes

### 1. Arène : faire jouer les bots entre eux

```bash
./kassino arena --bots random,rookie,casual,regular --games 4000
./kassino arena --bots casual,regular,sharp --games 2000 --sharp-games 600
./kassino arena --bots regular,regular:weights=runs/run1/champion.json,casual --games 4000
./kassino arena --bots casual,regular --games 2000 --rules pagat --threads 8 --seed 7
```

Chaque paire de bots joue `--games` parties. Chaque donne est jouée **deux fois en échangeant les places**
(donnes miroir), pour que la chance des cartes s'annule. Par défaut, autant de threads que de cœurs.

**Lire le résultat :**

- `taux A` : part des parties gagnées par le bot A (une égalité compte pour ½).
- `IC 95 %` : intervalle de confiance. Si l'intervalle est entièrement au-dessus de 50 %, A est
  vraiment meilleur que B ; s'il contient 50 %, on ne peut pas conclure : il faut plus de parties.
- `écart pts` : écart moyen de points par partie (sur 11 points en khasino).
- `parties/s/cœur` : vitesse.
- Le **classement Elo** est calculé à partir de tous les résultats (moyenne 1500). 100 points d'écart
  ≈ 64 % de victoires, 200 points ≈ 76 %.
- Le détail est enregistré en JSON dans `results/`.

### 2. Regarder une partie

```bash
./kassino watch --bots regular,casual --seed 3
./kassino watch --bots sharp,regular --seed 12 --rules pagat
```

Affiche la table, les tas, la main du joueur et son coup, tour par tour, puis le décompte final.
(Le spectateur voit les deux mains ; les bots, eux, ne voient jamais les cartes cachées.)

### 3. Entraîner

```bash
./kassino train --name run1 --generations 40 --pop 16 --games 200
./kassino train --name run1 --generations 80 --resume        # continuer un run
./kassino train --name run2 --from zero --pop 32 --games 1000 # repartir de zéro, plus de parties
./kassino train --name run3 --from runs/run1/champion.json --rules pagat
```

L'entraînement règle les **poids du bot `regular`** (une note par critère : cartes prises, piques, points,
risque laissé à l'adversaire, etc.) par une stratégie d'évolution :

1. on tire `--pop` variantes des poids actuels ;
2. chacune joue `--games` parties (sur les mêmes donnes pour toutes) contre le champion, deux anciens
   champions et `casual` ;
3. les poids se déplacent vers le meilleur quart ;
4. **barrière** : les nouveaux poids affrontent le champion sur `--gate-games` parties (1000 par défaut)
   et ne deviennent champion que s'ils gagnent plus de 52 %.

Une ligne par génération : fitness (meilleure / moyenne), sigma (taille des essais, diminue quand ça
converge), résultat de la barrière, taux de victoire du champion contre les poids d'origine et contre `casual`.

**Ctrl+C** arrête proprement : la génération en cours est abandonnée, tout le reste est gardé, et
`--resume` reprend là où ça s'était arrêté.

**Où sont les poids entraînés :** `runs/<nom>/`

- `champion.json` : les meilleurs poids, à utiliser avec `regular:weights=runs/<nom>/champion.json`
  (ou `sharp:weights=...`) ;
- les meilleurs poids de cette session : `runs/best/champion.json` (= `runs/v3/champion.json`) ; une copie
  des champions est dans `weights/` (`weights/best.json`, `v1.json`, `v2.json`, `v3.json`, `nochain-best.json`) ;
- `gen-0001.json`, … : détail de chaque génération ;
- `log.csv` : une ligne par génération (pour faire des courbes) ;
- `state.json` : l'état pour `--resume`.

### 4. Duel : deux bots, intervalle par paire

```bash
./kassino duel --bots sharp:worlds=20,top=4,weights=best,regular:weights=best --pairs 2000
```

Les deux parties d'une donne miroir partagent leurs cartes : elles ne sont pas indépendantes. `duel` calcule donc
l'IC 95 % **par paire** (l'arène le calcule par partie). Chaque paire finie est ajoutée à un fichier
(`--out`, par défaut dans `runs/`) : relancer la même commande reprend un duel interrompu.

`--players 3` ou `--players 4` (seuls `duel`, `generate` et `train` les acceptent) :

| joueurs | parties par donne | qui joue | part normale | score d'une partie |
|---|---|---|---|---|
| 2 | 2, places échangées | a contre b | 50 % | 1, ½ si nul |
| 3 | 3, `a` à chacune des 3 places | a contre deux b | 33,3 % | 1 si premier seul, sinon partagé entre les premiers (½, ⅓) |
| 4 | 2, équipes échangées | deux a (partenaires) contre deux b | 50 % | 1, ½ si nul |

L'IC est toujours calculé par donne. À 3 joueurs, l'écart est celui de `a` avec la moyenne des deux autres.

### Statistiques

```bash
./kassino stats --bots regular:weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 200000
./kassino stats --bots sharp,sharp --games 2000
```

Victoires du 1er joueur, distribution des scores, qui gagne avec le plus de cartes / piques / le 10♦ /
le 2♠, constructions, reprises, vols, longueur des parties, nombre de coups légaux par tour.

### Banc d'essai

```bash
./kassino bench
```

## Réseau de neurones (carte graphique)

L'idée : `sharp` juge un coup en jouant la fin de partie au hasard, ce qui est lent et bruité. Le bot `neural`
remplace chaque fin de partie simulée par un petit réseau (440 entrées, 256, 256, 1) qui prédit directement
ce résultat (victoire ou défaite, plus 0,05 × l'écart).

- **1re donne** : pour 20 distributions possibles des cartes cachées, le réseau note la position après chacun
  des 4 meilleurs coups de `regular`.
- **2e donne** : la pioche est vide, donc les cartes cachées sont exactement la main adverse. Recherche
  alpha-bêta de quelques coups (`depth`, au plus `nodes` positions) avec le réseau aux feuilles, puis calcul exact à 8 cartes ou moins.

**3 et 4 joueurs** : le talon est vide dès le début, mais on ne sait pas qui a quelle carte. Le bot fait donc à tous les tours
comme en 1re donne : 20 répartitions possibles des mains cachées, une note du réseau par coup candidat. Le calcul exact ne
démarre que s'il ne reste qu'une autre main (la même condition que `sharp`).

Le bot ne reçoit, comme les autres, qu'une vue redistribuée ; un test vérifie que changer les vraies cartes
cachées ne change pas son coup.

### Installation (une fois)

Python 3.10 à 3.13. Sur le PC, installer d'abord PyTorch 2.9.1 en version ROCm (instructions d'AMD), puis :

```bash
pip install -r nn/requirements.txt          # torch 2.9.1, numpy 1.26.4
python nn/train.py --bench                  # vitesse du processeur, puis de la carte graphique
python -m unittest discover -s nn           # 11 tests
```

Une carte AMD s'appelle aussi `cuda` dans PyTorch : `--device auto` la prend si elle est visible.

### Un tour complet, dans tmux

```bash
tmux new -s nn
nn/iterate.sh --name r1 --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
# Ctrl+B puis D pour détacher ; tmux attach -t nn pour revenir
tail -f runs/nn/r1/log.txt
```

Le script génère les parties, entraîne, exporte, puis évalue contre `regular` et `sharp`. Après Ctrl+C, un kill ou une
coupure, **relancer exactement la même commande** : elle reprend à l'étape en cours. `PYTHON=/chemin/python` (ou
`--python`) choisit l'environnement Python ; `nn/iterate.sh --help` liste les options. Pour un tour suivant, jouer les parties
avec le nouveau bot : `--name r2 --bots neural:net=runs/nn/r1/train/net.json,weights=best,regular:weights=best`
(bien plus lent), en ajoutant si on veut les parties d'avant avec `--more-data runs/nn/r1/data`.

### Les six tours « Maître »

Un réseau par nombre de joueurs et par jeu de règles, soit six. À lancer l'un après l'autre :

```bash
nn/iterate.sh --name p2 --players 2 --rules pagat   --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
nn/iterate.sh --name p3 --players 3 --rules pagat   --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
nn/iterate.sh --name p4 --players 4 --rules pagat   --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
nn/iterate.sh --name d2 --players 2 --rules khasino --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
nn/iterate.sh --name d3 --players 3 --rules khasino --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
nn/iterate.sh --name d4 --players 4 --rules khasino --games 2000000 --epochs 6 --batch 8192 --pairs 2000 --regular-pairs 2000
```

Les réseaux r1 (2 joueurs) et k3 (3 joueurs) ont été entraînés en `khasino` avant la règle `declareBuild` du 22/12/2026 (annoncer une carte
posée seule comme construction). Ils sont refusés avec les règles d'aujourd'hui : d2 et d3 les remplacent. Les règles `pagat` n'ont pas changé.

Le nom du tour fixe les graines : garder ces noms. 2 millions de parties, comme r1, parce que la force monte encore nettement avec
le nombre de parties. Essais sur processeur en `khasino`, contre `sharp:worlds=20,top=4,weights=best` (IC 95 % par donne) :

| parties d'entraînement | 3 joueurs (part normale 33,3 %) | 4 joueurs |
|---|---|---|
| 40 000 | 26,3 % [23,0 – 29,5] | 43,8 % [39,3 – 48,2] |
| 300 000 | 34,2 % [31,0 – 37,3] | 55,0 % [51,5 – 58,5] |

Ces essais datent d'avant la règle du vol sur plusieurs tas dans le même tour (moteur 549236f). Les réseaux de 3 et 4 joueurs doivent être
entraînés avec cette règle, donc sur ce moteur ou un plus récent.

| cas | entrées du réseau | octets par position | positions par partie | disque pour 2 M de parties |
|---|---|---|---|---|
| 2 joueurs (p2, d2) | 440 | 76 | 39 | 5,9 Go |
| 3 joueurs (p3, d3) | 580 | 100 | 38 | 7,6 Go chacun |
| 4 joueurs (p4, d4) | 754 | 120 | 39 | 9,4 Go chacun |

Soit environ 46 Go pour les six. Le dossier `runs/nn/<nom>/data` peut être effacé une fois le tour terminé : le réseau est dans
`runs/nn/<nom>/train/net.json` et `net.bin`. Objectif de chaque réseau contre `sharp` (ligne `RÉSULTAT` de la fin du journal) :
au moins 55 % à 2 et 4 joueurs, au moins 38 % à 3 joueurs.

### Tout réentraîner après un changement de règle

```bash
./retrain.sh --tag 2                    # d2, d3, d4 et p4 (les autres : --modes "p2 p3") ; relancer la même commande pour reprendre
```

Pour chaque mode : les réglages de `regular`, le réseau entraîné sur des parties jouées par `best`, puis des duels contre les
versions d'avant. Le bilan est dans `runs/retrain-2/bilan.txt`. Avant de reprendre des réglages affinés dans le jeu
(`packages/bots/weights/regular-<mode>.json`), les essayer aussi contre `casual`, `sharp` et `best` : gagner contre la version
d'avant ne suffit pas.

### Graines et reprise

Les graines viennent du nom du tour : un nouveau nom donne de nouvelles donnes, pour les parties comme pour l'évaluation.
Ne pas choisir des réglages d'après la graine d'évaluation (`--eval-seed`) : essayer sur une autre graine avec `duel`.
Pendant un tour, ne pas changer le code (ni `git pull`) : la reprise serait refusée. Le lancer depuis un `git worktree` à part.

### Les étapes à la main

```bash
./kassino generate --out runs/nn/r1/data --games 100000          # reprend tout seul
python nn/train.py --data runs/nn/r1/data --out runs/nn/r1/train # reprend au dernier point de sauvegarde
./kassino duel --bots neural:net=runs/nn/r1/train/net.json,weights=best,sharp:worlds=20,top=4,weights=best --pairs 1000
```

Pour 3 ou 4 joueurs, ajouter `--players` aux trois commandes, et `--rules` à la première et à la dernière.

- `generate` écrit des fichiers `shard-*.bin` (76 octets par position et 39 positions par partie à 2 joueurs, 1 coup au hasard
  sur 10, réglable avec `--eps`) et `manifest.json` (commit, joueurs, règles, bots, version de l'encodage). Le contenu ne dépend que des
  réglages : une reprise donne les mêmes fichiers. Si le code ou un réglage a changé, elle est refusée.
- `train.py` sépare **par partie** : 5 % pour choisir le meilleur point de sauvegarde, 5 % pour le bilan final. Il compare
  le réseau au meilleur modèle linéaire sur les mêmes entrées, avec un IC par partie. Résultat dans `train/` :
  `net.json` + `net.bin`, `linear.json` + `linear.bin` (utilisable aussi avec `neural:net=`), `metrics.json`, `checkpoint.pt`.
- À 2 joueurs, chaque position est vue d'une place tirée au hasard. À 3 et 4 joueurs, elle est vue du joueur qui vient de jouer, la
  seule vue dont le bot se sert : à taille égale (40 000 parties), l'erreur sur ces positions baisse de 0,011 ± 0,002 (3 joueurs) et
  0,020 ± 0,002 (4 joueurs).
- `look=N` fait imaginer N coups de plus pendant que des cartes sont cachées : dans chaque répartition tirée au sort, les 3 meilleurs coups
  candidats sont suivis des réponses que le réseau préfère pour chaque joueur, parmi 3, puis le réseau juge la position. À 3 et 4 joueurs, N
  est un multiple du nombre de joueurs.
- `tree=N` remplace `depth` et `nodes` pour la deuxième donne à 2 joueurs, où tout est connu : la recherche garde son arbre d'une
  profondeur à l'autre et s'arrête après N positions jugées par le réseau.
- Le niveau expérimental du jeu combine ces deux options (réglages dans `packages/bots/src/master.ts`).
- La cible est « victoire ou défaite, plus 0,05 × l'écart avec le meilleur des autres camps ». À 3 joueurs, elle vaut plus de 1 pour le
  premier seul, 0 pour les premiers à égalité, moins de −1 pour les autres : la maximiser revient à viser la première place.
- Le réseau est refusé au chargement ou au lancement si le nombre de joueurs, l'encodage ou une règle diffère (même si le nom `khasino` est resté le même), ou si le calcul en TypeScript
  ne redonne pas les sorties de PyTorch sur les 16 positions témoins du manifeste.
- Les encodages sont dans `packages/bots/src/encoding.ts` : version 1 à 2 joueurs, version 2 à 3 et 4 joueurs, où les places sont
  comptées à partir de soi (moi, suivant, partenaire, précédent). Modifier l'un = augmenter sa version, puis refaire
  le petit réseau des tests qui va avec (`nn/make_fixture.py`).

## Les bots

| bot | niveau | comment il joue |
|---|---|---|
| `random` | nul | un coup légal au hasard |
| `rookie` | débutant | prend les cartes de même valeur et les constructions ; voit une somme de 2 cartes une fois sur deux, les sommes plus longues 1 fois sur 10 ; ne construit jamais ; défausse au hasard |
| `casual` | moyen | prend ce qui rapporte le plus tout de suite, sinon défausse sa carte la moins utile ; ne construit jamais |
| `regular` | bon | note chaque coup avec des poids (entraînables) : gains, vols, constructions, menace laissée à l'adversaire, préparation du coup suivant, carte exposée en haut du tas |
| `neural` | le plus fort (niveau Maître du jeu) | `sharp` dont les fins de partie simulées sont remplacées par un réseau de neurones ; il lui faut un réseau (`net=`). Pour livrer un réseau dans le jeu : copier `neural-*.json` et `.bin` dans `packages/bots/weights`, puis ajouter une ligne dans `packages/bots/src/master.ts` |
| `sharp` | fort | pour 20 distributions possibles des cartes cachées et les 6 meilleurs coups de `regular`, joue la fin de partie et garde le coup qui gagne le plus ; calcul exact en fin de 2e donne (8 cartes ou moins) |

Options : `regular:weights=fichier.json`, `regular:lite=1` (sans menace/préparation, plus rapide),
`sharp:worlds=40,top=8,weights=fichier.json`,
`neural:net=reseau.json,worlds=20,top=4,depth=4,nodes=400,weights=fichier.json`.
`weights=best` désigne les poids livrés avec le jeu (`packages/bots/weights/best.json`).

Aucun bot ne peut tricher : la boucle de jeu ne lui donne jamais la vraie partie, seulement une copie
où la main adverse et la pioche ont été redistribuées au hasard parmi les cartes qu'il ne voit pas.

## Durées sur ce PC (Ryzen 7 5700X3D, 16 threads, WSL)

| quoi | durée / vitesse |
|---|---|
| `regular` contre `regular`, 1 cœur | ~1 300 parties/s |
| `casual` / `random`, 1 cœur | ~3 500-4 000 parties/s |
| `sharp` contre `regular`, 1 cœur | ~5 parties/s (0,2 s par partie) |
| arène random/rookie/casual/regular, 20 000 parties × 6 paires, 16 threads | 10 s |
| arène casual/regular/sharp, 1 500 parties × 3 paires, 16 threads | 2 min |
| entraînement pop 32, 2 000 parties par candidat, barrière 4 000 | ~8 s par génération (42 générations : 5,5 min) |
| entraînement pop 48 | ~11 s par génération |
| entraînement pop 32, 4 000 parties par candidat, barrière 8 000 | ~15 s par génération |
| `./kassino stats` 200 000 parties de `regular` | 30 s |
| grande ligue 11 bots (20 000 parties par paire, 600 avec `sharp`) | 9 min |

## Résultats de la session du 21/12/2026 (règle R15 avec vols enchaînés)

Détail complet : `results/summary.md` (tableaux), `results/session-log.md` (commandes et durées),
`runs/<nom>/log.csv` (courbes d'entraînement). Les runs faits avec l'ancienne règle (vols non
enchaînés) sont gardés dans `runs/nochain-*` et `results/nochain/`.

**Échelle des bots** (20 000 parties par paire, IC 95 % ±0,5 point environ) :
regular gagne 88,0 % contre casual, 95,7 % contre rookie, 97,4 % contre random ;
casual 78,6 % contre rookie ; rookie 66,7 % contre random. Elo : regular 1889, casual 1556,
rookie 1337, random 1219. `sharp` (20 mondes, 6 coups) gagne 65,9 % [63,4-68,2] contre `regular` (1 500 parties).

**Entraînement** : trois runs indépendants (v1 depuis les poids d'origine, v2 depuis zéro, v3 avec une
autre graine et une population de 48) arrivent tous au même niveau : environ **65-68 % de victoires
contre les poids d'origine** et 91-93 % contre `casual`. Entre eux, c'est presque l'égalité sur
20 000 parties par paire : v3 50,2 % contre v1 et 51,4 % contre v2 ; v1 50,9 % contre v2.
Le run final `best` (parti de v3, petits pas, 4 000 parties par candidat, barrière à 8 000 parties, 52 générations en 14 min)
n'a trouvé aucun poids battant v3 de plus de 52 % : avec ces critères, **l'entraînement arrive à un
palier**, et il ne reste que de petits gains (de l'ordre de 1 %). Le champion entraîné avec l'ancienne
règle (`runs/nochain-best`, entraînement plus long) fait d'ailleurs un peu mieux que les nouveaux, même
avec la nouvelle règle (51,3 % [50,6-52,0] contre v1 sur 20 000 parties) : des runs plus longs
grappilleraient encore un peu. Pour un vrai saut, il faudra de nouveaux critères ou un réseau de neurones.

**Grande ligue** (11 bots, graine 777 jamais utilisée à l'entraînement, 20 000 parties par paire,
600 pour les paires avec `sharp`) :

| rang | bot | Elo | score |
|---|---|---|---|
| 1 | sharp avec les poids entraînés (best) | 1712 | 70,1 % |
| 2 | regular, poids nochain-best (ancienne règle) | 1678 | 70,1 % |
| 3-5 | regular, poids v1 / v3 / best (best = v3) | 1669-1670 | 69 % |
| 6 | sharp avec les poids d'origine | 1653 | 63,0 % |
| 7 | regular, poids v2 (parti de zéro) | 1652 | 67,1 % |
| 8 | regular, poids d'origine | 1561 | 56,5 % |
| 9 | casual | 1250 | 27,1 % |
| 10 | rookie | 1043 | 13,1 % |
| 11 | random | 943 | 7,6 % |

Les poids entraînés battent les poids d'origine 65,9-67,0 % (v1, v3, best, nochain-best) et 61,9 %
(v2), IC ±0,7 point. `sharp` avec les poids entraînés bat `regular` entraîné 61-67 % (600 parties,
IC ±4 points) ; `sharp` avec les poids d'origine ne fait qu'égalité avec `regular` entraîné. La recherche
de `sharp` et l'entraînement s'additionnent.

**`sharp` selon le temps de réflexion** (poids best, contre `regular` best, 800 parties, IC ±3,5 points ;
temps par coup mesuré avec 16 threads sur 8 cœurs physiques) :

| réglage | taux de sharp | temps par coup |
|---|---|---|
| 5 mondes | 52,5 % | ~0,01 s |
| 10 mondes | 54,4 % | ~0,02 s |
| 20 mondes (défaut) | 62,3 % | ~0,03 s |
| 40 mondes | 64,6 % | ~0,06 s |
| 20 mondes, 4 coups examinés | 65,0 % | ~0,02 s |
| 20 mondes, 10 coups examinés | 58,6 % | ~0,04 s |

Le gros gain se fait entre 10 et 20 mondes ; au-delà, ça plafonne (40 mondes : +2 points, dans la
marge d'erreur). Examiner plus de coups fait **moins bien** (10 coups < 6 < 4) : avec peu de mondes,
l'évaluation est bruitée et le bot finit par choisir un coup moyen « chanceux ». Le meilleur rapport
force/temps observé : `sharp:worlds=20,top=4` (ou 40 mondes avec 4 coups, non testé).

**Statistiques de parties** (`./kassino stats`, 200 000 parties de `regular` best contre lui-même) :

- Le 2e joueur gagne un peu plus souvent : 52,2 % contre 47,8 % pour celui qui commence.
- Scores (gagnant-perdant) : 9-2 19,9 %, 8-3 19,4 %, 7-4 16,5 %, 6-5 14,8 %, 11-0 14,7 %, 10-1 14,7 %.
- Le gagnant avait le plus de cartes dans 89 % des parties, le plus de piques 77 %, le 10♦ 67 %,
  le 2♠ 72 % ; il a en moyenne 2,9 as sur 4 (le perdant 1,1).
- Par partie : 5,7 constructions créées, 5,6 augmentations, 1,4 reprise, 3,8 cartes volées ;
  2,1 constructions ramassées par l'adversaire contre 3,3 par leur propriétaire ; 9,8 prises,
  17,7 défausses, 40 coups.
- Coups légaux par tour : 5,9 en moyenne, 227 au maximum (main pleine et beaucoup de petites cartes
  sur la table : surtout des constructions) ; 89 % des tours ont moins de 10 coups possibles.
- Le dernier à ramasser gagne 68,5 % des parties décisives.

- Avec `sharp` contre lui-même (2 500 parties), l'avantage du 2e joueur grandit : **60,8 %** contre
  39,2 % (IC ±1,9 point), et le dernier à ramasser gagne 71,9 % des parties décisives. Le 2e joueur
  joue la dernière carte de chaque donne, donc la dernière prise (qui emporte les cartes restantes) :
  avec de bons joueurs, c'est un vrai avantage structurel. À garder en tête pour l'équilibre du jeu
  (par exemple alterner qui commence, ou compter les parties par paires).
- Depuis le 2026-12-24 (option `dealsAlternate`), celui qui n'a pas ouvert la première donne ouvre la deuxième. L'avantage
  du 2e joueur dans une partie n'en disparaît pas : 56,7 % contre 53,4 % sans l'option (`regular` best contre lui-même,
  40 000 parties chacune). C'est le jeu qui l'équilibre, en changeant aussi qui commence d'une partie à l'autre.
- Entre bons joueurs, les constructions sont surtout ramassées par leur propriétaire (sharp : 4,4 contre
  0,9 par l'adversaire ; regular : 3,3 contre 2,1).

Le détail est dans `results/summary.md`.

### Ce que l'entraînement a appris

Les changements qui reviennent dans les runs v1 et v3 (et dans les runs de l'ancienne règle) :

- **Ne pas laisser de prises à l'adversaire** compte bien plus que prévu (poids « menace » environ
  doublé) : avant de jouer, regarder ce que l'adversaire pourra ramasser au tour suivant.
- **Les constructions sûres** (verrouillées par deux paquets, ou de valeur 10, qu'on ne peut pas
  reprendre) et **avoir une carte de réserve** pour sa construction valent beaucoup plus.
- **Vider la table** en ramassant tout est récompensé (×3 à ×4).
- **Voler des cartes à points** reste très payant (poids inchangé, le plus fort), alors que voler une
  carte sans valeur vaut peu.
- **Les points ramassés** (as, 10♦, 2♠) comptent un peu moins que prévu par rapport au reste, et
  **défausser une carte à points** est moins grave que prévu : le bot préfère garder ses cartes hautes
  et se défausser des petites.
- **Le haut de son tas** : ne pas y laisser une carte à points ou un pique (elle peut être volée).
- Créer une nouvelle construction sans raison est légèrement pénalisé ; augmenter la sienne est valorisé.

Le run v2, parti de zéro, atteint presque le même niveau (−1 à −1,5 point contre v1 et v3) avec des
poids très différents (par exemple il évite de ramasser la construction adverse) : plusieurs réglages
jouent à peu près aussi bien, les critères se recoupent.

## Règles et variantes

`--rules khasino` (défaut) ou `--rules pagat`. On peut changer une option de règle :
`--rules khasino:stealChain=none,stealOnCreate=1`.

| option | khasino | pagat | effet |
|---|---|---|---|
| `spadesFivePlus` | non | oui | piques : « le plus de piques » 2 pts (égalité 1 chacun), ou 1 pt pour chaque camp qui en a 5+ |
| `directSteal` | non | oui | la carte du dessus du tas adverse peut être prise directement par une carte de même valeur, sans base |
| `stealChain` | `paired` | `none` | vols enchaînés : `paired` = la carte découverte peut être volée à son tour tant que chaque carte volée est combinée avec une carte du tapis ou de la main ; `none` = une seule carte volée par tour (ancienne règle) ; `all` = enchaînement sans condition |
| `stealAloneNeedsJoin` | oui | oui | une carte volée seule (même valeur que la base) doit être accompagnée, dans le même coup, d'une carte de la main ou d'un autre paquet qui rejoint la base, ou de la prise de la base |
| `stealOnCreate` | non | non | une carte volée peut servir à créer une nouvelle construction |

### Règle du vol (R15, version figée)

- La carte volée sert tout de suite, dans un paquet qui rejoint une **base** de même valeur :
  sa propre construction (en l'augmentant), ou une construction ou une carte isolée de cette valeur
  ramassée dans ce tour. Une seule carte volée par paquet.
- **Vols enchaînés** : voler la carte du dessus découvre la suivante, qu'on peut voler à son tour dans
  le même tour, tant que chaque carte volée est combinée avec au moins une carte du tapis ou la carte
  jouée pour faire la valeur.
- Une carte volée **seule** (elle a déjà la valeur) est permise si, dans le même coup, la carte jouée
  ou une carte du tapis rejoint aussi la base, ou si la base est ramassée. Mais elle ne découvre rien :
  la carte en dessous ne peut pas être prise dans ce tour (c'est forcément le dernier vol).
- Exemples figés : en ramassant une construction de 9 avec un 4 et un 7 isolés, et un 5 sur le tas
  adverse avec un 2 dessous, on peut prendre 4 + 5 volé puis 7 + 2 découvert. Avec sa construction
  de 8, un 8 visible sur le tas adverse et un 5 dessous, et un 3 disponible : voler le 8 seul est
  permis, mais pas de continuer avec 5 + 3 ; si le 5 était dessus, 5 + 3 serait permis.
- En khasino, la carte du dessus ne se prend jamais directement, sans base (en pagat, si).
- Une carte volée ne peut **pas** lancer une nouvelle construction.
- Rangement préalable (« table sets ») : avant une prise, une reprise ou une défausse, le joueur peut
  ranger dans sa construction des paquets du tapis faisant sa valeur. Un paquet peut contenir une carte
  volée, seulement si la construction existait avant le tour ; une carte volée seule y demande un autre
  paquet dans le même coup. Le rangement peut aussi créer une construction (au moins deux cartes du
  tapis, sans vol). Le moteur propose quelques rangements par tour (les plus gros).

### Autres choix d'interprétation

- Créer une construction demande au moins une carte du tapis (donc table vide = seulement des défausses).
- On n'augmente jamais la valeur de sa propre construction ; seule la reprise d'une construction
  simple adverse change une valeur.
- R16 : à la fin de chaque tour, le propriétaire d'une construction doit garder en main une carte de
  sa valeur. Conséquence : aucune construction ne survit à une donne.
- La table reste d'une donne à l'autre ; le dernier à avoir ramassé prend ce qui reste à la toute fin.

## Limites

- Arène, statistiques, `watch` et entraînement des poids de `regular` : deux joueurs seulement. À 4 joueurs, le réseau ne connaît que
  le jeu en équipes.
- Plafonds d'énumération pour garder la vitesse : au plus 12 variantes de prise par carte, 8 variantes
  de construction par valeur, 3 rangements préalables par tour, et un budget de calcul par carte.
  Dans des tables très chargées, certaines variantes rares ne sont donc pas proposées (la prise
  complète obligatoire, elle, est toujours respectée).
- Au-delà de 30 cartes isolées sur la table, les suivantes sont ignorées par l'énumérateur (jamais vu en pratique).
- `sharp` est lent (0,2 s par partie) : à utiliser en arène avec quelques centaines de parties.
- Les poids entraînés dépendent des règles : si les règles changent, il faut relancer l'entraînement.
