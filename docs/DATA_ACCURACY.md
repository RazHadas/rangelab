# How accurate is each part of RangeLab?

Short version: **short stack is exact, the math drills are exact, the 100bb preflop charts are an informed
approximation, and After the flop comes from a real solver with a deliberately small game tree.**
Each section below says where the answers come from and what that means for you.

| Part of the app | Source | Trust it for |
|---|---|---|
| Train → Short stack, Short-stack charts | Heads-up push/fold Nash equilibrium, computed | Exact answers and real EV per hand, in the spot it models |
| Math → Who wins | Monte Carlo simulation, 12,000 deals | Usually within 1% of the true equity |
| Math → Pot odds | Exact formulas | Exact |
| Train → After the flop | TexasSolver (open-source GTO solver), simplified tree | Solid guide to the solver's strategy in this one spot |
| Train → No raise yet, Facing a raise, Build, Charts | Hand-written charts | A reasonable starting point, not solver output |

## Short stack: exact Nash

- **Spot:** Small Blind against Big Blind only (everyone else folded), stacks of 5, 8, 10, 12, 15 and 20bb,
  **no antes**, no rake. The SB may only go all-in or fold; the BB may only call or fold.
- **How:** all-in equity of every hand class against every other, then fictitious play until neither side can
  gain by changing a single hand. The app stores the EV of each play for every hand at every stack.
- **Grading:** the play with the higher EV is correct. Hands whose two plays are within **0.08bb** of each other
  count as "either", because the difference is too small to matter at the table.
- **Limits:** antes, rake and more than two players change these charts. Tournament ICM (prize money) is not
  modelled, so near a pay jump the right play can be tighter than shown.
- **Note:** the `nash/` folder with the calculation scripts was lost when the project was first downloaded.
  The results in `app/src/nash_data.js` are intact and were checked in code review.

## 100bb preflop charts: approximate

- **Open-raise** (`RANGE_SRC` in `app/src/core.js`) and **facing a raise** (`VS_SPOTS`) are hand-written from
  common 6-max cash-game baselines (2.5bb opens, 3-bets to 7.5–11bb).
- "Mixed" hands (two colours on the grid) are hands strong players play both ways. **Either choice is graded
  correct**, so the charts never punish a reasonable decision on a close hand.
- **What they are not:** solver output. Real solver ranges use exact frequencies, depend on rake and sizes,
  and often limp from the Small Blind (this app treats the SB as raise or fold).
- Replacing them with solver-based ranges is tracked in issue #8; an SB limp strategy in #9.

## After the flop: TexasSolver, small tree

- **Spot:** single-raised pot, Button opens 2.5bb, Big Blind calls. Pot 5.5bb, stacks 97.5bb, no rake.
- **Ranges:** taken from the app's own preflop charts, so preflop and postflop agree: BTN plays raise hands at
  full weight and mixed hands at half; BB plays call hands at full weight and call-or-fold / 3-bet-or-call hands
  at half (pure 3-bet hands are removed, since they would not be in a called pot).
- **Tree:** the BB always checks the flop (no lead). The Button checks or bets about 33% or 75% of the pot
  (the solver rounds to whole bb: 2bb or 4bb). The simple tree has no flop raises and one bet size on later
  streets; the full tree adds check-raises, re-raises, all-ins and two sizes on the turn and river.
- **Accuracy:** each flop is solved until it is within about 0.5% of the pot of a perfect strategy
  ("exploitability"); the app shows the number for the flop you are playing.
- **Grading:** by how often the solver picks your play. 40% or more, or its most common play, is **correct**;
  15–40% is **okay**; under 15% is a **mistake**. When a flop was solved with the EV-export build
  (`solver/ev-build`, issue #7), the app also shows how many bb your play gives up against the best one.
- **Limits:** a small tree means the solver chooses only between the sizes it was given, so real-world
  strategies with other sizes (a 50% bet, a flop lead) are not represented. Only flops in the solved set appear.

## Hand descriptions

"Top pair", "flush draw" and similar labels are worked out from your two cards and the flop. They describe the
hand; they are not used for grading.
