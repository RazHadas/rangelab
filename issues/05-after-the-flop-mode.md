# Build the “After the flop” training mode
Labels: app, feature

## Goal
A fourth Train mode using `POST` data: BTN after BB checks (check / bet 33% / bet 75%), and BB facing each bet (call / fold, plus raise with the full tree).

## Details
- Table shows the 3 flop cards in the middle, pot 5.5bb, BTN and BB active, others folded
- Sample a flop, a role, and a hand weighted by preflop range weight; 50% of the time pick hands the solver mixes
- Grade by solver frequency of the chosen action: ≥40% or the top action = Correct; 15–40% = Okay; under 15% = Mistake
- Feedback: the solver’s percentages for each action, a plain-English description of the hand (top pair, flush draw…),
  and the range-wide bet frequency on this flop
- Chart: 13×13 grid where each cell is split by action share (averaged over the hand’s suit combos)
- Add terms to the word list: c-bet, flop texture, top pair, overpair, draw
- Track accuracy by node type in Progress

## Done when
Works on phone and desktop, all 20+ flops load, grading matches `POST` frequencies.
