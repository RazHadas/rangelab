#!/bin/sh
# Solve every flop in a list with TexasSolver (macOS / Linux / Git Bash on Windows).
# Usage: ./run_batch.sh <flops file> <path to console_solver folder> [simple|full] [threads] [iterations] [accuracy %] [results folder] [spot] [ranges]
#   defaults: full, 8 threads, 300 iterations, accuracy 0.5 (% of the pot), results folder solver/results, spot BTN_BB
# Already-solved flops are skipped, so you can stop and restart any time.
FLOPS="$1"; SOLVER_DIR="$2"; TREE="${3:-full}"; THREADS="${4:-8}"; ITERS="${5:-300}"; ACC="${6:-0.5}"; SPOT="${8:-BTN_BB}"; RANGES="${9:-auto}"
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="${7:-$HERE/results}"
[ -z "$FLOPS" ] || [ -z "$SOLVER_DIR" ] && { echo "usage: $0 <flops file> <solver dir> [simple|full] [threads] [iterations] [accuracy %] [results folder] [spot]"; exit 1; }
FLOPS="$(cd "$(dirname "$FLOPS")" && pwd)/$(basename "$FLOPS")"   # absolute, because we cd below
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
cd "$SOLVER_DIR" || exit 1
while read B _; do
  [ -z "$B" ] && continue
  N=$(echo "$B" | tr -d ',')
  [ -s "$OUT/$N.json" ] && continue
  node "$HERE/mkinput.js" "$B" "$OUT/$N.json" --tree "$TREE" --threads "$THREADS" --iters "$ITERS" --accuracy "$ACC" --spot "$SPOT" --ranges "$RANGES" >"$OUT/$N.in"
  S=$(date +%s)
  ./console_solver -i "$OUT/$N.in" > "$OUT/$N.out" 2>&1   # full output; follow it with: tail -f <results>/<flop>.out
  tr "\b" "\n" < "$OUT/$N.out" | grep -a "Total exploit" | tail -1 > "$OUT/$N.log"
  echo "$N $(( $(date +%s) - S ))s $(cat "$OUT/$N.log")" | tee -a "$OUT/progress.txt"
done < "$FLOPS"
echo "ALL DONE" | tee -a "$OUT/progress.txt"
