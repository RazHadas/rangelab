# Running the solver on your computer

The app’s postflop mode uses [TexasSolver](https://github.com/bupticybee/TexasSolver), a free open-source GTO solver.
The spot: **BTN opens 2.5bb, BB calls**, pot 5.5bb, stacks 97.5bb. Ranges are taken from the app’s own charts,
so preflop and postflop stay consistent.

## 1. Install
- Download the latest release for your system from https://github.com/bupticybee/TexasSolver/releases
  and unzip it. You need the folder that contains `console_solver` (`console_solver.exe` on Windows).
- Install [Node.js](https://nodejs.org) (any recent version) and Python 3.

## 2. Pick the flops
`flops_200.txt` holds 200 flops spread evenly across all 1,755 distinct flops. `flops_starter.txt` holds the 20 used in the
first test batch. To make a different size: `python gen_flops.py 100`.

## 3. Run
macOS / Linux:
```bash
./run_batch.sh flops_200.txt /path/to/TexasSolver full 8
```
Windows (PowerShell):
```powershell
.\run_batch.ps1 -Flops flops_200.txt -SolverDir C:\path\to\TexasSolver -Tree full -Threads 8
```
- `full` = complete tree with check-raises (needs ~16GB+ RAM). `simple` = small tree (~2.5GB RAM).
- Threads: use your number of CPU cores.
- Results go to `solver/results/`. Progress is in `results/progress.txt`. You can stop and restart; finished flops are skipped.

Rough timing for the *simple* tree: 107 s per flop on 1 core. Expect the full tree with 8 cores to take 1–5 minutes per flop.
Do one flop first (issue #02) to measure.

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
