# Train: drill picker instead of the mode bar (design)

## Why
The Train tab opens with the daily card, five mode buttons and up to 16 filter chips before the first hand.
Too many choices up front confuses new players (user feedback, 2026-11-30).

## Goals
- A **drill picker** screen: one card per drill, in a suggested order, with your accuracy and hands played.
- Inside a drill, only `‹ Drills · <drill name>` and an **Options** button; the filter chips live in Options (collapsed).
- After **20 hands** in one drill: at 80%+ accuracy suggest the next drill (Switch / Keep going); under 60% suggest the related lesson.
- Train **resumes the last drill**; the picker shows on the first visit and when you tap `‹ Drills`.

## Non-goals
- No change to grading, data, or the other tabs. Daily hand stays (top of the picker).

## Drills (order = suggested path)
1. No raise yet (`rfi`), 2. Facing a raise (`vs`, open spots), 3. Facing a 3-bet (`vs3`, new mode split out of `vs`),
4. Short stack (`pf`), 5. After the flop (`post`), 6. Full hand (`hand`, only when its data exists).

## Approaches considered
- **Picker screen + collapsed options (chosen):** least to read before playing; filters still reachable.
- Keep the mode bar, hide chips behind Options: smaller change, but the five-way choice stays on top.
- Wizard (pick drill, then spots, then play): more guidance, but an extra screen every time.

## Decided
- Resume last drill on entering Train (user).
- Facing a 3-bet becomes its own drill; its spots are the `_3B` ids, open spots stay in Facing a raise.
- Accuracy and hand counts per drill come from existing stats (`stats.pos`, `stats.vs`, `stats.pf`, `stats.post`, `stats.hand`);
  the 20-hand counter is per drill, per session streak since the drill was picked.

## Left to the builder
- Exact copy of the one-line descriptions; which lesson each drill links to.
