# Add check-raise spots (needs the full tree)
Labels: app, feature, needs-full-tree

## Goal
Two more decisions from the full-tree data: BB raising a c-bet, and BTN facing that raise (fold / call / re-raise).
`process.py` already exports these as `vsBet` (with RAISE in the actions) and `vsRaise`.

## Steps
- [ ] Confirm `vsRaise` is present after processing full-tree results
- [ ] Add the role to the After-the-flop sampler and buttons
- [ ] Explain in one line what a check-raise is (word list + tip)
