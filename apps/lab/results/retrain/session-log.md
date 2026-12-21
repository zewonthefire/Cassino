# Réentraînement après les règles « reprise avec vol » (takeoverExtras) et « vol sans base » (stealNoBase), moteur b6809f7, 21/12/2026, heures UTC, 14 threads

| début | commande | durée | code | sortie |
|---|---|---|---|---|
| 14:16:01 | `./kassino arena --bots regular:weights=../../packages/bots/weights/best.json,regular --games 20000 --seed 501 --threads 14 --out results/retrain` | 3 s | 0 | results/retrain/old-vs-default.txt |
| 14:16:04 | `./kassino stats --bots regular:weights=../../packages/bots/weights/best.json,regular:weights=../../packages/bots/weights/best.json --games 50000 --seed 502 --threads 14` | 9 s | 0 | results/retrain/stats-old.txt |
| 14:16:13 | `./kassino train --name takeover-A --from ../../packages/bots/weights/best.json --sigma 0.15 --seed 11 --generations 50 --pop 32 --games 2000 --gate-games 4000 --report-games 1000 --threads 14 --dir runs` | 441 s | 0 | results/retrain/train-A.txt |
| 14:23:34 | `./kassino train --name takeover-B --seed 12 --generations 40 --pop 32 --games 2000 --gate-games 4000 --report-games 1000 --threads 14 --dir runs` | 361 s | 0 | results/retrain/train-B.txt |
| 14:29:35 | `./kassino arena --bots regular:weights=../../packages/bots/weights/best.json,regular:weights=runs/takeover-A/champion.json,regular:weights=runs/takeover-B/champion.json --games 20000 --seed 601 --threads 14 --out results/retrain` | 9 s | 0 | results/retrain/rr.txt |
| 14:55:27 | `./kassino arena --bots regular,regular:weights=../../packages/bots/weights/best.json,regular:weights=runs/takeover-B/champion.json,sharp:worlds=20,top=4,weights=../../packages/bots/weights/best.json,sharp:worlds=20,top=4,weights=runs/takeover-B/champion.json --games 10000 --sharp-games 500 --seed 701 --threads 14 --out results/retrain` | 129 s | 0 | results/retrain/league.txt |
