# Get EV values from TexasSolver for real EV-loss grading
Labels: solver, research

## Problem
The console `dump_result` JSON has strategies only. GTO Wizard-style grading needs the EV of each action.

## Options to investigate
- [ ] Check newer TexasSolver releases / GUI export for EV output
- [ ] Patch the console source (C++): the solver already computes action utilities during best-response; add them to the dump
- [ ] Fallback: grade by frequency (current plan) and label it clearly

## Done when
`process.py` exports EV per action per hand, and the app shows “You lost X bb” for postflop mistakes.
