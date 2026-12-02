# How accurate is each part of RangeLab?

Short version: **short stack is exact, the math drills are exact, the 100bb preflop charts come from a
preflop solver (GTOpen) when its data is built in (otherwise hand-written approximations), and After the flop
comes from a real solver (TexasSolver) with a deliberately small game tree.**
Each section below says where the answers come from and what that means for you.

| Part of the app | Source | Trust it for |
|---|---|---|
| Train → Short stack, Short-stack charts | Heads-up push/fold Nash equilibrium, computed (`nash/`) | Exact answers and real EV per hand, in the spot it models |
| Math → Who wins | Monte Carlo simulation, 12,000 deals | Usually within 1% of the true equity |
| Math → Pot odds | Exact formulas | Exact |
| Train → After the flop | TexasSolver (open-source GTO solver), small tree, EV per hand | Solid guide to the solver's strategy in the spots solved |
| Train → Full hand | Flop and turn: TexasSolver, simplest tree; river: solved on your device | Practising whole hands; sizes are simplified (see below) |
| Train → No raise yet, Facing a raise, Facing a 3-bet, Build, Charts | GTOpen preflop solve (when built in); otherwise hand-written charts | Solver frequencies under its assumptions (see below) |
| Learn | The same solver data as the drills, read live when a lesson opens | The numbers always match the drills; the prose explains typical reasons |

## Short stack: exact Nash

- **Spot:** Small Blind against Big Blind only (everyone else folded), stacks of 5, 8, 10, 12, 15 and 20bb,
  **no antes**, no rake. The SB may only go all-in or fold; the BB may only call or fold.
- **How:** all-in equity of every hand class against every other, then fictitious play until neither side can
  gain by changing a single hand. The app stores the EV of each play for every hand at every stack.
- **Grading:** the play with the higher EV is correct. Hands whose two plays are within **0.08bb** of each other
  count as "either", because the difference is too small to matter at the table.
- **Limits:** antes, rake and more than two players change these charts. Tournament ICM (prize money) is not
  modelled, so near a pay jump the right play can be tighter than shown.
- **Scripts:** the original calculation scripts were lost when the project was first downloaded. `nash/compute.js`
  rebuilds them from the method above (equities by Monte Carlo with a fixed seed), and the **Push/fold Nash check**
  workflow compares its output with `app/src/nash_data.js` whenever `nash/` changes. Latest check (20,000 boards per
  class pair): every all-in decision agrees, and every call decision except one borderline hand (Q8s at 12bb, the
  two EVs straddle zero by under 0.4bb). The all-in EVs agree closely; call EVs for hands that are clear folds can
  differ by up to about 1bb, which never changes the right play. The app keeps the stored data.

## 100bb preflop charts: GTOpen solve

- **Source:** `app/src/preflop_data.js`, from GTOpen (Apache-2.0, github.com/MatthewPDingle/GTOpen): a 6-max,
  100bb game with 2.5bb opens, 3-bets to 3x in position and 4x out of position, 4-bets to 2.3x, up to four
  raises (so 5-bets exist), limps allowed for every seat, 5% rake capped at 3bb. Solved to GTOpen's target
  (summed best-response gap 0.0098bb; 539,338-node tree, 150 iterations, on a laptop GPU). No openly licensed dataset exists (issue #8 has the search), so
  RangeLab computes its own; `solver/preflop/` has the scripts.
- **Limps:** only the Small Blind limps in practice (35% of hands). Seats that limp under 2% of hands are shown as
  raise-or-fold: those rare limps are unconverged lines, and they are counted as raises.
- **What you get:** every hand's exact split (raise / limp / fold first in; 3-bet / call / fold facing an open;
  4-bet / call / fold when your open is 3-bet; 5-bet / call / fold when your 3-bet is 4-bet), for every opener and every
  seat behind it. In *Facing a 3-bet* the
  hands dealt are the ones you would have opened, weighted by how often. The Small Blind limps where the solver limps (#9).
- **Grading:** a play the solver uses **15% or more** of the time is correct; the result shows the full split.
- **No-rake option:** Options in the preflop drills switches to a second solve of the same game without rake (gap
  0.0088bb). Without rake the solver opens a little tighter and limps 2–4% from the early seats; the SB limps more.
- **Limits:** GTOpen's preflop model prices the flop with an equity-realisation estimate over 169 hand classes,
  not a full solve to the river, so flatting ranges and close mixes are approximate, and lines played under
  0.1% of the time are not converged. Sizes other than the ones above are not represented.
- **Without the data file** the app falls back to the original hand-written charts (`RANGE_SRC` and
  `VS_SPOTS` in `app/src/core.js`), where "mixed" hands accept either play.

## After the flop: TexasSolver, small tree

- **Spots:** BTN vs BB (all 1,755 distinct flops, full tree: raises facing a bet, check-raises and
  re-raises), and CO vs BB, SB vs BB and the BB's 3-bet pot against the Button (200 flops each, also full tree).
  No rake postflop.
- **Ranges:** BTN vs BB's first solves use the app's hand-written charts (raise hands at full weight, mixed at
  half; BB calls at full weight, call-or-fold and 3-bet-or-call at half). The other spots use the GTOpen preflop
  solve: each hand weighted by how often it takes that line (raise %, call %, 3-bet %, call-vs-3-bet %).
- **Tree:** the preflop caller never leads the flop; the preflop raiser checks or bets about 33% or 75% of the
  pot (the solver rounds to whole bb). The simple tree has no flop raises and one bet size on later streets;
  the full tree adds check-raises and re-raises on the flop, and an all-in option on the turn and river.
- **Accuracy:** each flop is solved until it is within about 0.5% of the pot of a perfect strategy
  ("exploitability"); the app shows the number for the flop you are playing.
- **Grading:** a play the solver uses **15% or more** of the time is part of its mix and counts as correct (in
  equilibrium every play in the mix earns the same). For a play it rarely uses, the app shows how many bb it gives
  up against the best play: **0.05bb or less** is correct, **up to 0.25bb** okay, more a mistake. Why not grade
  everything by EV: TexasSolver's per-action EVs come from its last iteration, not the averaged strategy shown,
  so they are noisy exactly for the plays the solver mixes. Flops without EVs use frequency only (40%+ or the
  top play correct, 15-40% okay).
- **Limits:** a small tree means the solver chooses only between the sizes it was given, so real-world
  strategies with other sizes (a 50% bet, a flop lead) are not represented. Only flops in the solved set appear.

## Full hand: flop, turn and river

- **Flop and turn** come from TexasSolver on the simplest tree (flop bets of 33% and 75% of the pot, turn
  bets of 66%, no raises after the flop except all-in), solved to about 0.5% of the pot for every flop in
  the app (4 spots × 200 flops). These are separate solves from *After the flop*, which uses a bigger tree.
- **River** is solved on your device the moment it is dealt, with Noam Brown's open-source river solver
  (MIT, compiled to WebAssembly): 150 iterations, one bet size of 66% of the pot plus all-in, usually
  within 0.1–0.3% of the pot of perfect play. It starts from both players' ranges as the flop and turn
  actions left them (every hand weighted by how often the solver would have played it that way).
- **The opponent** plays by sampling the solver's strategy for the cards it holds. You are graded at every
  decision the same way as *After the flop* (frequency, plus EV loss on the flop and turn).
- **Limits:** the caller can't lead the turn (no donk bets) and nobody raises on the turn or river except
  all-in, because the tree is small. Bet sizes are the ones listed above.

## Hand descriptions

"Top pair", "flush draw" and similar labels are worked out from your two cards and the flop. They describe the
hand; they are not used for grading.
