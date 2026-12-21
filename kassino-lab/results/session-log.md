# Journal de la session de simulations — règle R15 avec vols enchaînés (21/12/2026, heures UTC)

Les runs précédents (vols sans enchaînement) sont dans runs/nochain-* et results/nochain/.

| début | commande | durée | code | sortie |
|---|---|---|---|---|
| 11:37:51 | `./kassino arena --bots random,rookie,casual,regular --games 20000 --seed 101` | 10 s | 0 | results/base-heuristic.txt |
| 11:38:01 | `./kassino arena --bots casual,regular,sharp --games 1500 --seed 102` | 123 s | 0 | results/base-sharp.txt |
| 11:40:04 | `./kassino train --name v1 --seed 1 --generations 42 --pop 32 --games 2000 --gate-games 4000 --report-games 1000` | 335 s | 0 | results/train-v1.txt |
| 11:45:39 | `./kassino train --name v2 --from zero --seed 2 --generations 48 --pop 32 --games 2000 --gate-games 4000 --report-games 1000` | 369 s | 0 | results/train-v2.txt |
| 11:51:48 | `./kassino train --name v3 --seed 3 --generations 30 --pop 48 --games 2000 --gate-games 4000 --report-games 1000` | 327 s | 0 | results/train-v3.txt |
| 11:57:15 | `./kassino arena --bots regular:weights=runs/v1/champion.json,regular:weights=runs/v2/champion.json,regular:weights=runs/v3/champion.json --games 20000 --seed 201` | 8 s | 0 | results/rr-champions.txt |
| 11:57:23 | `./kassino train --name best --from runs/v3/champion.json --sigma 0.08 --pool runs/v1/champion.json,runs/v2/champion.json,runs/v3/champion.json,default --seed 4 --generations 32 --pop 32 --games 4000 --gate-games 8000 --report-games 2000` | 489 s | 0 | results/train-best.txt |
| 12:05:32 | `./kassino arena --bots random,rookie,casual,regular,regular:weights=runs/v1/champion.json,regular:weights=runs/v2/champion.json,regular:weights=runs/v3/champion.json,regular:weights=runs/best/champion.json,regular:weights=runs/nochain-best/champion.json,sharp,sharp:weights=runs/best/champion.json --games 20000 --sharp-games 600 --seed 777` | 526 s | 0 | results/league.txt |
| 12:14:18 | `./kassino arena --bots sharp:worlds=5,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 10 s | 0 | results/sharp-worlds-5.txt |
| 12:14:28 | `./kassino arena --bots sharp:worlds=10,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 18 s | 0 | results/sharp-worlds-10.txt |
| 12:14:46 | `./kassino arena --bots sharp:worlds=20,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 32 s | 0 | results/sharp-worlds-20.txt |
| 12:15:18 | `./kassino arena --bots sharp:worlds=40,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 64 s | 0 | results/sharp-worlds-40.txt |
| 12:16:22 | `./kassino arena --bots sharp:worlds=20,top=4,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 24 s | 0 | results/sharp-worlds-20-top-4.txt |
| 12:16:46 | `./kassino arena --bots sharp:worlds=20,top=10,weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 800 --seed 303` | 39 s | 0 | results/sharp-worlds-20-top-10.txt |
| 12:17:25 | `./kassino stats --bots regular:weights=runs/best/champion.json,regular:weights=runs/best/champion.json --games 200000 --seed 404` | 30 s | 0 | results/stats-regular.txt |
| 12:17:55 | `./kassino stats --bots sharp:weights=runs/best/champion.json,sharp:weights=runs/best/champion.json --games 2500 --seed 405` | 179 s | 0 | results/stats-sharp.txt |
| 12:21:13 | `./kassino train --name best --resume --generations 52` | 356 s | 0 | results/train-best-resume.txt |
