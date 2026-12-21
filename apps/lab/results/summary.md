# Résumé des simulations (règle R15 avec vols enchaînés)

## Classement de base (heuristiques, 20 000 parties par paire)

```
Confrontations (règles khasino, donnes miroir, taux de victoire de A, nul = ½) :
A           B           parties    V A   V B  nuls   taux A            IC 95 %  écart pts  parties/s/cœur
random      rookie        20000   6661 13339     0   33.3 %  [ 32.7 % –  34.0 %]      -2.24           705.2
random      casual        20000   2495 17505     0   12.5 %  [ 12.0 % –  12.9 %]      -5.80          1242.0
random      regular       20000    518 19482     0    2.6 %  [  2.4 % –   2.8 %]      -8.19           540.1
rookie      casual        20000   4274 15726     0   21.4 %  [ 20.8 % –  21.9 %]      -4.43          1090.5
rookie      regular       20000    861 19139     0    4.3 %  [  4.0 % –   4.6 %]      -7.59           612.3
casual      regular       20000   2403 17597     0   12.0 %  [ 11.6 % –  12.5 %]      -5.28           676.0

Matrice des taux de victoire (ligne contre colonne) :
                   #1     #2     #3     #4
#1  regular         —   88.0   95.7   97.4
#2  casual       12.0      —   78.6   87.5
#3  rookie        4.3   21.4      —   66.7
#4  random        2.6   12.5   33.3      —

Classement (Elo ajusté sur tous les résultats, moyenne 1500) :
 1. regular     Elo  1889   score  93.7 %  (60000 parties)
 2. casual      Elo  1556   score  59.4 %  (60000 parties)
 3. rookie      Elo  1337   score  30.8 %  (60000 parties)
 4. random      Elo  1219   score  16.1 %  (60000 parties)

Durée : 10.4 s. Résultats enregistrés dans results/arena-2026-12-21T11-38-01.json
```

## Classement de base avec sharp

```
Confrontations (règles khasino, donnes miroir, taux de victoire de A, nul = ½) :
A           B           parties    V A   V B  nuls   taux A            IC 95 %  écart pts  parties/s/cœur
casual      regular        1500    185  1315     0   12.3 %  [ 10.8 % –  14.1 %]      -5.22           494.1
casual      sharp          1500    271  1229     0   18.1 %  [ 16.2 % –  20.1 %]      -4.40             1.5
regular     sharp          1500    512   988     0   34.1 %  [ 31.8 % –  36.6 %]      -2.11             1.6

Matrice des taux de victoire (ligne contre colonne) :
                   #1     #2     #3
#1  sharp           —   65.9   81.9
#2  regular      34.1      —   87.7
#3  casual       18.1   12.3      —

Classement (Elo ajusté sur tous les résultats, moyenne 1500) :
 1. sharp       Elo  1637   score  73.9 %  (3000 parties)
 2. regular     Elo  1564   score  60.9 %  (3000 parties)
 3. casual      Elo  1299   score  15.2 %  (3000 parties)

Durée : 122.1 s. Résultats enregistrés dans results/arena-2026-12-21T11-40-04.json
```

## Entraînements

| run | départ | générations | pop. | parties/candidat | changements de champion (gén.) | vs poids d'origine (dernière gén.) | vs casual | durée |
|---|---|---|---|---|---|---|---|---|
| v1 | défaut | 42 | 32 | 2000 | 1, 2, 14, 38 | 66.8 % | 93.2 % | 5.6 min |
| v2 | zéro | 48 | 32 | 2000 | 1, 6, 11, 22, 32, 42 | 62.2 % | 90.8 % | 6.1 min |
| v3 | défaut, graine 3 | 30 | 48 | 2000 | 1, 2, 5, 10, 17 | 64.9 % | 93.3 % | 5.4 min |
| best | gagnant v1-v3, sigma 0.08 | 52 | 32 | 4000 | aucun | 67.6 % | 91.1 % | 14.0 min |

## Tournoi des trois champions (20 000 parties par paire)

