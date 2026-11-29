# Running the solver on your computer

The app’s postflop mode uses [TexasSolver](https://github.com/bupticybee/TexasSolver), a free open-source GTO solver.
The spot: **BTN opens 2.5bb, BB calls**, pot 5.5bb, stacks 97.5bb. Ranges are taken from the app’s own charts,
so preflop and postflop stay consistent.

## 1. Install
- **Recommended (Windows): the EV build.** In this repo's Actions tab, open the latest successful
  *Build TexasSolver with EV export* run and download `console_solver-ev-windows`, or run
  `gh run download -R RazHadas/rangelab -n console_solver-ev-windows -D C:\tools\TexasSolver-ev`.
  It is TexasSolver's console branch plus `ev-build/patch_upstream.py`: identical strategies to the official
  release (checked bit for bit), about 10% slower, and it also writes each hand's EV per action, which the app
  uses to show "You lost X bb" (issue #7).
- Or the official release for your system: https://github.com/bupticybee/TexasSolver/releases.
  You need the folder that contains `console_solver` (`console_solver.exe` on Windows). No EVs.
- Install [Node.js](https://nodejs.org) (any recent version) and Python 3.

## 2. Pick the flops
`flops_200.txt` holds 200 flops spread evenly across all 1,755 distinct flops (`flops_all.txt`, with weights).
To make a different size: `python gen_flops.py 100`.

## 3. Run
macOS / Linux:
```bash
./run_batch.sh flops_200.txt /path/to/TexasSolver full 8
```
Windows (PowerShell):
```powershell
.\run_batch.ps1 -Flops flops_200.txt -SolverDir C:\path\to\TexasSolver -Tree full -Threads 8
```
- `simple` = the BB checks, the BTN checks or bets 33% / 75%, the BB calls or folds; one bet size on the turn and river.
- `full` = adds the BB check-raise and BTN re-raise on the flop; turn and river get one bet size plus all-in.
  (TexasSolver's raise cap is fixed at 4. A tree with two sizes and sized raises on every street needed 20GB and
  did not finish one flop in over an hour, so later streets are kept small. The app only trains flop decisions.)
- Threads: use your number of CPU threads.
- Results go to `solver/results/`. Progress is in `results/progress.txt`; the full solver output of the flop being
  solved is in `results/<flop>.out` (`tail -f` it to watch). You can stop and restart; finished flops are skipped.

Measured on an i7-10850H (12 threads): the simple tree takes about 1 minute per flop to reach ~1% exploitability.
Do one flop first (issue #2) to measure the full tree on your machine.

## 4. Turn results into app data
```bash
python process.py          # writes app/src/post_data.js
python ../app/build.py     # rebuilds app/index.html
```
Raw `results/*.json` files are big; keep them out of git (see `.gitignore`) and commit only `app/src/post_data.js`.

## Files
| File | What it does |
|---|---|
| `mkinput.js` | Writes the solver input for one flop (ranges, bet sizes, accuracy) |
| `run_batch.sh` / `run_batch.ps1` | Solves a list of flops one after another |
| `process.py` | Extracts the BTN c-bet node, BB facing each bet, and (full tree) BTN facing a check-raise |
| `gen_flops.py` | Lists all 1,755 distinct flops with their weights and writes an even subset |
| `results_simple/` | Flops already solved here with the simple tree (1 core, 3GB) |
| `ev-build/` | Builds the EV-export solver (CMake + patch); built on Windows by `.github/workflows/build-solver.yml` |
