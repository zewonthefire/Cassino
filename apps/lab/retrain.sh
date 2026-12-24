#!/usr/bin/env bash
# Réentraîner toutes les IA après un changement de règle : réglages de regular, puis réseaux de Maître et Expérimental.
#
#   ./retrain.sh [--tag 2] [--modes "d2 d3 d4 p4"] [--games 2000000] [--generations 40]
#
# Relancer la même commande après un arrêt reprend là où elle en était. Résultats : runs/retrain-<tag>/bilan.txt.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

TAG=2 ; MODES="d2 d3 d4 p4" ; GAMES=2000000 ; GENERATIONS=40 ; POP=32 ; TUNE_GAMES=3000 ; GATE=8000 ; PAIRS=2000 ; CHECK=5000
export PYTHON="${PYTHON:-python3}"
while [ $# -gt 0 ]; do
  case "$1" in
    --tag|--modes|--games|--generations|--pop|--tune-games|--gate|--pairs|--check) var="${1#--}"; var="${var//-/_}"; printf -v "${var^^}" '%s' "$2"; shift 2 ;;
    *) echo "option inconnue : $1" >&2; exit 2 ;;
  esac
done
OUT="runs/retrain-$TAG" ; mkdir -p "$OUT"
exec 8>"$OUT/lock" ; flock -n 8 || { echo "$OUT est déjà en cours" >&2; exit 1; }
say() { echo "$(date '+%F %T') $*" | tee -a "$OUT/bilan.txt"; }
result() { grep -h 'RÉSULTAT' "$1" | tail -1 | tee -a "$OUT/bilan.txt" || true; }

for mode in $MODES; do
  players="${mode:1:1}" ; rules=khasino ; [ "${mode:0:1}" = p ] && rules=pagat
  w="w$TAG-$mode" ; start="weights/start-$mode.json" ; [ -f "$start" ] || start=../../packages/bots/weights/best.json
  old=best ; [ -f "../../packages/bots/weights/regular-$mode.json" ] && old="regular-$mode"

  # 1. Réglages de regular pour ce mode. La moyenne de la dernière génération sert de résultat.
  if [ ! -f "$OUT/$mode.weights.json" ]; then
    say "$mode : réglages de regular"
    resume="" ; [ -f "runs/$w/state.json" ] && resume=--resume
    ./kassino train --name "$w" --players "$players" --rules "$rules" --generations "$GENERATIONS" --pop "$POP" --games "$TUNE_GAMES" \
      --gate-games "$GATE" --report-games 2000 --from "$start" --sigma 0.15 --seed "7$TAG$players" $resume 8>&-
    cp "runs/$w/mean.json" "$OUT/$mode.weights.json"
  fi
  if [ ! -f "$OUT/$mode.regular.done" ]; then
    ./kassino duel --players "$players" --rules "$rules" --bots "regular:weights=$OUT/$mode.weights.json,regular:weights=$old" --pairs "$CHECK" --seed "81$players" \
      --out "$OUT/$mode.regular.jsonl" 8>&- > "$OUT/$mode.regular.txt"
    result "$OUT/$mode.regular.txt" ; touch "$OUT/$mode.regular.done"
  fi

  # 2. Réseau : parties jouées avec best, puis entraînement sur la carte graphique. Avec les parties des réglages affinés,
  #    le réseau à 3 joueurs était moins bon que l'ancien (31,0 % contre 33,9 % avec best, part normale 33,3 %).
  net="runs/nn/$mode-$TAG/train/net.json"
  if [ ! -f "$OUT/$mode.net.done" ]; then
    say "$mode : réseau"
    nn/iterate.sh --name "$mode-$TAG" --players "$players" --rules "$rules" --weights best --games "$GAMES" --epochs 6 --batch 8192 \
      --pairs "$PAIRS" --regular-pairs 500 8>&-
    touch "$OUT/$mode.net.done"
  fi

  # 3. Contre le réseau d'avant.
  if [ ! -f "$OUT/$mode.net-best.done" ]; then
    ./kassino duel --players "$players" --rules "$rules" --pairs "$PAIRS" --seed "82$players" --out "$OUT/$mode.net-best.jsonl" \
      --bots "neural:net=$net,worlds=20,top=4,weights=best,neural:net=weights/neural-$mode.json,worlds=20,top=4,weights=best" 8>&- > "$OUT/$mode.net-best.txt"
    result "$OUT/$mode.net-best.txt" ; touch "$OUT/$mode.net-best.done"
  fi
  say "$mode : terminé"
done
say "tout est terminé"
