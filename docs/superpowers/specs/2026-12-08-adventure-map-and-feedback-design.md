# Adventure map, step-by-step lessons and the 12-08 feedback batch

Date: 2026-12-08. Status: draft, awaiting the user's OK.

## Intent and why

The user played on a phone and reported (in Hebrew, paraphrased):

1. The range chart looks illogical in places: call Q4o but fold Q5o.
2. Lessons still need a lot of prior understanding. Better in steps, each opened in turn, like an adventure game; it is
   still easy to get lost about what to do next.
3. Math questions are text ("9 outs"), not real cards. People understand pictures better than text.
4. No lesson on how much to bet/raise when you have a strong hand.
5. Math questions repeat, even ones already answered right.
6. Facing-a-raise explanations throw percentages; they should say *why*, and show numbers visually.
7. (Follow-up) Make the course flow clearer: locked lessons, a clear ✓ on lessons already done.

Decision taken: **soft lock** for (7). Not-yet-reached lessons show 🔒; tapping one offers a short skip test.

## What exists (from the code)

- `app/src/path_logic.js` + `path.js`: an 8-stage path on Train (lesson → drill → pass bar), ✓ on passed stages, but the
  stage list sits inside a closed `<details>` ("All stages"), and it is "guided, not locked" by design.
- `app/src/learn.js` `renderLearn`: Learn is a flat list of **21 lessons**, no ✓, no lock, not linked to the path.
  Only 10 of the 21 belong to a stage; 11 have no place in the path.
- Chart noise (item 1): `preflop_data.js` `vs.BB_vs_SB`, offsuit Q row, [raise, call, fold]:
  Q7o fold 99, Q6o 51/49, Q5o call 99, Q4o fold 100, Q3o call 99, Q2o fold 99. Same pattern in the J/9/8 rows.
  Cause: 150 solver iterations; near-indifferent hands land pure on either side. No per-hand EV is stored.
- Math repeats (item 5): `core.js` `oddsQuestion` — outs questions have 5 draws × 2 streets = **10 distinct questions**;
  pot-odds answers depend only on bet/pot ratio, so ~6 distinct answers. Nothing remembers what was asked.
- Facing-a-raise text (item 6): `ui.js:13-27` spot texts are "perfect play 4-bets about X% and calls about Y%".

## Goals

### A. Adventure map (items 2, 7) — one map replaces both lists

- One vertical map, shown on Learn and at the top of Train. Chapters = path stages. Every one of the 21 lessons (plus
  new ones) sits in exactly one chapter. Proposed mapping:

  | # | Chapter | Lessons | Boss (drill) |
  |---|---------|---------|--------------|
  | 1 | Opening when folded to you | basics, raise-first, position | rfi |
  | 2 | Facing a raise | three-or-fold, mixing | vs |
  | 3 | Math | pot-odds, quick-math, ev | math |
  | 4 | Facing a 3-bet | facing-3bet | vs3 |
  | 5 | Flop: betting first | cbet, bet-size, **value-sizing (new)**, which-hands, textures | post first/vsCheck |
  | 6 | Flop: facing a bet | defend, check-raise, three-bet-pots | post vsBet |
  | 7 | A whole hand | turn-cards, full-hand, slowplay, weak-players | hand |
  | 8 | Short stacks | push-fold | pf |

- Node states: ✓ done (green), ▶ "you are here" (highlighted, one at a time), 🔒 locked (grey).
- A lesson is ✓ when read to the end **and** its closing check question is answered right.
  A chapter is ✓ when its boss drill bar is passed (existing `recordAnswer` logic).
- Soft lock: tapping 🔒 offers "Skip ahead: 10 questions" drawn from the drills of every chapter up to that one;
  ≥ 80% marks those chapters passed and their lessons ✓. Otherwise "Not yet — start at ▶".
- Existing players: `migrate()` already passes stages from lifetime stats; lessons in passed chapters count as ✓.
- One big button under the map always says the next action ("Lesson 3.2: Quick math ›" / "Boss: 30 hands ›").

### B. Step-by-step lessons (item 2)

- Each lesson body splits into steps (one idea each, ≤ ~3 short paragraphs + one picture/table). Only the first step
  shows; "Next ›" or a one-tap mini question reveals the next. A step dot bar on top shows where you are.
- Every new term links to the glossary the first time (already done in 1f0d509); a step never relies on a lesson from a
  later chapter.
- Last step = the check question that gives the lesson its ✓.

### C. Chart smoothing (item 1)

- Display-time cleanup in one function used by charts and grading: inside an offsuit/suited row, a pure hand whose two
  neighbours both play the other way **and** whose neighbours-of-neighbours are mixed or the other way is shown and
  graded as mixed (50/50 of the two actions), so either answer counts.
- Later, optional: re-solve with more iterations and store per-hand EV, then flag real near-zero-EV hands instead.

### D. Visual math (item 3)

- Outs questions deal a real hand and board (e.g. 8♥7♥ on K♥4♥2♣); after answering, the outs light up in a 4×13 deck grid.
- Pot-odds questions show the pot and the bet as chip stacks and the answer as a bar split "your call | the pot after".

### E. Math variety (item 5)

- Generate questions from real cards and boards (D gives many more distinct outs counts: 2, 4, 6, 8, 9, 12, 15) and
  pots with non-round bets.
- Remember the last 30 question keys; never repeat one within that window. A question answered right 3 times is dropped
  from the pool until the pool runs short.

### F. Value sizing lesson (item 4)

- New lesson `value-sizing`, chapter 5: "You have a strong hand. How much do you bet?" Built from solver data the app
  already has (BTN vs BB flops): sizes chosen with top pair+/sets on dry vs wet boards, why bigger on wet boards (charge
  draws) and smaller on dry ones (keep worse hands in). Plus a short preflop note: the open is always 2.5bb, so strength
  is hidden by size, not shown by it.

### G. "Why" for facing a raise (item 6)

- Per-hand reason text in the feedback after each answer, from a small rule table by hand class, e.g.
  - premium (QQ+, AK): "3-bet for value: worse hands pay you."
  - suited ace wheel (A5s–A2s): "3-bet as a bluff: the ace blocks AA/AK, and you still have a straight/flush draw."
  - middle pairs vs early open: "Call/fold: you mostly win by hitting a set."
  - offsuit broadway out of position: "Fold: often dominated (AJ vs AQ), and you play the rest of the hand first."
- Percentages move to a small coloured bar next to the reason, not into the sentence.

## Non-goals

- No accounts or server sync. No new solver runs in this batch (C's re-solve is a later option).
- No hard lock: every lesson and drill stays reachable through the skip test or "All drills".

## Anti-goals

- A player who already knows the basics has to grind 8 chapters to reach postflop.
- Progress lost or reset for existing players.
- The map pushing the table so far down on a phone that training feels slower (map collapses to one line during drills).
- Smoothing that hides a real strategic difference (only isolated single-cell flips are touched).

## Order of work

1. C chart smoothing + E math variety (small, independent).
2. A map + lesson ✓ + soft lock (the structural change; B and F plug into it).
3. B step-by-step lessons (lesson by lesson, chapter 1 first).
4. F value sizing lesson, G reasons for facing a raise.
5. D visual math.
