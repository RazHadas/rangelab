# Train Drill Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Train mode bar + filter row with a drill picker, a compact in-drill header with Options, a separate Facing a 3-bet drill, and a 20-hand "what next" suggestion.

**Architecture:** All in the single-page app (`app/src/*` → `python app/build.py` → `app/index.html`). A new `app/src/drills.js` (appended after `learn.js` by build.py) owns the drill list, picker rendering, per-drill stats and the suggestion. `ui.js` keeps the drills; it gains mode `vs3` and calls into drills.js at three hooks.

**Tech Stack:** vanilla JS/CSS; headless tests with playwright-core (`PW_CORE`), served by `py -3 -m http.server 8765` from `app/`.

**Spec:** `docs/superpowers/specs/2026-11-30-train-drill-picker-design.md`

## Global Constraints
- Drill order: `rfi`, `vs`, `vs3`, `pf`, `post`, `hand` (`hand` only when `FH.index` is loaded; `post` only when `HAS_POST`).
- Names: "No raise yet", "Facing a raise", "Facing a 3-bet", "Short stack", "After the flop", "Full hand".
- Suggestion after **20** hands in the current run: accuracy ≥ **80%** → next drill; < **60%** → its lesson; shown once per run.
- Entering Train resumes the last drill; the picker shows when `S.drill` is unset (new users) and on `‹ Drills`.
- English copy, existing tokens and components only (`.box`, `.chip`, `.primary`, `.ghost`).

## Review Focus
- Existing users (saved `mode`, no `drill`): must land in their drill, not the picker → test with storage `{welcomed:true, mode:"pf"}`.
- Saved `mode: "vs"` with `_3B` ids in `vsSpots` (from the last release): Facing a raise must deal only open spots → test 10 hands.
- Full-hand data missing (`fh/index.json` 404) while `S.drill === "hand"`: fall back to picker, no crash → test by blocking the route.
- Keyboard: answer keys must not fire while the picker is shown → test pressing `r` on the picker.
- Daily hand from the picker starts a hand inside the drill view (header shows "Today's hand") → test click.

---

### Task 1: Facing a 3-bet as its own mode
**Files:** Modify `app/src/ui.js` (sanitizeState mode list, `makeSpot`, `renderTop` chips, `nextSpot` fits, `TIPK`), `app/src/learn.js` (practice `{mode:"vs3"}`).
**Interfaces:** Produces mode id `"vs3"`; `S.vs3Spots: string[]` (default `reIds()`); `vs` mode samples `S.vsSpots ∩ openIds()`.
- [ ] Test `t1_vs3.js`: storage `{welcomed:true, mode:"vs3"}` → 8 hands all `spot.vs.endsWith("_3B")`; storage `{welcomed:true, mode:"vs", vsSpots:[...openIds, "BTN_vs_BB_3B"]}` → 10 hands none end with `_3B`.
- [ ] Run: fails (mode vs3 unknown → falls back to rfi).
- [ ] Implement; remove the "After your open: 3-bets" chip; vs3 chips list `reIds()` with `spotLabel`.
- [ ] Run t1 + `test_all.js` (33 PASS) + `test_3b.js` adapted to mode vs3.
- [ ] Commit "Train: Facing a 3-bet is its own drill".

### Task 2: Drill picker and in-drill header
**Files:** Create `app/src/drills.js`; modify `app/build.py` (append `drills.js`), `app/src/shell.html` (picker container `#picker`, header `#drillBar` with `#drillBack`, `#drillName`, `#optsBtn`; remove `#modeSeg`; `#filter` hidden unless `.opts-open`), `app/src/ui.js` (route/initial render), `app/src/hand.js` (`fhInit` no longer touches `#modeSeg`).
**Interfaces:** `DRILLS: {id, name, blurb, lesson}[]`; `drillStats(id) -> {n, c}`; `showPicker()`; `startDrill(id)`; `S.drill` persisted (the chosen drill id).
- [ ] Test `t2_picker.js`: new user (welcomed, no mode) sees `#picker` with 5–6 cards in order and no `#table` visible; click "Facing a raise" → `#drillBar` reads "Facing a raise", a hand is dealt; reload → resumes in drill; click `‹ Drills` → picker; Options toggles `#filter`; existing user `{welcomed:true, mode:"pf"}` resumes in Short stack; pressing `r` on the picker answers nothing.
- [ ] Run: fails.
- [ ] Implement. Cards show `drillStats` as "82% · 40 hands" or "new"; first drill with n < 20 or accuracy < 80% gets "Recommended". Daily card stays at the top of the picker; tapping it enters the train view with the daily hand.
- [ ] Run t2, t1, `test_all.js`, `test_hand.js`, `test_spots.js`; screenshot 360 / 390 / 1280 light+dark and look.
- [ ] Commit "Train: drill picker, compact header, options".

### Task 3: 20-hand suggestion
**Files:** Modify `app/src/drills.js`, `app/src/ui.js` (call `drillTick(ok)` next to each `bump(session, ok)` at ui.js:458 and :830), `app/src/hand.js` (:265), `app/src/shell.html` (`<div id="suggest" hidden>` inside `#result` before `#nextBtn`).
**Interfaces:** `drillTick(ok: boolean)`; `run: {drill, n, c, shown}` reset by `startDrill`.
- [ ] Test `t3_suggest.js`: in `rfi`, answer 20 hands with the solver's top play (read from `RFI_FREQ`) → 20th result shows `#suggest` with "Facing a raise" and a Switch button that starts `vs`; answer 20 with folds on raise hands → shows a link to `#learn/raise-first`; hand 21 → `#suggest` hidden.
- [ ] Run: fails.
- [ ] Implement.
- [ ] Run t3 + all earlier tests.
- [ ] Commit "Train: suggest the next drill after 20 hands", then PR, merge, verify live with t1–t3 and `test_all.js`.
