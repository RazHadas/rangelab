# Solve the 200-flop set overnight
Labels: solver, your-computer

## Goal
Solver data for 200 flops spread over all board types.

## Steps
- [ ] Delete `results/Kd7s2c.*` from the benchmark (or keep it; it will be skipped)
- [ ] `./run_batch.sh flops_200.txt /path/to/TexasSolver full <cores>`
- [ ] Let it run (can be stopped and restarted; finished flops are skipped)
- [ ] Check `results/progress.txt`: every line should show exploitability under ~1%

## Time estimate
(seconds per flop from #02) × 200. Example: 2 minutes × 200 = about 7 hours.