```
Confrontations (règles khasino, donnes miroir, taux de victoire de A, nul = ½) :
A                                      B                                      parties    V A   V B  nuls   taux A            IC 95 %  écart pts  parties/s/cœur
regular:weights=runs/v1/champion.json  regular:weights=runs/v2/champion.json    20000  10178  9822     0   50.9 %  [ 50.2 % –  51.6 %]      +0.27           421.1
regular:weights=runs/v1/champion.json  regular:weights=runs/v3/champion.json    20000   9965 10035     0   49.8 %  [ 49.1 % –  50.5 %]      -0.01           614.2
regular:weights=runs/v2/champion.json  regular:weights=runs/v3/champion.json    20000   9726 10274     0   48.6 %  [ 47.9 % –  49.3 %]      -0.33           654.7

Matrice des taux de victoire (ligne contre colonne) :
                                              #1     #2     #3
#1  regular:weights=runs/v3/champion.json      —   50.2   51.4
#2  regular:weights=runs/v1/champion.json   49.8      —   50.9
#3  regular:weights=runs/v2/champion.json   48.6   49.1      —

Classement (Elo ajusté sur tous les résultats, moyenne 1500) :
 1. regular:weights=runs/v3/champion.json  Elo  1504   score  50.8 %  (40000 parties)
 2. regular:weights=runs/v1/champion.json  Elo  1502   score  50.4 %  (40000 parties)
 3. regular:weights=runs/v2/champion.json  Elo  1495   score  48.9 %  (40000 parties)

Durée : 7.1 s. Résultats enregistrés dans results/arena-2026-12-21T11-57-23.json
winner: runs/v3/champion.json
```

## Grande ligue (graine 777, jamais utilisée à l'entraînement)

