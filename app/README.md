# The app

`index.html` is a single self-contained page (no server needed). It is **generated**: edit the files in `src/`, then run

```bash
python app/build.py
```

| File | Contents |
|---|---|
| `src/shell.html` | Page structure and all CSS (light and dark themes) |
| `src/core.js` | Poker logic with no UI: range charts, hand sampling, 7-card evaluator, Monte Carlo equity, odds questions. Also runs in Node, which the solver scripts use |
| `src/nash_data.js` | Push/fold EVs per hand and stack size (from `nash/`) |
| `src/post_data.js` | Postflop solver data (created by `solver/process.py`; optional) |
| `src/ui.js` | Everything on screen: trainer, table drawing, Build mode, Today’s hand, Math, Charts, Progress, word list |

## Where to change things
- **A range chart:** `RANGE_SRC` (open-raise) and `VS_SPOTS` (facing a raise) in `core.js`. Notation: `22+`, `A2s+`, `KTo`, `JJ`.
- **Wording of tips and explanations:** `SEAT_TIP`, `VS_REASON`, `GLOSSARY` in `ui.js`.
- **Colors and fonts:** CSS variables at the top of `shell.html` (three blocks: light, dark by system setting, dark by toggle).

Progress is saved under the `rangelab.v1` key in the browser’s localStorage.
