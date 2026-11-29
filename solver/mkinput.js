#!/usr/bin/env node
// Writes the TexasSolver input for one flop to stdout.
// Spot: BTN opens 2.5bb, BB calls. Pot 5.5bb, effective stack 97.5bb. BB acts first (OOP).
// Ranges come from the app's own charts (app/src/core.js), so preflop and postflop agree:
//   BTN = open-raise hands at weight 1, mixed hands at 0.5
//   BB  = calls vs BTN at weight 1; call-or-fold and 3-bet-or-call hands at 0.5 (3-bet-only hands are gone)
//
// Usage: node mkinput.js <board, e.g. Kd,7s,2c> <result json path> [--tree simple|full]
//                        [--threads N] [--iters N] [--accuracy X]
//   simple: BB checks, BTN checks / bets 33% / 75%, BB calls or folds. One size later streets. ~2.5GB RAM.
//   full:   adds BB check-raise and BTN re-raise on the flop; turn/river one size plus all-in.
// --accuracy is the target exploitability in % of the pot (TexasSolver's set_accuracy).
//
// Note: this file was rewritten from the documented behaviour after the original was lost.
// It was checked against solver/results_simple/As7d2c.json: same hand counts for both players.

const path = require("path");
const C = require(path.join(__dirname, "..", "app", "src", "core.js"));

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : def; };
const board = args[0], out = args[1];
if (!board || !out || !/^([2-9TJQKA][shdc],){2}[2-9TJQKA][shdc]$/.test(board)) {
  console.error("usage: node mkinput.js <board like Kd,7s,2c> <result json> [--tree simple|full] [--threads N] [--iters N] [--accuracy X]");
  process.exit(1);
}
const tree = opt("tree", "full");
if (!["simple", "full"].includes(tree)) { console.error("--tree must be simple or full"); process.exit(1); }
const threads = +opt("threads", 8), iters = +opt("iters", 300), accuracy = +opt("accuracy", 0.5);

// TexasSolver range syntax: "AA,KQs:0.5,..."
function rangeString(weightOf) {
  return C.ALL_KEYS.map(k => [k, weightOf(k)]).filter(([, w]) => w > 0)
    .map(([k, w]) => (w === 1 ? k : `${k}:${w}`)).join(",");
}
const btn = rangeString(k => ({ R: 1, M: 0.5 })[C.actionOf("BTN", k)] || 0);
const bb = rangeString(k => ({ C: 1, CF: 0.5, "3C": 0.5 })[C.vsAction("BB_vs_BTN", k)] || 0);

const L = [
  "set_pot 5.5",
  "set_effective_stack 97.5",
  `set_board ${board}`,
  `set_range_ip ${btn}`,
  `set_range_oop ${bb}`,
  // flop: no BB lead (so the root is always CHECK), BTN two c-bet sizes
  "set_bet_sizes ip,flop,bet,33,75",
];
if (tree === "simple") {
  L.push(
    "set_bet_sizes oop,turn,bet,66", "set_bet_sizes ip,turn,bet,66",
    "set_bet_sizes oop,river,bet,66", "set_bet_sizes ip,river,bet,66",
  );
} else {
  // The app trains flop decisions, so the flop gets the real options (two c-bet sizes, check-raise,
  // re-raise over a check-raise). Turn and river get one bet size, with all-in as the only bigger
  // option ("allin" adds an all-in bet/raise). TexasSolver's raise cap is fixed at 4, and two sizes
  // plus sized raises on every street made a 20GB+ tree that ran for over an hour per flop.
  L.push(
    "set_bet_sizes oop,flop,raise,60", "set_bet_sizes ip,flop,raise,60",
    "set_bet_sizes oop,turn,bet,66", "set_bet_sizes oop,turn,allin",
    "set_bet_sizes ip,turn,bet,66", "set_bet_sizes ip,turn,allin",
    "set_bet_sizes oop,river,bet,75", "set_bet_sizes oop,river,allin",
    "set_bet_sizes ip,river,bet,75", "set_bet_sizes ip,river,allin",
  );
}
L.push(
  "set_allin_threshold 0.67",
  "build_tree",
  `set_thread_num ${threads}`,
  `set_accuracy ${accuracy}`,
  `set_max_iteration ${iters}`,
  "set_print_interval 10",
  "set_use_isomorphism 1",
  "start_solve",
  "set_dump_rounds 1",          // flop decisions only; the app does not use turn/river yet (#12)
  `dump_result ${out.replace(/\\/g, "/")}`,
);
process.stdout.write(L.join("\n") + "\n");
