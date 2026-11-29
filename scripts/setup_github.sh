#!/bin/sh
# One-time GitHub setup. ALREADY RUN for github.com/RazHadas/rangelab (public), so you normally don't need it.
# Safe to run again: it skips the repo if it exists and skips issues whose title already exists.
# Needs: git, and the GitHub CLI (https://cli.github.com) logged in with `gh auth login`.
# Usage (from the repo root): ./scripts/setup_github.sh [repo-name] [--private]
set -e
NAME="${1:-rangelab}"
VIS="--public"; [ "$2" = "--private" ] && VIS="--private"
command -v gh >/dev/null || { echo "Install the GitHub CLI first: https://cli.github.com"; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Run: gh auth login"; exit 1; }

if gh repo view "$NAME" >/dev/null 2>&1; then
  echo "Repo $NAME already exists: not creating it again."
else
  [ -d .git ] || git init -q
  git add -A
  git commit -qm "RangeLab: app, push/fold Nash, solver pipeline, docs and roadmap" || true
  git branch -M main
  gh repo create "$NAME" $VIS --source=. --push --description "Free poker trainer: preflop charts, exact push/fold Nash, TexasSolver postflop"
fi

for L in setup solver app feature data research qa later your-computer needs-full-tree needs-solver-data; do
  gh label create "$L" --force >/dev/null 2>&1 || true
done

EXISTING="$(gh issue list --state all --limit 500 --json title -q '.[].title')"
for F in issues/*.md; do
  TITLE=$(head -1 "$F" | sed 's/^# //')
  if printf '%s\n' "$EXISTING" | grep -Fxq "$TITLE"; then echo "skip (exists): $TITLE"; continue; fi
  LABELS=$(sed -n '2p' "$F" | sed 's/^Labels: //; s/, */,/g')
  tail -n +4 "$F" > "${TMPDIR:-/tmp}/issue_body.md"
  gh issue create --title "$TITLE" --label "$LABELS" --body-file "${TMPDIR:-/tmp}/issue_body.md"
done
echo "Done: $(gh repo view --json url -q .url)"
