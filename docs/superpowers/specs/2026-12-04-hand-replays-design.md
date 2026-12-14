# Hand replays: step-by-step example hands with live win percentages

Date: 2026-12-04, updated 2026-12-05. Status: draft; awaiting final OK.

## Intent and why

Players learn faster from a story than from a rule. The user wants RangeLab to show **example hands the way poker TV does**:
both players' cards, each player's chance to win at every point, and what each player decided, with **a plain explanation at
every step**. Each example hand then becomes **a YouTube video** for @RangeLabPoker, in the same style as the lesson videos.

What makes ours different from TV: every decision also shows **what the solver does in that exact spot** (real frequencies from
the data already in the app) and **what the player could actually know** (their chance against the opponent's whole range, not
just against the cards we can see).

## Goals

- Two kinds of hands in one list:
  - **Teaching hands**: built around the app's solver data (heads-up), with the solver's frequencies and a lesson link.
  - **Famous hands**: real hands from televised tournaments, any number of players, with each player's cards and win %
    at every street and our own explanation. No solver line (see Non-goals); the screen says so plainly.
- A new "Example hands" list in the Learn tab; each hand plays street by street (preflop, flop, turn, river) with Next/Back.
- Every step shows: board, every player's hand face up **at that player's seat with that player's win % right under it** (TV style), the action taken, the solver's
  frequencies for that decision, the acting player's equity **vs the opponent's range**, and 1-3 sentences of explanation.
- 6-8 teaching hands, each tied to one existing lesson (pot odds, c-bet, defend/MDF, bet size, quick math, EV, position...),
  with a link to that lesson and to the matching drill.
- One YouTube video per hand (Remotion, existing kit and voice pipeline), linked from the hand and from the lesson.

## Non-goals

- No hand-history import, no user-entered hands.
- No solver line for famous hands or any multiway pot: TexasSolver solves two players after the flop only, and a 3+ player
  game has no single "perfect" strategy to compare with. Preflop charts already assume 6 players, but tournament hands
  differ (short stacks, antes, prize money / ICM), so famous hands get win % and explanation only.
- No photos, logos, video or copied text from broadcasts or reporting sites. Hand facts (cards, actions, stacks) only.
- No new solving: replays use only the data the app already ships (preflop charts, flop/turn full-hand data, live river worker).
- No accounts or saved progress beyond what localStorage already does.

## Anti-goals (would be a failure even if it works)

- Showing a "correct" play that contradicts the solver data, or numbers that don't match the app's drills.
- A famous hand whose facts are wrong (cards, order of actions, stack sizes) or that implies a solver verdict it doesn't have.
- Teaching results-based thinking ("he won, so it was right"). Every hand must say when a good decision lost, or a bad one won.
- Slow pages: a replay must open instantly offline like the rest of the app (equity computed in a few hundred ms or cached).

## Constraints (from the code)

- Single-page app, plain JS built by `app/build.py` into `app/index.html`; lessons live in `app/src/learn.js`.
- Equity: `equity(h1, h2, iters)` in `core.js` (hand vs hand, Monte Carlo; famous hands need a new N-player version) and `equityVsRange(hc, board, w, n)` in `hand.js`
  (hand vs a weighted range).
- Solver data: preflop `RFI_FREQ`/`VS_FREQ`; flop+turn full-hand strategies in `fh/<SPOT>/<board>.json.gz`
  (spots BTN_BB, CO_BB, SB_BB; boards in `fh/index.json`, built in CI); river solved live by `river/worker.js`.
- The full-hand engine (`hand.js`) already tracks both ranges street by street and grades decisions.
- Videos: a separate local folder (kept out of this repo) (Remotion kit, Gemini TTS via the making-ai-videos skill, YouTube metadata pipeline).

## Approaches considered

1. **Hand-written hands, equity computed in the app.** Full control of the story; best for video; limited count; numbers
   for "what the solver does" would be missing or typed by hand.
2. **Generated from solver data.** Endless hands, but templated explanations and odd stories; poor for video.
3. **Hybrid (chosen by the user).** Hands and explanations are hand-written; at each decision the app looks up the real solver
   frequency and the range equity from the existing engine. Limited to spots/boards the app has data for (BTN/CO/SB vs BB,
   boards in `fh/index.json`), which is enough for 6-8 strong examples.

## The design

**Data.** `app/content/hands/<id>.json` (or one `hands.js` module): spot, hero seat, both hole cards, full board run-out,
the action sequence (actor, action, size), and per-step text: a short title and 1-3 sentences, plus `lesson` and `drill` links.
The authoring rule: every action in a hand must be one the solver takes at least ~15% of the time in that spot (the app's
grading threshold), unless the step's point is a mistake, and then the text says so.

**Engine.** A small `replay.js` reuses `hand.js` to replay the scripted line: at each step it reads the solver frequency for
the acting player's hand, narrows ranges the same way the full-hand mode does, and computes (a) hand-vs-hand equity for the
TV bars and (b) the actor's equity vs the opponent's range. Numbers are computed once per step and cached in memory.
A build-time check (`app/build.py` or a test script) replays every hand and fails if a scripted action has solver frequency
below the threshold without a `mistake: true` flag, or if a board isn't in `fh/index.json`.