```
Confrontations (règles khasino, donnes miroir, taux de victoire de A, nul = ½) :
A                                                B                                                parties    V A   V B  nuls   taux A            IC 95 %  écart pts  parties/s/cœur
random                                           rookie                                             20000   6693 13307     0   33.5 %  [ 32.8 % –  34.1 %]      -2.21          1166.4
random                                           casual                                             20000   2596 17404     0   13.0 %  [ 12.5 % –  13.5 %]      -5.72          1125.1
random                                           regular                                            20000    528 19472     0    2.6 %  [  2.4 % –   2.9 %]      -8.17           608.4
random                                           regular:weights=runs/v1/champion.json              20000    410 19590     0    2.1 %  [  1.9 % –   2.3 %]      -8.56           594.1
random                                           regular:weights=runs/v2/champion.json              20000    625 19375     0    3.1 %  [  2.9 % –   3.4 %]      -8.16           599.2
random                                           regular:weights=runs/v3/champion.json              20000    475 19525     0    2.4 %  [  2.2 % –   2.6 %]      -8.51           600.1
random                                           regular:weights=runs/best/champion.json            20000    464 19536     0    2.3 %  [  2.1 % –   2.5 %]      -8.53           589.6
random                                           regular:weights=runs/nochain-best/champion.json    20000    397 19603     0    2.0 %  [  1.8 % –   2.2 %]      -8.56           619.3
random                                           sharp                                                600     17   583     0    2.8 %  [  1.8 % –   4.5 %]      -8.38             1.8
random                                           sharp:weights=runs/best/champion.json                600     19   581     0    3.2 %  [  2.0 % –   4.9 %]      -8.04             1.9
rookie                                           casual                                             20000   4333 15667     0   21.7 %  [ 21.1 % –  22.2 %]      -4.36          1265.7
rookie                                           regular                                            20000    879 19121     0    4.4 %  [  4.1 % –   4.7 %]      -7.55           653.6
rookie                                           regular:weights=runs/v1/champion.json              20000    463 19537     0    2.3 %  [  2.1 % –   2.5 %]      -8.40           669.2
rookie                                           regular:weights=runs/v2/champion.json              20000    641 19359     0    3.2 %  [  3.0 % –   3.5 %]      -7.98           647.5
rookie                                           regular:weights=runs/v3/champion.json              20000    484 19516     0    2.4 %  [  2.2 % –   2.6 %]      -8.32           609.8
rookie                                           regular:weights=runs/best/champion.json            20000    505 19495     0    2.5 %  [  2.3 % –   2.8 %]      -8.33           541.7
rookie                                           regular:weights=runs/nochain-best/champion.json    20000    418 19582     0    2.1 %  [  1.9 % –   2.3 %]      -8.43           596.5
rookie                                           sharp                                                600     44   556     0    7.3 %  [  5.5 % –   9.7 %]      -6.77             1.6
rookie                                           sharp:weights=runs/best/champion.json                600     52   548     0    8.7 %  [  6.7 % –  11.2 %]      -6.74             1.7
casual                                           regular                                            20000   2545 17455     0   12.7 %  [ 12.3 % –  13.2 %]      -5.20           583.2
casual                                           regular:weights=runs/v1/champion.json              20000   1442 18558     0    7.2 %  [  6.9 % –   7.6 %]      -6.52           494.8
casual                                           regular:weights=runs/v2/champion.json              20000   1793 18207     0    9.0 %  [  8.6 % –   9.4 %]      -6.15           514.6
casual                                           regular:weights=runs/v3/champion.json              20000   1593 18407     0    8.0 %  [  7.6 % –   8.3 %]      -6.38           418.1
casual                                           regular:weights=runs/best/champion.json            20000   1589 18411     0    7.9 %  [  7.6 % –   8.3 %]      -6.38           373.1
casual                                           regular:weights=runs/nochain-best/champion.json    20000   1457 18543     0    7.3 %  [  6.9 % –   7.7 %]      -6.44           426.0
casual                                           sharp                                                600     95   505     0   15.8 %  [ 13.1 % –  19.0 %]      -4.78             1.7
casual                                           sharp:weights=runs/best/champion.json                600     92   508     0   15.3 %  [ 12.7 % –  18.4 %]      -4.94             1.7
regular                                          regular:weights=runs/v1/champion.json              20000   6757 13243     0   33.8 %  [ 33.1 % –  34.4 %]      -2.49           326.0
regular                                          regular:weights=runs/v2/champion.json              20000   7624 12376     0   38.1 %  [ 37.4 % –  38.8 %]      -1.72           424.3
regular                                          regular:weights=runs/v3/champion.json              20000   6817 13183     0   34.1 %  [ 33.4 % –  34.7 %]      -2.41           380.4
regular                                          regular:weights=runs/best/champion.json            20000   6818 13182     0   34.1 %  [ 33.4 % –  34.7 %]      -2.42           437.1
regular                                          regular:weights=runs/nochain-best/champion.json    20000   6590 13410     0   33.0 %  [ 32.3 % –  33.6 %]      -2.53           438.1
regular                                          sharp                                                600    192   408     0   32.0 %  [ 28.4 % –  35.8 %]      -2.29             1.7
regular                                          sharp:weights=runs/best/champion.json                600    237   363     0   39.5 %  [ 35.7 % –  43.5 %]      -1.44             1.7
regular:weights=runs/v1/champion.json            regular:weights=runs/v2/champion.json              20000  10294  9706     0   51.5 %  [ 50.8 % –  52.2 %]      +0.34           497.5
regular:weights=runs/v1/champion.json            regular:weights=runs/v3/champion.json              20000   9979 10021     0   49.9 %  [ 49.2 % –  50.6 %]      -0.00           469.6
regular:weights=runs/v1/champion.json            regular:weights=runs/best/champion.json            20000   9975 10025     0   49.9 %  [ 49.2 % –  50.6 %]      +0.00           489.5
regular:weights=runs/v1/champion.json            regular:weights=runs/nochain-best/champion.json    20000   9742 10258     0   48.7 %  [ 48.0 % –  49.4 %]      -0.16           449.2
regular:weights=runs/v1/champion.json            sharp                                                600    311   289     0   51.8 %  [ 47.8 % –  55.8 %]      +0.21             1.6
regular:weights=runs/v1/champion.json            sharp:weights=runs/best/champion.json                600    236   364     0   39.3 %  [ 35.5 % –  43.3 %]      -1.57             1.8
regular:weights=runs/v2/champion.json            regular:weights=runs/v3/champion.json              20000   9708 10292     0   48.5 %  [ 47.8 % –  49.2 %]      -0.36           466.1
regular:weights=runs/v2/champion.json            regular:weights=runs/best/champion.json            20000   9684 10316     0   48.4 %  [ 47.7 % –  49.1 %]      -0.39           474.4
regular:weights=runs/v2/champion.json            regular:weights=runs/nochain-best/champion.json    20000   9290 10710     0   46.5 %  [ 45.8 % –  47.1 %]      -0.61           471.7
regular:weights=runs/v2/champion.json            sharp                                                600    299   301     0   49.8 %  [ 45.8 % –  53.8 %]      -0.50             1.8
regular:weights=runs/v2/champion.json            sharp:weights=runs/best/champion.json                600    234   366     0   39.0 %  [ 35.2 % –  43.0 %]      -1.98             1.9
regular:weights=runs/v3/champion.json            regular:weights=runs/best/champion.json            20000  10027  9973     0   50.1 %  [ 49.4 % –  50.8 %]      +0.02           509.6
regular:weights=runs/v3/champion.json            regular:weights=runs/nochain-best/champion.json    20000   9811 10189     0   49.1 %  [ 48.4 % –  49.7 %]      -0.15           413.7
regular:weights=runs/v3/champion.json            sharp                                                600    289   311     0   48.2 %  [ 44.2 % –  52.2 %]      +0.00             1.7
regular:weights=runs/v3/champion.json            sharp:weights=runs/best/champion.json                600    232   368     0   38.7 %  [ 34.9 % –  42.6 %]      -1.76             1.7
regular:weights=runs/best/champion.json          regular:weights=runs/nochain-best/champion.json    20000   9812 10188     0   49.1 %  [ 48.4 % –  49.8 %]      -0.13           397.4
regular:weights=runs/best/champion.json          sharp                                                600    315   285     0   52.5 %  [ 48.5 % –  56.5 %]      +0.14             1.6
regular:weights=runs/best/champion.json          sharp:weights=runs/best/champion.json                600    200   400     0   33.3 %  [ 29.7 % –  37.2 %]      -2.21             1.7
regular:weights=runs/nochain-best/champion.json  sharp                                                600    334   266     0   55.7 %  [ 51.7 % –  59.6 %]      +0.74             1.6
regular:weights=runs/nochain-best/champion.json  sharp:weights=runs/best/champion.json                600    213   387     0   35.5 %  [ 31.8 % –  39.4 %]      -1.97             1.8
sharp                                            sharp:weights=runs/best/champion.json                600    279   321     0   46.5 %  [ 42.5 % –  50.5 %]      -0.38             0.9

Matrice des taux de victoire (ligne contre colonne) :
                                                        #1     #2     #3     #4     #5     #6     #7     #8     #9    #10    #11
#1  sharp:weights=runs/best/champion.json                —   64.5   60.7   61.3   66.7   53.5   61.0   60.5   84.7   91.3   96.8
#2  regular:weights=runs/nochain-best/champion.json   35.5      —   51.3   50.9   50.9   55.7   53.5   67.0   92.7   97.9   98.0
#3  regular:weights=runs/v1/champion.json             39.3   48.7      —   49.9   49.9   51.8   51.5   66.2   92.8   97.7   98.0
#4  regular:weights=runs/v3/champion.json             38.7   49.1   50.1      —   50.1   48.2   51.5   65.9   92.0   97.6   97.6
#5  regular:weights=runs/best/champion.json           33.3   49.1   50.1   49.9      —   52.5   51.6   65.9   92.1   97.5   97.7
#6  sharp                                             46.5   44.3   48.2   51.8   47.5      —   50.2   68.0   84.2   92.7   97.2
#7  regular:weights=runs/v2/champion.json             39.0   46.5   48.5   48.5   48.4   49.8      —   61.9   91.0   96.8   96.9
#8  regular                                           39.5   33.0   33.8   34.1   34.1   32.0   38.1      —   87.3   95.6   97.4
#9  casual                                            15.3    7.3    7.2    8.0    7.9   15.8    9.0   12.7      —   78.3   87.0
#10 rookie                                             8.7    2.1    2.3    2.4    2.5    7.3    3.2    4.4   21.7      —   66.5
#11 random                                             3.2    2.0    2.1    2.4    2.3    2.8    3.1    2.6   13.0   33.5      —

Classement (Elo ajusté sur tous les résultats, moyenne 1500) :
 1. sharp:weights=runs/best/champion.json            Elo  1712   score  70.1 %  (6000 parties)
 2. regular:weights=runs/nochain-best/champion.json  Elo  1678   score  70.1 %  (161200 parties)
 3. regular:weights=runs/v1/champion.json            Elo  1670   score  69.1 %  (161200 parties)
 4. regular:weights=runs/v3/champion.json            Elo  1669   score  69.0 %  (161200 parties)
 5. regular:weights=runs/best/champion.json          Elo  1669   score  69.0 %  (161200 parties)
 6. sharp                                            Elo  1653   score  63.0 %  (6000 parties)
 7. regular:weights=runs/v2/champion.json            Elo  1652   score  67.1 %  (161200 parties)
 8. regular                                          Elo  1561   score  56.5 %  (161200 parties)
 9. casual                                           Elo  1250   score  27.1 %  (161200 parties)
10. rookie                                           Elo  1043   score  13.1 %  (161200 parties)
11. random                                           Elo   943   score   7.6 %  (161200 parties)

Durée : 524.7 s. Résultats enregistrés dans results/arena-2026-12-21T12-14-17.json
```

