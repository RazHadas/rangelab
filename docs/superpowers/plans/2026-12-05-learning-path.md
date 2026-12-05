# Learning Path Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Train opens on a path card with one "Continue" button that walks the player through 8 stages (lesson → drill → pass bar), with a daily goal and warm-up, so the player never has to choose a drill or touch settings.

**Architecture:** Pure state logic in `app/src/path_logic.js` (Node-testable, embedded by the build); UI and hooks in `app/src/path.js` (after `drills.js`). Recording piggybacks on `drillTick` (Train) and the Math-tab graders.

**Tech Stack:** Plain JS, `app/build.py`, Node unit tests, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-05-learning-path-design.md`

## Global Constraints

- Stages, order, windows and bars exactly as the spec table: open 85/30, vs-raise 80/30, odds 80/20, vs-3bet 80/30, cbet 75/30, defend 75/30, full 6 of 10, short 85/30.
- Guided, not locked: every stage and drill stays reachable.
- Daily goal 30 graded answers per local day; warm-up 5 answers from a passed quick stage (not odds, not full), skippable.
- A passed stage is never un-passed. Existing players are migrated from lifetime stats (spec "Calls").
- Phone first (390px): the card must not push the table off the first screen while training (card shows only on the landing).

## Review Focus

- A brand-new player: welcome → Train → Continue → lesson → "Start practising" → drill with correct options, no settings touched (Task 3 e2e).
- An existing player with strong stats lands on a later stage, not stage 1 (Task 1 unit + Task 3 e2e).
- Stages 5/6 count only their kinds of postflop spot; vs4 answers count toward no stage (Task 1 unit).
- Day rollover resets the daily count and re-offers the warm-up (Task 1 unit).
- Device without full-hand/post data: unavailable stages skipped and numbering adjusts (Task 1 unit).

---

### Task 1: Path logic (pure)

**Files:** Create `app/src/path_logic.js`, `tests/unit/path.test.js`; modify `app/build.py` (embed `path_logic.js` before `/*UI*/` scripts, with `path.js` after `drills.js`).

**Interfaces (Produces):**
- `PATH: Array<{id, name, lessons: string[], hand?: string, drill: "rfi"|"vs"|"vs3"|"post"|"hand"|"pf"|"math", kinds?: string[], window: number, bar: number}>` (bar as fraction; full: window 10, bar 0.6).
- `freshPath() -> {recent:{}, passed:{}, read:{}, day:"", today:0, warm:{day:"", left:0, stage:""}}`
- `stageForAnswer(mode: string, kind?: string) -> string|null` — rfi→open, vs→vs-raise, vs3→vs-3bet, post+first/vsCheck→cbet, post+vsBet→defend, hand→full, pf→short, math→odds, else null.
- `recordAnswer(P, stageId, ok: boolean, today: "YYYY-MM-DD") -> {passedNow: boolean}` — mutates P: rolls day, today++, appends to recent (cap window), marks passed (date) when full and ≥ bar.
- `stageProgress(P, stage) -> {n, window, pct|null, passed}`
- `availableStages(avail: (drill)=>boolean) -> stage[]`; `currentStage(P, stages) -> stage|null` (null = all passed).
- `migrate(P, stats, stages) -> string[]` — marks passed from lifetime stats (rfi: `stats.pos` sum; vs/vs3: `stats.vs` filtered by ids passed in `stats._ids`; post kinds via keys `SPOT:kind`; odds = `odds+dec`; full = `stats.hands`; pf = `stats.pf` sum). Caller provides `stats._ids = {vs:[..], vs3:[..]}`.
- `warmupPick(P, stages, today, rng) -> stage|null` — passed quick stage (not odds/full), once per day.

- [ ] Write failing tests: stage mapping (incl. vs4/null, post kinds), window cap and pass at exactly bar, no un-pass, day rollover resets `today`, current stage skips passed/unavailable, numbering via `availableStages`, migrate (strong rfi → open passed; weak → not; post split by kind), warm-up once per day and never odds/full.
- [ ] Run → fails (module missing). Implement. Run → all PASS. Commit "Path logic with unit tests".

### Task 2: Hooks and path UI

**Files:** Create `app/src/path.js`; modify `app/src/drills.js` (`drillTick` records via path, pass message replaces 20-hand suggestion for path stages; picker reachable via "All drills"), `app/src/ui.js` (Math graders call `pathRecord("math", null, ok)`; `renderTop` drill name shows stage progress; `load` adds `S.path`), `app/src/learn.js` (lesson end "Start practising ›" when opened from the path), `app/src/shell.html` (path card markup/CSS in the Train landing above `#dailyCard`; Math progress line; welcome text points to the path).

**Interfaces (Produces):** `pathRecord(mode, kind, ok)`, `renderPathCard()`, `pathContinue()`, `pathStart(stageId)`; Consumes Task 1 API.

Behaviour per spec "The design" + "Calls": Continue → warm-up (if due) → lesson once (marks read) → drill with stage options (all positions/spots/stacks on; post kinds = stage kinds; math mode "odds" on the Math tab); stage-passed message in `#suggest` (Train) or under the Math question; daily 30 message once; all-passed → "Practise your weakest stage".

- [ ] Implement; build; manual check at 390px light/dark. Commit "Learning path: card, Continue, recording".

### Task 3: e2e

**Files:** Create `tests/e2e/learning-path.test.js`; add to `tests/e2e/run.js`.

- [ ] Tests: new player sees path card (not the picker) on Train; Continue opens the stage-1 lesson; "Start practising" starts `rfi` with all positions on; 30 forced-correct answers (answer = solver top via page globals) pass stage 1 and show "Stage 1 passed"; Continue then opens stage 2's lesson; existing strong `S.stats` lands on a later stage; "All stages" lists 8 (or available) with ✓; "All drills" shows the picker; daily count shows and the 30 message appears; warm-up offered on a new day with a passed stage and "Skip" works; no page errors; 390px no horizontal scroll.
- [ ] Run → fix until green; full local suite green. Commit "Learning path e2e".
