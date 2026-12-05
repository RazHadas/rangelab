# Learning path: one button that says what to practise next

Date: 2026-12-05. Status: draft, awaiting the user's OK.

## Intent and why

Playing on a phone, the user couldn't see how to study: 20 lessons in Learn, 7 drills in Train, a small "Recommended" tag,
and no sense of progress or of when to move on. They want the app to decide: **open it, press one button, practise the
right thing, and be told when you are ready for the next step.**

## Goals

- An 8-stage path; each stage = a short lesson (read once), a drill (with fixed options), and a pass bar on recent hands.
- The Train tab opens on a **path card**: current stage, progress to the bar, today's count, and one big "Continue" button.
- A daily goal of about 30 hands (~15 minutes), with a "done for today" message; the player may keep going.
- Passed stages come back now and then as review, so they aren't forgotten.
- Guided, not locked: every stage and every drill stays open to anyone who wants to skip.

## Non-goals

- No accounts or server sync; progress lives in the browser (localStorage) like everything else.
- No new drills, solver data or lessons; the path orders and configures what exists.
- No change to how answers are graded.

## Anti-goals (failures even if it works)

- The player still has to choose what to do on a normal visit.
- A stage that can't be passed or can't be left (stuck forever, or locked out of content).
- Progress that resets or jumps for players who already have stats (existing players start at the right stage).
- The path card pushing the table down so far on a phone that training feels slower.

## Constraints (from the code)

- Drills: `DRILLS` and `startDrill(id)` in `app/src/drills.js`; picker `#drillList`, daily card `#dailyCard`, post-20-hand
  suggestion `#suggest` / `drillTick(ok)` (called once per graded answer in Train: preflop `ui.js:505`, postflop `ui.js:912`,
  full hand `hand.js:663`).
- Math tab answers are graded in `ui.js` (`S.stats.odds` ~l.997, `S.stats.dec` ~l.1026), outside `drillTick`.
- Postflop drill filters by node kind via `S.postKinds` (`first`, `vsCheck`, `vsBet`, `vsRaise`); the Learn "practice"
  buttons already set them before `startDrill` (`learn.js`).
- Saved state: `S` (`ui.js` `freshState`/`load`), stats are lifetime counts `{n, c}` only — no recent history yet.
- Example hands: `#learn/hands/<id>` (`replay.js`).

## Approaches considered

1. **Path card at the top of Train (chosen by the user).** Replaces the picker as the Train landing; the picker moves
   behind "All drills". The 20-hand suggestion becomes the stage-passed message. No new tab.
2. **A new "Path" tab.** Clean separation, but a 6th bottom tab is cramped on phones and brings back the "where do I go"
   choice the user wants gone.
3. **Locked stages** (considered for gating): clearest, but anyone bored or already strong gets stuck. The user took the
   recommendation: guide, don't lock.

## The design

**Stages** (`PATH` in a new `app/src/path.js`; ids stable):

| # | id | Stage | Lesson(s) first | Drill (options) | Pass bar (recent window) |
|---|----|-------|-----------------|-----------------|--------------------------|
| 1 | open | Opening when everyone folded | raise-first, position | rfi | 85% of last 30 |
| 2 | vs-raise | Facing a raise | three-or-fold | vs | 80% of last 30 |
| 3 | odds | Math: pot odds | pot-odds, quick-math | Math tab, odds + decision questions | 80% of last 20 |
| 4 | vs-3bet | Facing a 3-bet | facing-3bet | vs3 | 80% of last 30 |
| 5 | cbet | After the flop: betting first | cbet + example hand cbet-k73 | post, kinds first + vsCheck | 75% of last 30 |
| 6 | defend | After the flop: facing a bet | defend + example hand defend-k73 | post, kind vsBet | 75% of last 30 |
| 7 | full | A whole hand | full-hand | hand | 6 of last 10 hands with no mistake |
| 8 | short | Short stacks (tournaments) | push-fold | pf | 85% of last 30 |

A stage whose drill isn't available on this device (e.g. no full-hand data) is skipped by the path and marked
"not available here".

**Recent results.** New saved state `S.path = { recent: {stageId: [1,0,1,…]}, passed: {stageId: dateISO}, read:
{stageId: true}, day: "YYYY-MM-DD", today: n }`. Every graded answer made **while that stage's drill/options are active**
appends 1/0 to that stage's list (capped at its window). Passing = list full and accuracy ≥ bar. Recorded from
`drillTick` (Train) and the Math-tab grading (stage 3 only).