## sharp (poids best) contre regular (poids best) selon le temps de réflexion

| sharp | parties | taux sharp [IC 95 %] | écart pts | parties/s/cœur | s par coup de sharp (≈20 coups/partie) |
|---|---|---|---|---|---|
| sharp:worlds=5 | 800 | 52.5 % [49.0 – 55.9] | +0.73 | 4.9 | 0.010 s |
| sharp:worlds=10 | 800 | 54.4 % [50.9 – 57.8] | +0.98 | 2.8 | 0.018 s |
| sharp:worlds=20 | 800 | 62.3 % [58.8 – 65.5] | +1.73 | 1.6 | 0.031 s |
| sharp:worlds=40 | 800 | 64.6 % [61.2 – 67.9] | +2.29 | 0.8 | 0.062 s |
| sharp:worlds=20,top=4 | 800 | 65.0 % [61.6 – 68.2] | +2.27 | 2.1 | 0.024 s |
| sharp:worlds=20,top=10 | 800 | 58.6 % [55.2 – 62.0] | +1.14 | 1.3 | 0.038 s |

## Statistiques : regular (best) contre lui-même

```
=== regular:weights=runs/best/champion.json (1er) contre regular:weights=runs/best/champion.json (2e), règles khasino — 200000 parties ===
Victoires du 1er joueur : 47.8 %   du 2e : 52.2 %   nuls : 0.0 %
Scores (gagnant-perdant) : 9-2 19.9 %, 8-3 19.4 %, 7-4 16.5 %, 6-5 14.8 %, 11-0 14.7 %, 10-1 14.7 %
Le gagnant avait (parties décisives) :
  le plus de cartes 89.1 %, le plus de piques 76.7 %, le 10♦ 67.1 %, le 2♠ 72.3 %
  as en moyenne : gagnant 2.89, perdant 1.11
Répartition moyenne des 11 points (les deux joueurs) : cartes 2.00, piques 2.00, 10♦ 2.00, 2♠ 1.00, as 4.00
Points moyens du gagnant : cartes 1.83, piques 1.69, 10♦ 1.34, 2♠ 0.72, as 2.89
Par partie : constructions créées 5.71, augmentations 5.58, reprises 1.39, vols 3.84, rangements préalables 0.27
  constructions ramassées par l'adversaire 2.09, ramassées par leur propriétaire 3.34
  prises 9.75, défausses 17.67, coups 40.0
Coups légaux par tour : moyenne 5.9, maximum 227
Le dernier à ramasser gagne : 68.5 % des parties décisives

Durée : 29.3 s. Résultats enregistrés dans results/stats-2026-12-21T12-17-55.json
```

