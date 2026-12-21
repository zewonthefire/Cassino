# Réentraînement après « reprise avec vol » et « vol sans base » (21/12/2026)

Moteur : commit `b6809f7` de `claude/project-thread-hw1480` (règles khasino avec `takeoverExtras`
et `stealNoBase`). 14 threads. Tests avant l'entraînement : 33 (vitest) + 41 (labo), tous verts.
Détail des commandes et des durées : `results/retrain/session-log.md`. Sorties brutes et courbes
d'entraînement : `results/retrain/`.

Un premier essai sur `e491903` (reprise avec vol seule) a été abandonné quand la règle du vol sans
base est arrivée. Sur cette règle-là seule, les anciens poids restaient à 67,2 % contre les poids
d'origine et le réentraînement ne gagnait rien (50,4 % contre l'ancien best).

## 1. Ce que les nouvelles règles changent (anciens poids `best.json`)

| mesure | avant (R15 seule) | après (b6809f7) |
|---|---|---|
| best contre poids d'origine (20 000 parties) | 67,2 % [66,5-67,8] | 65,5 % [64,9-66,2] |
| cartes volées par partie | 3,8-4,1 | 6,15 |
| prises avec vol par partie | — | 2,93 |
| … dont sans base sur la table | — | 2,24 |
| reprises par partie | 1,39 | 1,34 |
| … dont avec une carte volée | — | 0,32 |
| … dont avec des cartes du tapis | — | 0,05 |
| victoires du 2e joueur | 52,2 % | 53,3 % |
| le dernier à ramasser gagne | 68,5 % | 68,2 % |

(`./kassino stats`, 50 000 parties de best contre lui-même.)

Le vol sans base change beaucoup le jeu : 2,2 prises par partie volent une carte sans rien de cette
valeur sur la table. Les anciens poids n'en tenaient pas compte et perdent un peu de leur avance.

## 2. Réentraînement

| run | départ | générations | changements de champion | vs poids d'origine | durée |
|---|---|---|---|---|---|
| A | best.json, sigma 0,15, graine 11 | 50 | gén. 8 | 69,3 % | 7,2 min |
| B | poids d'origine, graine 12 | 40 | gén. 1, 2, 6, 9, 32 | 67,8 % | 5,9 min |

Population 32, 2 000 parties par candidat, barrière à 4 000 parties (> 52 %), comme à la session
précédente. Les runs s'appellent `takeover-A` et `takeover-B` dans `runs/` (nommés avant l'arrivée
de la deuxième règle).

## 3. Tournoi (20 000 parties par paire, graine 601 jamais utilisée à l'entraînement)

| A | B | taux de A | IC 95 % |
|---|---|---|---|
| ancien best | run A | 48,9 % | [48,2-49,6] |
| ancien best | run B | 47,7 % | [47,0-48,4] |
| run A | run B | 49,1 % | [48,5-49,8] |

**Nouveau champion : run B**, qui bat l'ancien best 52,3 % [51,6-53,0] (hors de l'intervalle).
Il est enregistré dans `packages/bots/weights/best-takeover.json`. `best.json` n'est pas modifié.

## 4. Petite ligue (graine 701 ; 10 000 parties par paire regular, 500 avec sharp)

Ligue raccourcie : une coupure de mon quota a fait déborder la fenêtre de temps.

| | sharp ancien | sharp nouveau | regular nouveau | regular ancien | regular défaut |
|---|---|---|---|---|---|
| sharp (20 mondes, 4 coups), anciens poids | — | 50,2 | 61,8 | 65,8 | 71,0 |
| sharp (20 mondes, 4 coups), nouveaux poids | 49,8 | — | 60,6 | 62,2 | 66,2 |
| regular, nouveaux poids | 38,2 | 39,4 | — | 52,4 | 67,2 |
| regular, anciens poids | 34,2 | 37,8 | 47,6 | — | 65,6 |
| regular, poids d'origine | 29,0 | 33,8 | 32,8 | 34,4 | — |

Taux de victoire en %, ligne contre colonne. IC ±1 point pour regular, ±4,4 points pour sharp.

- `regular` : les nouveaux poids battent les anciens 52,4 % [51,4-53,4] sur des donnes nouvelles.
  Ils battent les poids d'origine 67,2 %, contre 65,6 % pour les anciens poids.
- `sharp` : avec les nouveaux ou les anciens poids, c'est l'égalité (50,2 %, IC ±4,4). La recherche
  compense l'essentiel de la différence.

## Ce qui a bougé dans les poids (ancien best → nouveau)

La similarité cosinus entre les deux vecteurs de poids est de 0,86.

- La menace laissée à l'adversaire compte encore plus (−1,39 → −2,01) : avec le vol sans base, le
  haut de son tas est plus exposé.
- Les points qui dorment dans sa construction valent moins (+1,24 → −0,41), et ramasser sa propre
  construction trop tôt est pénalisé (+0,06 → −1,16).
- Préparer une prise à points pour le tour suivant devient positif (−0,55 → +0,88).
- Les points ramassés et volés pèsent un peu moins par rapport au reste (2,5/3,0 → 0,75/2,4).
