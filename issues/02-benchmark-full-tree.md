# Benchmark one flop with the full tree
Labels: solver, your-computer

## Goal
Know how long one flop takes and how much memory it uses, before starting a long batch.

## Steps
- [ ] `cd solver && echo "Kd,7s,2c" > one.txt`
- [ ] `./run_batch.sh one.txt /path/to/TexasSolver full <cores>` (Windows: `run_batch.ps1`)
- [ ] Watch memory in Activity Monitor / Task Manager
- [ ] Comment here: seconds per flop, peak RAM, final exploitability from `results/progress.txt`

## Decide
- Peak RAM above ~80% of your memory → use `simple`, or remove the turn/river `allin` lines in `mkinput.js`
- Exploitability above 1% → raise `--iters` in `run_batch.sh`
