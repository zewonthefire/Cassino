#!/usr/bin/env bash
# Un tour complet du réseau : parties, entraînement, export, évaluation. Voir « Réseau de neurones » dans le README.
#
#   nn/iterate.sh --name r1 [options]
#
# Relancer la même commande après un arrêt (Ctrl+C, kill, coupure) reprend là où le tour en était.
# Tout va dans runs/nn/<name>/ ; le journal est runs/nn/<name>/log.txt.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

NAME="" ; PLAYERS=2 ; GAMES=20000 ; EPS=0.1 ; EPOCHS=10 ; BATCH=4096 ; HIDDEN=256,256 ; LR=0.001 ; EVAL_STEPS=1000
PAIRS=500 ; REGULAR_PAIRS=500 ; SEED="" ; EVAL_SEED="" ; RULES=khasino ; DEVICE=auto ; SHARD_GAMES="" ; MORE_DATA=""
THREADS="$(nproc)" ; PYTHON="${PYTHON:-python3}" ; NEURAL_OPTS="worlds=20,top=4"
WEIGHTS=best ; BOTS=""
usage() {
  cat <<USAGE
nn/iterate.sh --name NOM [--players 2|3|4] [--rules khasino|pagat] [--games $GAMES] [--bots a,b] [--eps $EPS] [--shard-games N] [--seed N]
              [--more-data "dossier dossier"] [--epochs $EPOCHS] [--batch $BATCH] [--hidden $HIDDEN] [--lr $LR] [--eval-steps $EVAL_STEPS]
              [--device auto|cpu|cuda] [--pairs $PAIRS (contre sharp)] [--regular-pairs $REGULAR_PAIRS] [--eval-seed N]
              [--neural-opts $NEURAL_OPTS] [--weights $WEIGHTS (réglages de regular : parties et choix des candidats)] [--threads $THREADS] [--python $PYTHON]
USAGE
}
while [ $# -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --name|--players|--games|--bots|--eps|--shard-games|--seed|--more-data|--epochs|--batch|--hidden|--lr|--eval-steps|--device|--pairs|--regular-pairs|--eval-seed|--neural-opts|--weights|--rules|--threads|--python)
      [ $# -ge 2 ] || { echo "$1 : valeur manquante" >&2; exit 2; }
      var="${1#--}"; var="${var//-/_}"; printf -v "${var^^}" '%s' "$2"; shift 2 ;;
    *) echo "option inconnue : $1" >&2; usage >&2; exit 2 ;;
  esac
done
[[ "$NAME" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "il faut un nom de tour simple : --name r1" >&2; exit 2; }
[[ "$PLAYERS" =~ ^[234]$ ]] || { echo "--players doit être 2, 3 ou 4" >&2; exit 2; }

# Graines tirées du nom : la même commande reprend le même tour, un autre nom donne d'autres donnes.
seed_of() { echo $(( $(printf '%s' "$1" | cksum | cut -d' ' -f1) % 1000000000 )); }
BOTS="${BOTS:-regular:weights=$WEIGHTS,regular:weights=$WEIGHTS}"
SEED="${SEED:-$(seed_of "$NAME")}" ; EVAL_SEED="${EVAL_SEED:-$(seed_of "eval-$NAME")}"

RUN="runs/nn/$NAME"
mkdir -p "$RUN"
# Un seul processus par tour. Les programmes lancés gardent le verrou : après un kill du script seul, il est
# rendu quand le programme en cours s'arrête.
exec 9>"$RUN/lock"
flock -n 9 || { echo "$RUN est déjà en cours d'utilisation (ou un programme du tour précédent finit : ps aux | grep kassino)" >&2; exit 1; }
exec > >(tee -a "$RUN/log.txt" 9>&-) 2>&1

step() { echo; echo "=== $(date '+%F %T') $* ==="; }
trap 'code=$?; [ $code -eq 0 ] || echo "=== $(date "+%F %T") arrêt (code $code) : relancer la même commande pour reprendre ==="' EXIT

step "tour $NAME : $PLAYERS joueurs, règles $RULES, ${GAMES} parties, graine $SEED, $THREADS threads"
"$PYTHON" -c 'import sys, torch, numpy; print("python %s, torch %s, numpy %s, GPU visible : %s" % (sys.version.split()[0], torch.__version__, numpy.__version__, torch.cuda.is_available()))'

step "1/3 génération"
./kassino generate --out "$RUN/data" --players "$PLAYERS" --bots "$BOTS" --games "$GAMES" --eps "$EPS" --rules "$RULES" --seed "$SEED" --threads "$THREADS" \
  ${SHARD_GAMES:+--shard-games "$SHARD_GAMES"}

step "2/3 entraînement et export"
# --more-data : dossiers de tours précédents, séparés par des espaces.
# shellcheck disable=SC2086
"$PYTHON" nn/train.py --data "$RUN/data" $MORE_DATA --out "$RUN/train" --players "$PLAYERS" --hidden "$HIDDEN" --epochs "$EPOCHS" --batch "$BATCH" --lr "$LR" \
  --eval-steps "$EVAL_STEPS" --device "$DEVICE" --seed "$SEED"

step "3/3 évaluation (mêmes donnes de chaque place, graine $EVAL_SEED)"
NEURAL="neural:net=$RUN/train/net.json,$NEURAL_OPTS,weights=$WEIGHTS"
./kassino duel --players "$PLAYERS" --bots "$NEURAL,regular:weights=best" --pairs "$REGULAR_PAIRS" --rules "$RULES" --seed "$EVAL_SEED" --threads "$THREADS" --out "$RUN/eval-regular.jsonl"
./kassino duel --players "$PLAYERS" --bots "$NEURAL,sharp:worlds=20,top=4,weights=best" --pairs "$PAIRS" --rules "$RULES" --seed "$EVAL_SEED" --threads "$THREADS" --out "$RUN/eval-sharp.jsonl"
step "terminé : réseau dans $RUN/train/net.json"