**Screen.** Learn tab -> "Example hands" -> two groups, "Teaching hands" and "Famous hands" (title, level, lesson or
event). The replay reuses the app's table (seats around the oval, board in the middle). Under each player's seat: that
player's two cards face up and a win-% bar with the number (same small cards as the showdown cards, `.seat .vcards`).
A folded player's cards grey out and the % goes away; the leader's bar is highlighted. Mobile first:

```
 Hand 3 · Defend vs a c-bet            Step 4/9  ‹ ›
            ┌──────────────────────┐
      (BTN) │      Pot 5.5bb       │
      K♠ Q♠ │   K♦  7♣  2♥         │
      ▓▓▓▓71%│                     │
            │                (BB)  │
            └─────────────  9♥ 7♥ ─┘
                            ▓▓29%
 BTN bets 4bb.   Solver: bet 66% · check 34%
 BB's view: 41% vs Button's range  → needs 30% to call
 "Second pair is ahead of every bluff ... call."
 [Lesson: Minimum defense frequency] [Drill: After the flop]
```

A famous hand looks the same with 3-6 seats filled, stacks in bb, the event name and level (blinds/ante) at the top, and
in place of the solver line a short note: "Tournament hand: no solver comparison (multiway / short stacks / prize money)." 

**Videos.** One Remotion composition per hand in `rangelab-video/src/videos/hand-<id>.tsx`, built from the same JSON
(cards, bars, solver line, explanation as narration), 2-4 minutes each, level stated in line 1, CTA to the replay in the app.
Uploaded with the existing pipeline (thumbnail, captions, metadata, end screen) and scheduled on Saturdays (see below).

**Famous hands.** Chosen for a mix of how pros play and story/drama (the user's call): a well-known televised hand
where a decision is worth talking about (a hero call, a big fold, a cooler with a lesson). Each hand's JSON adds `kind:
"famous"`, the event, players' names, stacks, blinds/ante, and `sources` (at least two public reports that agree on the
cards and actions). Explanations are ours: what each player could know at that moment, the pot odds, and what the win %
shows that the players couldn't see. Phase 1 ships 3-4 famous hands after the teaching hands.

## Decided with the user

- Approach 3 (hybrid). Explanations at every step, then a video per hand.
- **Each player's cards and win % sit at that player's seat** on the table, not in a list below it (2026-12-05).
- **Add famous tournament hands**, multiway allowed, win % only, no solver line; picked for both pro play and drama.
  Teaching hands first, famous hands after (2026-12-05).
- **Review of hand texts: the automatic check is enough.** No manual sign-off on each hand before it ships; the generator
  (solver threshold, data present, numbers frozen) is the gate. The user reviews the live result like any other lesson.
- **Hand videos go out on an extra weekly day: Saturday 19:00 UTC** (21:00 Israel), alongside the Mon/Wed/Fri lessons,
  starting the first Saturday after the first hand video is rendered and uploaded. Each upload/schedule still needs the
  user's go-ahead in chat.

## Calls made after the builder check (proposal; correct if wrong)

- **All numbers are frozen at build time, not computed live.** A generator script opens the built site in a headless browser
  (Playwright, where `fh/` data and the river worker exist), replays every scripted hand with a fixed seed and enough iterations
  (e.g. 20k for hand-vs-hand, 3k for vs-range), and writes the results into `app/content/hands/<id>.json`: per step the TV equities,
  the actor's equity vs range, and the solver frequencies, river included (worker run once, frozen). Why: the app opens instantly
  and offline, numbers never change between visits, and the video reads the exact same JSON, so narration, screen and app agree.
- **The check is that generator.** It fails if a board/runout or bet size is not in the data, or if a scripted action is below the
  ~15% threshold without `mistake: true`. It runs locally and can run in CI after the `fh/` build; the app itself never solves.
- **Hands are written around the data, not the other way round.** Pick boards from `fh/index.json` and the tree's bet sizes; lessons
  that need other spots (pure preflop, position) use preflop-only hands from `RFI_FREQ`/`VS_FREQ`.
- **Famous hands use the same generator**: N-player equity (exact enumeration on the turn and river, Monte Carlo
  before), frozen into the JSON; the generator skips the solver check for `kind: "famous"` and instead checks the hand is
  legal (no duplicate cards, actions in turn order, bets within stacks).
- **Two phases.** Phase 1: the app feature + 6-8 hands. Phase 2: the videos, from the same JSON (narration text added there).

## Left to the builder

- Exact JSON shape and file layout; whether replays live in Learn or get their own tab entry (Learn proposed).
- Which 6-8 hands (proposal: one per lesson listed above), the visual style of the equity bars (reuse the app's bar component).
- Caching strategy and iteration counts, as long as each step renders in under ~300 ms on a phone.
