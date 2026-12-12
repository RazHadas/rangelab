# RangeLab

A free, open poker trainer for 6-max No-Limit Hold’em cash games (100bb) and short-stack push/fold.
It runs as a single HTML page, works on phones, and keeps progress in the browser.

**Live version:** https://razhadas.github.io/rangelab/ (installable on phones: “Add to Home Screen”)

**Free guides:** [preflop charts](https://razhadas.github.io/rangelab/preflop-charts/) · [3-bet chart](https://razhadas.github.io/rangelab/3-bet-chart/) · [push/fold chart](https://razhadas.github.io/rangelab/push-fold-chart/) · [pot odds chart](https://razhadas.github.io/rangelab/pot-odds-chart/) · [poker outs](https://razhadas.github.io/rangelab/poker-outs/) · [rule of 2 and 4](https://razhadas.github.io/rangelab/rule-of-2-and-4/) · [hand rankings](https://razhadas.github.io/rangelab/hand-rankings/) · [positions](https://razhadas.github.io/rangelab/poker-positions/) · [glossary](https://razhadas.github.io/rangelab/glossary/)

## What’s in the app today

Train opens on a **drill picker** (one card per drill, with your accuracy) and resumes your last drill.

| Area | What it does | Where the answers come from |
|---|---|---|
| Train → No raise yet | Raise, limp (SB) or fold, from every seat | GTOpen 6-max 100bb preflop solve |
| Train → Facing a raise | 3-bet, call or fold against an open, 15 spots | GTOpen preflop solve |
| Train → Facing a 3-bet | 4-bet, call or fold after your open is 3-bet, 15 spots | GTOpen preflop solve |
| Train → Facing a 4-bet | 5-bet, call or fold after your 3-bet is 4-bet, 15 spots | GTOpen preflop solve |
| Train → Short stack | SB all-in or fold, BB call or fold, 5–20bb | Heads-up Nash equilibrium, with EV per hand |
| Train → After the flop | Flop decisions in 4 spots: BTN vs BB (all 1,755 flops), CO vs BB, SB vs BB, 3-bet pot (200 each) | TexasSolver, EV per hand |
| Train → Full hand | Play flop, turn and river against the solver | TexasSolver (flop, turn) + river solved in the browser |
| Learn | 20 lessons with worked hands from the solver data; all the charts | Same data as the drills |
| Build, Math, Progress | Paint a range; equity and pot-odds quizzes; accuracy by drill and spot | Same data; exact math |

Read [docs/DATA_ACCURACY.md](docs/DATA_ACCURACY.md) for what each source assumes and how far to trust it.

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

To run the solver on your own computer: see [solver/README.md](solver/README.md).

## Credits and licenses

RangeLab's own code is released under the [MIT License](LICENSE). Third-party parts keep their own licenses:

- [TexasSolver](https://github.com/bupticybee/TexasSolver) (AGPL-3.0) is used as an external tool.
  It is not bundled here; the scripts call it from wherever you install it.
- [GTOpen](https://github.com/MatthewPDingle/GTOpen) (Apache-2.0) computes the preflop data (`solver/preflop/`).
- [poker_solver](https://github.com/noambrown/poker_solver) by Noam Brown (MIT) solves the river in Full hand,
  compiled to WebAssembly (`app/river/`, with its license).
