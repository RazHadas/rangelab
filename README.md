# RangeLab

A free, open poker trainer for 6-max No-Limit Hold’em cash games (100bb) and short-stack push/fold.
It runs as a single HTML page, works on phones, and keeps progress in the browser.

**Live version:** https://razhadas.github.io/rangelab/ (installable on phones: “Add to Home Screen”)

## What’s in the app today

| Area | What it does | Where the answers come from |
|---|---|---|
| Train → No raise yet | Open-raise or fold from UTG, HJ, CO, BTN, SB | Simplified baseline charts (approximate) |
| Train → Facing a raise | Fold, call or 3-bet in 5 common spots | Simplified baseline charts (approximate) |
| Train → Short stack | SB all-in or fold, BB call or fold, 5–20bb | **Exact** heads-up Nash equilibrium, with real EV per hand |
| Build | Paint a range on the 13×13 grid, get a score | Same charts as above |
| Today’s hand | One fixed hand per day, streak counter | Same charts as above |
| Math | Guess equity (Monte Carlo) and pot-odds / outs quiz | Exact math |
| Charts, Progress | Every chart, accuracy by seat and spot, most-missed hands | — |

Read [docs/DATA_ACCURACY.md](docs/DATA_ACCURACY.md) before trusting any chart. In short: the short-stack
mode is exact, the 100bb preflop charts are an informed approximation, and the postflop data (in progress)
comes from TexasSolver with a simplified game tree.

## Repository layout

```
app/        The app. index.html is the built file; edit app/src/* and run app/build.py
solver/     Scripts that run TexasSolver on many flops and turn the output into app data
nash/       The push/fold Nash calculation (equity table + fictitious play)
docs/       Accuracy notes and design decisions
issues/     One file per GitHub issue (created automatically by scripts/setup_github.sh)
scripts/    One-time GitHub setup
ROADMAP.md  What’s done, what’s next
```

## Quick start

```bash
# rebuild the app after changing anything in app/src
python app/build.py
# then open app/index.html in a browser
```

To create the private GitHub repo with all issues: see [scripts/README.md](scripts/README.md).
To run the solver on your own computer: see [solver/README.md](solver/README.md).

## Credits and licenses

- [TexasSolver](https://github.com/bupticybee/TexasSolver) (AGPL-3.0) is used as an external tool.
  It is not bundled here; the scripts call it from wherever you install it.
