# Math Stage and Stars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The math stage tests call/fold decisions (not arithmetic), lessons stop repeating the same numbers, and every stage earns 1–3 stars.

**Architecture:** Star rules live in `app/src/path_logic.js` (no DOM, unit-tested); display in `app/src/path.js`. Question generators in `app/src/core.js` (unit-tested), their UI in `app/src/ui.js`. Lesson text in `app/src/learn.js`; lesson audio re-recorded with `scripts/lesson_audio.py`.

**Tech Stack:** vanilla JS single file built by `app/build.py`; Node unit tests (`tests/unit/*.test.js`); Playwright e2e (`tests/e2e/run.js`).

**Spec:** `docs/superpowers/specs/2026-12-12-math-stage-and-stars-design.md`

## Global Constraints
- Stars: 3★ = stage bar, 2★ = bar − 5 points, 1★ = bar − 10 points, on the stage's window, only once the window is full.
- 1★ passes the stage. Best stars kept; never lowered.
- Legacy `P.passed[id]` without `P.stars[id]`: "skipped:…" → 1★, anything else → 3★.
- Price table: ¼ 17%, ⅓ 20%, ½ 25%, ⅔ 29%, ¾ 30%, pot 33% (overbets 1.5× 38%, 2× 40% in Quick math only).
- Call/fold questions: |hit − need| ≥ 6; dedup key `d:<outs>:<street>:<allin>:<fraction>`.

## Review Focus
- A saved state from before this change (no `P.stars`) must load and show stars for passed stages.
- A player at 2★ who then drops below must keep 2★ and not see "passed" again.
- The math stage must ignore Quick math answers (only call/fold counts).
- Lesson audio of pot-odds, quick-math, ev must match the new text, both rakes.
- A stage passed by skip test (1★) can still be practised up to 3★ from the map.

---

### Task 1: Star rules (path_logic.js)
**Files:** Modify `app/src/path_logic.js`; Test `tests/unit/path.test.js`
**Produces:** `starsFor(st, pct) -> 0..3`; `stageStars(P, st) -> 0..3`; `recordAnswer` returns `{ passedNow, starsNow }` (starsNow = new best, or 0 when unchanged); `stageProgress` adds `stars`; `nextStar(st, pr) -> { stars, need } | null`; `freshPath()` has `stars: {}`.
- [ ] Tests: bar .8 → starsFor 69→0, 70→1, 75→2, 80→3; bar .6 → 50→1; recordAnswer at 70% after full window sets passed and stars 1 (passedNow true); later 80% → starsNow 3; later 60% keeps 3; legacy passed "2026-01-01" → 3, "skipped:x" → 1; P without stars field works.
- [ ] Implement, run `node tests/unit/path.test.js`, commit.

### Task 2: Stars on screen (path.js)
**Files:** Modify `app/src/path.js`, `app/src/shell.html` (star style)
- [ ] Drill label / math line: `Stage N · ★★☆ · 73% · 2% more for ★★★`; while filling `n/window`.
- [ ] Map: chapter sub shows stars for done stages; boss button lists the three thresholds.
- [ ] Messages: first pass "Stage N passed with ★"; a new best "★★ on Stage N".
- [ ] `pathWeakest` prefers fewest stars, then lowest %.
- [ ] e2e `tests/e2e/learning-path.test.js` passes (adjust expected text), commit.

### Task 3: Math stage = call or fold (core.js, ui.js, path.js)
**Files:** `app/src/core.js`, `app/src/ui.js`, `app/src/path.js`; Test `tests/unit/core.test.js` (or the existing math unit test)
**Produces:** `PRICE(f) -> integer %` from exact fractions; `decisionQuestion()` adds `frac`, `size` (label); `oddsQuestion()` pot questions by bet size, outs distractors ≥10 from exact and from rule.
- [ ] Tests: every decisionQuestion over 500 draws has |hit−need| ≥ 6, key without pot; pot question answer ∈ table and equals PRICE(f); outs options: others differ ≥10 from answer and from rule.
- [ ] Path opens math stage in "dec"; only dec answers call `pathMathAnswer`; math line shown in dec only.
- [ ] Explanations show the table; dec question shows "bets half the pot: 12bb into 24bb".
- [ ] Unit + e2e pass, commit.

### Task 4: Lessons with varied numbers + audio
**Files:** `app/src/learn.js`, `app/audio/lessons/*`
- [ ] pot-odds: flop example pot 24 bet 16 (⅔ → 29%), add the table; quick-math examples: pot 12/6, all-in, turn pot 24/6 (17%), gutshot vs ⅔; ev: pot 16 bet 8 (win 24, lose 8; −2.24 / +3.52; 100 hands +352).
- [ ] `py -3 scripts/lesson_audio.py`, lessons e2e + lesson-audio e2e, commit.

### Task 5: Ship
- [ ] Full suite, PR, merge (user asked to ship), watch deploy + live e2e.
