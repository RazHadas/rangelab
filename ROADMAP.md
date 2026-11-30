# Roadmap

## Done

- **v0.1** Preflop open trainer, equity and pot-odds drills, charts, progress (Hebrew, later English)
- **v0.2** Tips and glossary for beginners, tappable terms, welcome screen
- **v0.3** Facing-a-raise mode with fold / call / 3-bet in 5 spots
- **v0.4** Redesign: oval table with seats, chips and pot, short plain-English text, strategy bars
- **v0.5** Short-stack push/fold with exact Nash and real EV, Build-the-range mode, Today’s hand, merged Math tab
- **v0.6** Live on GitHub Pages, installable, works offline, own fonts, link preview and SEO (#11, #21)
- **v0.7 Postflop**
  - TexasSolver set up and benchmarked; a smaller full tree that solves in ~7 min per flop in the cloud (#1, #2)
  - EV-export build of TexasSolver (console branch + patch), built on GitHub Actions (#7)
  - **After the flop**: BTN vs BB single-raised pot, 200 flops with the full tree, graded by real EV loss:
    after a check, facing a bet, facing a check-raise (#3, #4, #5, #6)
  - Flops load on demand, so the set can grow to all 1,755 flops
- **v0.8 Preflop from a solver** (in progress): GTOpen (Apache-2.0) 6-max 100bb solve in the cloud, exact
  frequencies for every open and facing-an-open spot, SB limps (#8, #9)

- **v0.9 Full hand** (#12): play flop, turn and river against the solver. Flop + turn precomputed for all
  800 app flops (simple tree, ~0.25 MB per flop gzipped, published as a release and unpacked by the Pages
  deploy); river solved live in the browser in about 0.2 s (WebAssembly river solver)

## Running now (cloud)

- All 1,755 distinct flops for BTN vs BB with the full tree (overnight)
- New postflop spots, once the preflop solve gives their ranges: CO vs BB, SB vs BB, BB's 3-bet pot vs BTN

## Next

- Phone testing on real devices (#10)
- Re-solve BTN vs BB with the GTOpen ranges, so preflop and postflop match exactly
- Facing a 3-bet and 4-bet drills from the preflop solve

## Later

- Full hand with bigger trees (turn raises, donk bets), stored on Cloudflare R2 if Pages gets too small
- More postflop spots: BTN vs SB/BB 3-bet pots, CO vs BTN
- Tournament ICM spots beyond heads-up push/fold
