# Roadmap

## Done

- **v0.1** Preflop open trainer, equity and pot-odds drills, charts, progress (Hebrew, later English)
- **v0.2** Tips and glossary for beginners, tappable terms, welcome screen
- **v0.3** Facing-a-raise mode with fold / call / 3-bet in 5 spots
- **v0.4** Redesign: oval table with seats, chips and pot, short plain-English text, strategy bars
- **v0.5** Short-stack push/fold with exact Nash and real EV, Build-the-range mode, Today’s hand, merged Math tab
- **Solver pipeline** TexasSolver builds and runs; simple-tree batch for 20 flops started (BTN vs BB single-raised pot)

## Next: postflop (needs your computer)

1. Install TexasSolver locally and benchmark the full tree (#01, #02)
2. Solve 200 representative flops overnight (#03)
3. Process the results and add the **After the flop** mode: BTN c-bet decision, BB facing a bet (#04, #05)
4. Add check-raise spots once the full tree is solved (#06)

## After that

- Real EV loss for postflop decisions (#07)
- Solver-based preflop ranges to replace the approximate charts (#08)
- SB limp strategy (#09)
- Phone testing and layout fixes (#10)
- Hosting on GitHub Pages and installing as a phone app (PWA) (#11)

## Later

- Full-hand mode through turn and river (#12)
- More postflop spots: CO vs BTN, 3-bet pots
- Tournament ICM spots beyond heads-up push/fold
