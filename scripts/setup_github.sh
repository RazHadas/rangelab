#!/bin/sh
# Creates a PRIVATE GitHub repo from this folder, pushes it, and opens one issue per file in issues/.
# Needs: git, and the GitHub CLI (https://cli.github.com) logged in with `gh auth login`.
# Usage (from the repo root): ./scripts/setup_github.sh [repo-name]
set -e
NAME="${1:-rangelab}"
command -v gh >/dev/null || { echo "Install the GitHub CLI first: https://cli.github.com"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Run: gh auth login"; exit 1; }

[ -d .git ] || git init -q
git add -A
git commit -qm "RangeLab: app, push/fold Nash, solver pipeline, docs and roadmap" || true
git branch -M main
gh repo create "$NAME" --private --source=. --push --description "Free poker trainer: preflop charts, exact push/fold Nash, TexasSolver postflop"

for L in setup solver app feature data research qa later your-computer needs-full-tree needs-solver-data; do
  gh label create "$L" --force >/dev/null 2>&1 || true
done

for F in issues/*.md; do
  TITLE=$(head -1 "$F" | sed 's/^# //')
  LABELS=$(sed -n '2p' "$F" | sed 's/^Labels: //; s/, */,/g')
  tail -n +4 "$F" > "${TMPDIR:-/tmp}/issue_body.md"
  gh issue create --title "$TITLE" --label "$LABELS" --body-file "${TMPDIR:-/tmp}/issue_body.md"
done
echo "Done: $(gh repo view --json url -q .url)"