**Current stage** = the first stage not passed (and available). Existing players: on first load with the path, any
stage whose drill already has lifetime stats ≥ window size and accuracy ≥ bar is marked passed, so nobody restarts at 1.

**Path card** (top of Train, replaces the picker as the landing; mobile first):

```
┌─────────────────────────────────┐
│  Stage 2 of 8 · Facing a raise  │
│  ▓▓▓▓▓▓░░░░  78% · need 80%     │
│  Today: 12/30 hands             │
│  [     Continue ›     ]         │
│  All stages ▾   ·   All drills  │
└─────────────────────────────────┘
```

- "Continue": if the stage's lesson isn't marked read, open it (`#learn/<lesson>`, with a "Start practising ›" button at
  its end that returns to the drill); otherwise start the stage's drill with its options.
- While a stage drill runs, the drill bar shows "Stage 2 · 18/30 · 78%" instead of the plain drill name.
- Progress shows "x of window hands played" until the list is full, then accuracy vs bar.
- "All stages" expands the 8 stages with ✓ / current / upcoming; tapping any stage starts it (no lock).
- "All drills" opens today's picker unchanged. Today's hand (daily card) stays where it is.

**Passing a stage**: when the bar is reached, the `#suggest` box shows "Stage 2 passed! Next: Math: pot odds" with
"Start ›" and "Keep practising". This replaces the 20-hand suggestion while a stage drill is active (the old suggestion
stays for drills played outside the path).

**Daily goal**: 30 graded answers per local day (any stage). At 30: one-time message "Done for today: 30 hands. Come back
tomorrow, or keep going." The card shows "Today: 30/30 ✓".

**Review**: once at least one stage is passed, review is a **daily warm-up**: the first 5 hands of each day come from a random passed stage's drill (the
card says "Warm-up: 5 hands from Stage 1"), then the current stage. Review answers update that stage's recent list; a
passed stage that falls below its bar is **not** un-passed (no punishment), but its row in "All stages" shows "review
suggested".

## Calls made after the builder check (proposal; correct if wrong)

- **What counts toward a stage**: the drill actually played and, for the postflop drill, the kind of spot actually dealt
  (`nodeKind`: first/vsCheck → stage 5, vsBet → stage 6), wherever the drill was started (path or "All drills"), whatever
  the position/stack filters. `drillTick` gets the stage id from the caller (preflop/postflop/full hand) instead of guessing.
- **Options when a stage starts from the path**: all positions/spots/stacks on; postflop kinds set to the stage's kinds.
  Not restored afterwards (same behaviour as the Learn "Practice" buttons today).
- **Stage 3 lives on the Math tab**: Continue opens Math in "odds" mode; a small progress line above the question
  ("Stage 3 · 12/20 · 75%") and the pass message show there; answers in both "odds" and "decision" modes fill one mixed
  window of 20 and count toward the daily 30.
- **Warm-up**: only on the first Continue of a day, only when a passed stage is a quick drill (not 3 or 7): 5 answers
  from a random passed one, with a "Skip warm-up" link; then a message "Warm-up done → Stage N ›" (no switch mid-hand).
  Starting anything from "All drills" first skips that day's warm-up. Warm-up answers count toward the daily 30.
- **Existing players**: a stage is marked passed on first load if its lifetime stats already meet the bar on at least a
  window's worth of answers (postflop split by kind via `postStatKey`; stage 3 = odds + decision combined; stage 7 =
  full hands with no mistake). `recent` isn't seeded; it fills as they play.
- **Lessons**: Continue opens the stage's first lesson the first time and marks the stage read at once (no re-read
  loop); the lesson ends with "Start practising ›" and links to the stage's other lesson / example hand.
- **All stages passed**: the card says so; Continue becomes "Practise your weakest stage" (lowest recent accuracy).
- **Numbering** counts only stages available on this device ("Stage 2 of 7" without full-hand data).

## Decided with the user

- Guided, not locked (2026-12-05).
- The 8 stages, their order and pass bars as in the table; ~30 hands/day; review of passed stages (2026-12-05).
- Path card at the top of Train, picker behind "All drills" (approach 1, 2026-12-05).

## Left to the builder

- Exact markup/CSS of the card and stage list (follow the existing picker/daily-card style).
- How the lesson page shows "Start practising ›" for the path.
- Tests: unit tests for the pass/recent/day logic (pure functions), e2e for card, continue flow, stage pass message,
  migration of existing stats, phone layout.
