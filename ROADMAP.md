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
- **v0.8 Preflop from a solver**: GTOpen (Apache-2.0) 6-max 100bb solve with up to four raises and 5% rake,
  exact frequencies for every open, facing-an-open and facing-a-3-bet spot, SB limps (#8, #9)
- **v0.9 Full hand** (#12): play flop, turn and river against the solver. Flop + turn precomputed for all
  800 app flops (simple tree, ~0.25 MB per flop gzipped, published as a release and unpacked by the Pages
  deploy); river solved live in the browser in about 0.2 s (WebAssembly river solver)
- **v0.10 Learning**: UI review fixes (buttons above the tab bar, desktop two-column Train, contrast, icons);
  Facing a 3-bet drill; Learn tab with 15 lessons built on the solver data; drill picker with a suggested
  order and a "what next" prompt after 20 hands; 1,713 BTN vs BB flops; push/fold Nash scripts rebuilt (`nash/`)

## Running now (cloud)

- The last 42 BTN vs BB flops (1,713 of 1,755 are in the app)
- CO vs BB, SB vs BB and the 3-bet pot re-solved with the full tree, so facing a bet you can also raise

## Next

- Phone testing on real devices (#10)
- Re-solve BTN vs BB with the GTOpen ranges, so preflop and postflop match exactly
- Full hand for every BTN vs BB flop, and with a bigger tree (turn raises, donk bets): needs storage beyond
  GitHub Pages' 1 GB, such as Cloudflare R2
- Lessons for the turn and river, built on full-hand data

## Later

- Facing a 4-bet drills, if the preflop data supports them
- More postflop spots: BTN vs SB/BB 3-bet pots, CO vs BTN
- Tournament ICM spots beyond heads-up push/fold
