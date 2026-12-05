# Hand Replays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An "Example hands" section in the Learn tab that replays teaching hands (heads-up, with solver frequencies) and
famous tournament hands (any number of players, win % only), showing each player's cards and win % at their seat.

**Architecture:** Hands are authored as small JSON scripts in `hands/`. A Playwright "freezer" opens a site build that has
the full-hand data, injects `hands/compute.js`, replays every script with a fixed seed, checks it, and writes all numbers
into `app/src/hands_data.js`. The app only renders frozen data (`app/src/replay.js`), so replays open instantly offline.

**Tech Stack:** Plain JS (no framework), Python `app/build.py`, Node 22 + Playwright 1.61.1 for the freezer and e2e tests.

**Spec:** `docs/superpowers/specs/2026-12-04-hand-replays-design.md`

## Global Constraints

- Authoring rule: every teaching-hand action has solver frequency ≥ 15% (the app's `PRE_MIX` / grading threshold) unless the step has `"mistake": true`, and then its text says so.
- Teaching hands use only spots BTN_BB, CO_BB, SB_BB (and BTN_BB_3B) and boards present in `fh/index.json`; bet sizes from the tree.
- Famous hands: `kind: "famous"`, at least two public `sources` agreeing on cards and actions; no photos, logos, video or copied text; on screen: "Tournament hand: no solver comparison (multiway / short stacks / prize money)."
- Every hand must say when a good decision lost or a bad one won (no results-based teaching).
- All numbers frozen at build time: 20,000 iterations hand-vs-hand / N-player before the river, exact on the river; 3,000 for vs-range; fixed seed. The app never solves for replays.
- Each step renders in under ~300 ms on a phone; layout works at 390px with no horizontal scroll, light and dark.
- `app/content/` is not in the repo (video production data, #77): authored hands live in `hands/`, not there.

## Review Focus

- A famous hand with 6 seats at 390px: side-seat cards and bars must not overlap the board, pot or bet chips (Task 5 test checks bounding boxes).
- Back on the first step and Next on the last: buttons disabled, nothing breaks (Task 5 test).
- A link to `#learn/hands/<unknown-id>`: falls back to the hand list, no error (Task 5 test).
- Rounded win % of all live players sums to 100 (±1), including split pots on the river (Task 1 and Task 3 tests).
- A player who folds: cards greyed, no %, and stays greyed on later steps and when stepping Back (Task 5 test).

---

### Task 1: N-player equity in core.js

**Files:**
- Modify: `app/src/core.js` (add after `equity`, ~line 175; add to `module.exports`)
- Create: `tests/unit/equity.test.js`
- Modify: `.github/workflows/e2e.yml` (run unit tests before Playwright)

**Interfaces:**
- Produces: `equityMulti(hands: number[][], board: number[], iters: number, rng?: () => number) -> number[]` — each player's share of the pot in % (floats, sum 100). Cards are ints 0-51 (`rank*4+suit`, as `eval7`). Ties split. With 5 board cards it is exact (no sampling); with 4, enumerate the river; otherwise Monte Carlo with `rng` (default `Math.random`).

- [ ] **Step 1: Write the failing tests** (plain Node, `assert`, no framework; print `PASS name` / `FAIL name`, exit 1 on failure)

```js
const C = require("../../app/src/core.js"), assert = require("assert");
const c = s => s.match(/../g).map(x => "23456789TJQKA".indexOf(x[0]) * 4 + "cdhs".indexOf(x[1]));
// AA vs KK preflop is ~81/19
const pre = C.equityMulti([c("AsAh"), c("KsKh")], [], 20000);
assert(Math.abs(pre[0] - 81.5) < 1.5);
// river is exact: board makes a straight for both -> 50/50
assert.deepStrictEqual(C.equityMulti([c("2c3d"), c("4c5d")], c("6h7s8d9cTh"), 1).map(Math.round), [50, 50]);
// three players, shares sum to 100
const three = C.equityMulti([c("AsAh"), c("KsKh"), c("QsQh")], c("2c7d9h"), 5000);
assert(Math.abs(three.reduce((a, b) => a + b, 0) - 100) < 1e-6);
// turn is enumerated: same result for any rng
assert.deepStrictEqual(C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9cJd"), 1, () => 0.1), C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9cJd"), 1, () => 0.9));
```

- [ ] **Step 2: Run to verify it fails** — `node tests/unit/equity.test.js` → `TypeError: C.equityMulti is not a function`.
- [ ] **Step 3: Implement `equityMulti`** in `core.js` using `eval7`; export it.
- [ ] **Step 4: Run to verify it passes** — `node tests/unit/equity.test.js` → all PASS, exit 0.
- [ ] **Step 5: CI** — in `e2e.yml`, before "Local build", add a step `node tests/unit/equity.test.js` (later tasks append their unit files to the same step).
- [ ] **Step 6: Commit** — `git commit -m "Add N-player equity (equityMulti) with unit tests"`

### Task 2: Hand script format and validator

**Files:**
- Create: `hands/README.md` (the format below, ≤ 40 lines), `hands/validate.js`
- Create: `tests/unit/hands-validate.test.js`

**Interfaces:**
- Produces: the authored script shape (one file per hand, `hands/<id>.json`):

```json
{ "id": "defend-k72", "kind": "teaching", "title": "Defend vs a c-bet", "level": "Beginner",
  "lesson": "defend", "drill": "hand", "spot": "BTN_BB",
  "event": null, "blinds": null,
  "seats": [ { "seat": "BTN", "name": null, "stack": 100, "cards": "KsQs" },
             { "seat": "BB",  "name": null, "stack": 100, "cards": "9h7h" } ],
  "board": "Kd7c2h5s9d",
  "steps": [ { "street": "pre", "actor": "BTN", "action": "raise 2.5", "text": "…" },
             { "street": "flop", "actor": "BB", "action": "check", "text": "…" },
             { "street": "flop", "actor": "BTN", "action": "bet 1.8", "text": "…", "mistake": false } ] }
```
  Actions: `fold`, `check`, `call`, `bet X`, `raise X` (X = total bb on this street), `allin`. Famous hands: `kind: "famous"`, `spot: null`, `event`, `blinds` (e.g. `"10k/20k/20k ante"`), `name` per seat, stacks in bb, `sources: [url, url]`.
- Produces: `validateHand(h: object) -> string[]` (empty = valid), exported via `module.exports`; CLI `node hands/validate.js hands/*.json` prints errors and exits 1 if any.

- [ ] **Step 1: Write the failing tests** — load a valid fixture (inline object like above) and assert `[]`; then each mutation yields an error containing the quoted word:
  duplicate card across seats/board → `"duplicate"`; actor out of turn order → `"turn order"`; bet larger than remaining stack → `"stack"`; board with a street's cards missing for a step on that street → `"board"`; famous hand with < 2 sources → `"sources"`; teaching hand with spot not in `["BTN_BB","CO_BB","SB_BB","BTN_BB_3B"]` → `"spot"`.
- [ ] **Step 2: Run to verify it fails** — `node tests/unit/hands-validate.test.js` → module not found.
- [ ] **Step 3: Implement `validateHand`** in `hands/validate.js`. Turn order: preflop starts left of the big blind (UTG..BB; heads-up teaching hands start with the opener), postflop starts with the first live seat after the button; skip folded and all-in seats.
- [ ] **Step 4: Run to verify it passes**; add the file to the CI unit step.
- [ ] **Step 5: Commit** — `git commit -m "Hand script format and validator"`

### Task 3: Freezer (compute in the page, write hands_data.js)

**Files:**
- Create: `hands/compute.js` (injected into the page; uses the app's globals)
- Create: `hands/freeze.js` (Node + Playwright driver)
- Create: `app/src/hands_data.js` (generated; committed)

**Interfaces:**
- Consumes: `validateHand` (Task 2); `equityMulti` (Task 1); page globals from `hand.js`: `fhLoad(spot, board)`, `comboCards`, `cardStr`, `stratOf`, `equityVsRange`, `spotMeta`, `FH.worker`, `RIVER_SIZES`, `RIVER_ITERS`, preflop `openFreq` / `vsFreq`.
- Produces: `window.computeHand(script) -> Promise<FrozenHand>` in `compute.js`, and `app/src/hands_data.js` containing `const HANDS = [FrozenHand, ...];` where FrozenHand = the script plus, on every step:
  `eq: {SEAT: number}` (rounded %, live players only, sum 100±1), `folded: string[]` (seats out after this step), `pot: number` (bb, after the action),
  and on teaching hands where the actor has a decision: `solver: [[label, pct], ...]` (every action at that node, in `postOrder` order), `rangeEq: number` (actor vs opponent's range), `need: number|null` (pot-odds % when facing a bet).
- CLI: `node hands/freeze.js <base url with fh/> [ids...]` → writes `app/src/hands_data.js`, prints one line per hand, exits 1 on any error.

- [ ] **Step 1: Write the failing check** — `tests/unit/hands-data.test.js`: if `app/src/hands_data.js` exists, `eval` it and assert for every hand and step: `eq` sums to 100±1 over live seats, folded seats have no `eq`, teaching steps with `solver` have the scripted action's pct ≥ 15 unless `mistake`, famous hands have no `solver`. (Run now: fails because the file doesn't exist; make the test fail on a missing file.)
- [ ] **Step 2: Implement `computeHand`** in `hands/compute.js`, mirroring `hand.js`: preflop frequencies like `preOptions`/`rangeAction`; flop setup like `goFlop` (ranges `W` from `f.R` and node hand lists); node lookup like `curNode`; range narrowing like `handApply`; river like `solveRiver` (same worker message, `RIVER_ITERS`, `RIVER_SIZES`, then `riverNode`). TV `eq` from `equityMulti` (20,000 iters before the river). `rangeEq` from `equityVsRange(..., 3000)`. Seed: the freezer replaces `Math.random` with `seededRng(hash(id))` from `hand.js` before each hand. Throw an Error naming the step when a board/node/size is missing or the threshold rule fails.
- [ ] **Step 3: Implement `freeze.js`** — run `validateHand` on every `hands/*.json` first; launch Chromium with service workers blocked, open the base URL, `addScriptTag` `hands/compute.js`, call `computeHand` per script, write `const HANDS = ` + JSON + `;` (stable key order, one hand per line).
- [ ] **Step 4: Run against a site with fh data** — stage as in the PR #79 test (download release `fullhand-data`, untar into `<site>/fh`, write `fh/index.json`, serve on a free port), or use the live site; with one temporary sample hand: `node hands/freeze.js http://127.0.0.1:<port>/index.html` → `1 hand frozen`; `node tests/unit/hands-data.test.js` → PASS.
- [ ] **Step 5: Commit** (sample hand + generated file) — `git commit -m "Hand freezer: compute solver lines and equities once, write hands_data.js"`

### Task 4: Embed hands in the build

**Files:**
- Modify: `app/build.py:13-18` (embed `app/src/hands_data.js` if present, else `const HANDS = [];`), add `app/src/replay.js` to the `/*UI*/` concatenation after `learn.js`.

**Interfaces:**
- Produces: global `HANDS` in the page; `replay.js` loaded (empty file allowed until Task 5).

- [ ] **Step 1:** Edit `build.py` as above; create an empty `app/src/replay.js`.
- [ ] **Step 2: Verify** — `py app/build.py` then `grep -c "const HANDS" app/index.html` → `1`; with the file renamed away, rebuild still prints `Built app/index.html`.
- [ ] **Step 3: Commit** — `git commit -m "Build: embed frozen hands"`

### Task 5: Replay screen

**Files:**
- Create/fill: `app/src/replay.js`
- Modify: `app/src/learn.js:372-380` (`renderLearn`: an "Example hands" card above the lesson list; route `#learn/hands` and `#learn/hands/<id>`)
- Modify: `app/src/shell.html` (CSS next to `.seat .vcards`)
- Create: `tests/e2e/hand-replays.test.js`; Modify: `tests/e2e/run.js` (add `["hand-replays"]`, no fh needed)

**Interfaces:**
- Consumes: `HANDS`; `cardHTML`, `SLOTS`, `SEATS`, `chipPos`, `dealerHTML` (ui.js); `.seat .vcards` styles (from PR #80).
- Produces: `renderHands(sub: string|undefined)` called by `renderLearn` when the hash is `#learn/hands[/id]`; `replayHTML(hand, stepIndex) -> string`.

Screen (spec "Screen"): header "Hand N · title", "Step i/n", Back/Next buttons; the table (reuse `.table`, `.oval`, `.seat`, `.board`, `.pot`) rotated so the first `seats` entry sits at the bottom; under every seat: its two cards (`.vcards`) and a bar + number (`.seat .eqbar`, width = eq %, the highest bar uses `--accent`); folded seat: `.seat.folded`, cards at 0.38 opacity, no bar. Below the table: the action line ("BTN bets 4bb."), then teaching: solver line ("Solver: bet 66% · check 34%") and "BB's view: 41% vs Button's range → needs 30% to call"; famous: the fixed note from Global Constraints and the event/blinds line; then the step text; on the last step, links to the lesson (`#learn/<lesson>`) and drill (`startDrill(drill)`). List page: two groups "Teaching hands" / "Famous hands", each item title + level (+ event).

- [ ] **Step 1: Write the failing e2e test** (pattern of `welcome-picker.test.js`; inject a fixture by setting `window.HANDS` is not possible after load, so the test uses the committed `hands_data.js`): at 390x844 light and dark —
  `list_shows_both_groups` (once famous hands exist; until then only "Teaching hands"); open the first hand: `seat_cards_and_bars_present` (every live seat has 2 `.vcards .card` and an `.eqbar`); `back_disabled_on_first`, `next_disabled_on_last` after clicking Next n-1 times; `folded_seat_greyed` and still greyed after one Back; `no_overlap` (no `.seat` bounding box intersects `.board` or `.pot`; `document.documentElement.scrollWidth <= 390`); `bad_id_falls_back` (`#learn/hands/nope` shows the list); no page errors.
- [ ] **Step 2: Run to verify it fails** — `py app/build.py`, serve `app/` on a free port, `node tests/e2e/hand-replays.test.js http://127.0.0.1:<port>/index.html` → FAIL lines.
- [ ] **Step 3: Implement** `renderHands` / `replayHTML`, the `renderLearn` route and the CSS.
- [ ] **Step 4: Run to verify it passes**, then the whole local suite: `node tests/e2e/run.js http://127.0.0.1:<port>/index.html --no-fh` → `all passed`. Look at a 390px screenshot of a 2-seat and (fixture) 6-seat hand.
- [ ] **Step 5: Commit** — `git commit -m "Learn: Example hands replay screen"`

### Task 6: Teaching hands (6-8)

**Files:**
- Create: `hands/<id>.json` × 6-8; regenerate `app/src/hands_data.js`; remove the Task 3 sample if not one of them.

One hand per lesson: `pot-odds`, `cbet`, `defend`, `bet-size`, `quick-math`, `ev`, `position` (preflop-only from `RFI_FREQ`), optionally `check-raise` (only if a BTN_BB board in `fh/index.json` has a check-raise node; flop data is the simple tree, so most boards have none — skip otherwise). Pick boards from `fh/index.json` and sizes from the tree; at least one hand where the right decision loses at showdown and the text says so. Texts: 1-3 short sentences per step, plain words, numbers only where they decide the step.

- [ ] **Step 1:** Write the scripts; `node hands/validate.js hands/*.json` → no errors.
- [ ] **Step 2:** Freeze: `node hands/freeze.js <url with fh>` → `N hands frozen`; `node tests/unit/hands-data.test.js` → PASS. If a step fails the 15% rule, change the action (or mark `mistake` and say so in the text) — never edit numbers by hand.
- [ ] **Step 3:** Rebuild, run the e2e suite, read every hand on a 390px screen once.
- [ ] **Step 4: Commit** — `git commit -m "Add N teaching hands"`

### Task 7: Famous hands (3-4)

**Files:**
- Create: `hands/<id>.json` × 3-4 (`kind: "famous"`); regenerate `app/src/hands_data.js`.

Pick well-known televised tournament hands that mix pro decision-making and drama (a hero call, a big laydown, a cooler with a lesson). For each: confirm cards, action order, stacks and blinds/ante in two independent public reports and list both in `sources`; write our own text (what each player could know, pot odds, what the win % shows that they couldn't see). Real names only as factual description.

- [ ] **Step 1:** Research and write the scripts; `node hands/validate.js hands/*.json` → no errors.
- [ ] **Step 2:** Freeze and run `node tests/unit/hands-data.test.js` → PASS.
- [ ] **Step 3:** Rebuild; e2e suite passes (`list_shows_both_groups` now checks both groups); look at the hand with the most seats at 390px.
- [ ] **Step 4: Commit** — `git commit -m "Add famous tournament hands"`

---

Phase 2 (videos, Saturday 19:00 UTC uploads) is a separate plan, built from `app/src/hands_data.js`.