## Statistiques : sharp (best) contre lui-même

```
=== sharp:weights=runs/best/champion.json (1er) contre sharp:weights=runs/best/champion.json (2e), règles khasino — 2500 parties ===
Victoires du 1er joueur : 39.2 %   du 2e : 60.8 %   nuls : 0.0 %
Scores (gagnant-perdant) : 8-3 19.7 %, 9-2 19.5 %, 7-4 19.2 %, 6-5 16.2 %, 10-1 13.7 %, 11-0 11.7 %
Le gagnant avait (parties décisives) :
  le plus de cartes 87.7 %, le plus de piques 73.4 %, le 10♦ 68.0 %, le 2♠ 70.2 %
  as en moyenne : gagnant 2.79, perdant 1.21
Répartition moyenne des 11 points (les deux joueurs) : cartes 2.00, piques 2.00, 10♦ 2.00, 2♠ 1.00, as 4.00
Points moyens du gagnant : cartes 1.80, piques 1.65, 10♦ 1.36, 2♠ 0.70, as 2.79
Par partie : constructions créées 5.43, augmentations 3.76, reprises 0.71, vols 3.05, rangements préalables 0.70
  constructions ramassées par l'adversaire 0.87, ramassées par leur propriétaire 4.38
  prises 10.93, défausses 19.38, coups 40.0
Coups légaux par tour : moyenne 6.3, maximum 116
Le dernier à ramasser gagne : 71.9 % des parties décisives

Durée : 177.1 s. Résultats enregistrés dans results/stats-2026-12-21T12-20-54.json
```

