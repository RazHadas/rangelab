# Example hands

One JSON file per hand. `node hands/validate.js hands/*.json` checks them; `node hands/freeze.js <site url with fh/>`
computes every number (solver lines, win %) once and writes `app/src/hands_data.js`, which the app embeds.

```json
{ "id": "defend-k72", "kind": "teaching", "title": "Defend vs a c-bet", "level": "Beginner",
  "lesson": "defend", "drill": "hand", "spot": "BTN_BB", "event": null, "blinds": null,
  "seats": [ { "seat": "BTN", "name": null, "stack": 100, "cards": "KsQs" },
             { "seat": "BB",  "name": null, "stack": 100, "cards": "9h7h" } ],
  "board": "Kd7c2h5s9d",
  "steps": [ { "street": "pre",  "actor": "BTN", "action": "raise 2.5", "text": "…" },
             { "street": "pre",  "actor": "BB",  "action": "call",      "text": "…" },
             { "street": "flop", "actor": "BB",  "action": "check",     "text": "…" } ] }
```

- Cards: rank `23456789TJQKA` + suit `shdc`. Seats: `UTG UTG+1 UTG+2 LJ HJ CO BTN SB BB`; list only players who
  play the hand (the rest folded preflop). Stacks in bb at the start of the hand.
- Actions: `fold`, `check`, `call`, `bet X`, `raise X` (X = that player's total on this street, in bb), `allin`;
  `deal` with `"actor": null` deals a street when everyone is all in. `"unit": "M"` + `"blindsPosted": false`: amounts in
  millions of chips with no blinds posted, for a famous hand whose blinds weren't reported.
  Blinds are posted automatically (SB 0.5, BB 1) when those seats are listed.
- `"mistake": true` on a step marks a play the solver rarely makes; its text must say so.
- **Teaching hands** (`kind: "teaching"`): two players, `spot` one of BTN_BB, CO_BB, SB_BB, BTN_BB_3B, a board from
  `fh/index.json`, bet sizes from the solver tree. Each action must be one the solver takes at least 15% of the time
  (the freezer checks), unless `mistake`.
- **Famous hands** (`kind: "famous"`): any number of players, `spot: null`, `event`, `blinds`, a `name` per seat and
  `sources` — at least two public reports that agree on the cards and actions. A heads-up match adds
  `"headsUp": true` (seats SB = button and BB: the SB acts first preflop and last after the flop); `dead` adds
  dead money such as antes to the pot, in bb. Our own words only; no copied text.
- Every hand says when a good decision lost or a bad one won.
