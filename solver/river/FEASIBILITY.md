# Full-hand mode: river solving in the browser (feasibility, issue #12)

**Verdict: feasible.** The river can be solved live in the player's browser in about a second on a mid-range
phone, accurate to under half a percent of the pot. The turn should be precomputed in the cloud.

## What was tested
- Solver: [noambrown/poker_solver](https://github.com/noambrown/poker_solver) (MIT, C++, single-threaded,
  CFR/CFR+/DCFR), pinned at `6a10442`, compiled to WebAssembly with Emscripten (`.github/workflows/river-wasm.yml`).
  Output: `river_solver.js` (69 KB) + `river_solver.wasm` (341 KB).
- River subgames on `Ks Th 7s 4d 2s` (`solver/river/*.json`):
  - `narrowed_srp`: 220 vs 260 hands, single-raised pot (stacks 9.5x pot)
  - `narrowed_3bet`: 120 vs 140 hands, 3-bet pot (stacks 4x pot)
  - `full_range`: every hand on both sides (1,081 each), the unrealistic worst case
- Algorithm DCFR. "Exploitability" = how much a perfect opponent could win, in % of the pot.

## Results

GitHub runner, native vs WebAssembly (Node), 500 iterations, two bet sizes (50% / 100%) + all-in:

| Subgame | Native | WebAssembly | Exploitability |
|---|---|---|---|
| full range | 2.37 s | 3.05 s | 0.065% |
| narrowed SRP | 0.25 s | 0.39 s | 0.045% |
| narrowed 3-bet | 0.06 s | 0.10 s | 0.018% |

Chromium on the dev laptop, with CPU throttling to imitate phones (Chrome DevTools rates):

| Setting | Laptop | Mid phone (4x) | Low-end phone (6x) | Exploitability |
|---|---|---|---|---|
| SRP, 2 sizes, 200 iterations | 1.0 s | 4.9 s | 9.8 s | 0.17% |
| SRP, 2 sizes, 100 iterations | 0.5 s | 2.8 s | 4.8 s | 0.48% |
| **SRP, 1 size (75%), 100 iterations** | **0.18 s** | **0.83 s** | **1.5 s** | **0.44%** |
| SRP, 1 size, 200 iterations | 0.24 s | 1.4 s | 2.8 s | 0.16% |
| 3-bet pot, 2 sizes, 100 iterations | 0.13 s | 0.84 s | 1.6 s | 0.31% |

(Our flop data is solved to about 1% of the pot, so 0.44% on the river is more than enough for training.)

## Design this points to
1. **Preflop:** GTOpen tables (in the app).
2. **Flop:** the precomputed TexasSolver flops (in the app).
3. **Turn:** precompute in the cloud, per flop, for the lines that reach the turn (check-check, bet-call),
   with TexasSolver `set_dump_rounds 2`; loaded on demand like the flops.
4. **River:** solve live in a Web Worker with this WebAssembly build, starting as soon as the turn action
   ends, with ranges narrowed by the actual flop and turn actions (each hand weighted by how often the
   strategy took that line). One bet size plus all-in, 100-200 iterations.
5. The opponent plays by sampling the solver's strategy at every node; the player is graded at each decision.

## Not covered yet
- Turn precompute size and time (estimate ~1 MB per flop compact; needs a test run).
- Range propagation code, Web Worker wrapper, the full-hand UI.
- A real phone measurement (throttling is an approximation).
