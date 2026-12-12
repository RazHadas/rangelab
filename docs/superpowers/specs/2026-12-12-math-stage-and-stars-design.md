# Math stage that tests decisions, and stars for every stage

Date: 2026-12-12. Short design (approved in conversation).

## Why
Player feedback on the "Math: pot odds" stage: it turned into half a math lesson. The same pot numbers
repeat (pot 10 / bet 5 / 25% appears 6+ times across three lessons), the practice asks for exact
percentages with options 3–5 points apart, so a small arithmetic slip counts as wrong and keeps the
player grinding toward 80%. The skill we want is the decision (call or fold with a draw), not division.

Second ask: stars per stage so a player can stop partway and come back to complete it.

## Goals
- The math stage is passed by making correct call/fold decisions with real hands.
- The price is learned as a short bet-size table (¼ pot 17%, ⅓ 20%, ½ 25%, ⅔ 29%, ¾ 30%, pot 33%).
- No near-identical question repeats until the others have been seen (same outs, street, all-in, bet size).
- Lessons pot-odds, quick-math, ev use different numbers per example.
- Stars on all 8 stages: 3★ = stage bar, 2★ = bar − 5 points, 1★ = bar − 10 points, judged on the stage's
  window of recent answers, shown only once the window is full. 1★ passes the stage (opens the next).
  The best stars reached are kept.

## Non-goals / anti-goals
- No new math content types; no removing the Quick math tab.
- Stars never go down; a player is never pushed back.

## Approaches
1. **Chosen:** the stage counts only "Call or fold" answers, built from bet-size fractions with a wider
   no-coin-flip margin (≥ 6 points), dedup on the situation, the table in every explanation. Quick math
   stays as free practice with bet-size questions and ±4 tolerance on outs.
2. Keep numeric questions but grade ±4: still half a math lesson. Rejected by the user.
3. Lower the bar to 70%: does not fix repetition. Rejected.

## Decisions
- Thresholds follow each stage's bar (user: "by difficulty").
- Already-passed stages (including migrated ones) show 3★. A passed skip test gives 1★ (builder's call).
- `P.stars[id]` stores the best stars; `P.passed[id]` is set at 1★ (so the rest of the path logic is unchanged).
- Lesson audio of the three changed lessons is re-recorded in the same change.

## Left to the builder
Exact wording, the star look on the map and path card ("73% · 2% more for ★★").
