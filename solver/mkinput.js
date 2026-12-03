#!/usr/bin/env node
// Writes the TexasSolver input for one flop to stdout.
//
// Usage: node mkinput.js <board, e.g. Kd,7s,2c> <result json path> [--spot BTN_BB] [--tree simple|full]
//                        [--threads N] [--iters N] [--accuracy X] [--ranges auto|charts|solver] [--dump-rounds 1|2]
// Spots (the out-of-position player acts first on the flop):
//   BTN_BB     BTN opens, BB calls                      (BB has no lead: the root is always CHECK)
//   CO_BB      CO opens, BB calls                       (same shape)
//   SB_BB      SB opens, BB calls                       (SB is OOP and the preflop raiser: it may c-bet first)
//   BTN_BB_3B  BTN opens, BB 3-bets, BTN calls          (BB is OOP and the aggressor: it may c-bet first)
//   SB_BB_L    SB limps, BB checks                      (limped pot, 2bb: either player may bet first)
//   SB_BB_LR   SB limps, BB raises, SB calls            (BB is IP and the aggressor; needs PREFLOP.limp)
// Ranges:
//   solver  from app/src/preflop_data.js (GTOpen preflop solve, #8): each hand weighted by how often it
//           takes that line (raise %, call %, 3-bet %, call-vs-3-bet %); pot and stacks follow its sizes
//   charts  from the app's hand-written charts (core.js); only BTN_BB has charts for both players
//   auto    solver when preflop_data.js exists, else charts (default)
// Trees:
//   simple  flop: the aggressor's two c-bet sizes (33% / 75%), call or fold against them; one size later
//   full    adds raises on the flop (check-raise, re-raise); turn/river one size plus all-in.
//           (TexasSolver's raise cap is fixed at 4; two sizes plus sized raises on every street made a
//           20GB+ tree that did not finish one flop in an hour.)
// --accuracy is the target exploitability in % of the pot (TexasSolver's set_accuracy).
//
// Note: this file was first rewritten from the documented behaviour after the original was lost, and
// checked against solver/results_simple/As7d2c.json (same hand counts for both players).

const fs = require("fs");
const path = require("path");
const C = require(path.join(__dirname, "..", "app", "src", "core.js"));

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? args[i + 1] : def; };
const board = args[0], out = args[1];
const fail = msg => { console.error(msg); process.exit(1); };
if (!board || !out || !/^([2-9TJQKA][shdc],){2}[2-9TJQKA][shdc]$/.test(board))
  fail("usage: node mkinput.js <board like Kd,7s,2c> <result json> [--spot BTN_BB] [--tree simple|full] [--threads N] [--iters N] [--accuracy X] [--ranges auto|charts|solver]");
const spot = opt("spot", "BTN_BB"), tree = opt("tree", "full"), rangesOpt = opt("ranges", "auto");
if (!["simple", "full"].includes(tree)) fail("--tree must be simple or full");
const threads = +opt("threads", 8), iters = +opt("iters", 300), accuracy = +opt("accuracy", 0.5);
const dumpRounds = +opt("dump-rounds", 1);   // 1 = flop decisions only; 2 adds every turn card (full-hand mode, #12)

// preflop solve data (app/src/preflop_data.js: "const PREFLOP = {...};")
let PRE = null;
const preFile = path.join(__dirname, "..", "app", "src", "preflop_data.js");
if (rangesOpt !== "charts" && fs.existsSync(preFile)) {
  const txt = fs.readFileSync(preFile, "utf8");
  PRE = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
}
if (rangesOpt === "solver" && !PRE) fail("--ranges solver needs app/src/preflop_data.js");

// TexasSolver range syntax: "AA,KQs:0.5,..."
// FLOOR > 0 keeps every hand in the range at that weight at least, so full-hand mode has a strategy for any
// hand the player takes there (the limp spots: a player may limp a hand perfect play never limps)
let FLOOR = 0;
function rangeString(weightOf) {
  return C.ALL_KEYS.map(k => [k, Math.max(FLOOR, Math.round(weightOf(k) * 1000) / 1000)]).filter(([, w]) => w > Math.min(0.005, FLOOR / 2 || 0.005))
    .map(([k, w]) => (w === 1 ? k : `${k}:${w}`)).join(",");
}
// weight = share of the hand (in %) that takes action column `col` in a PREFLOP table
const fromTable = (table, col) => k => ((table.hands[k] || [0, 0, 0])[col] || 0) / 100;
function need(obj, key, what) {
  if (!obj || !obj[key]) fail(`preflop_data.js has no ${what} "${key}"`);
  return obj[key];
}

let ipR, oopR, pot, stack, oopLeads;
if (PRE) {
  const rfi = p => need(PRE.rfi, p, "first-in table"), vs = id => need(PRE.vs, id, "facing-an-open table");
  if (spot === "BTN_BB" || spot === "CO_BB") {
    const opener = spot.slice(0, spot.indexOf("_")), o = rfi(opener), d = vs(`BB_vs_${opener}`);
    ipR = fromTable(o, 0); oopR = fromTable(d, 1);
    pot = 2 * o.open + 0.5; stack = 100 - o.open; oopLeads = false;
  } else if (spot === "SB_BB") {
    const o = rfi("SB"), d = vs("BB_vs_SB");
    ipR = fromTable(d, 1); oopR = fromTable(o, 0);
    pot = 2 * o.open; stack = 100 - o.open; oopLeads = true;
  } else if (spot === "BTN_BB_3B") {
    const d = vs("BB_vs_BTN"), t = need(PRE.vs3 || {}, "BTN_vs_BB", "facing-a-3-bet table");
    oopR = k => fromTable(d, 0)(k); ipR = fromTable(t, 1);
    pot = 2 * d.threeTo + 0.5; stack = 100 - d.threeTo; oopLeads = true;
  } else if (spot === "SB_BB_L" || spot === "SB_BB_LR") {
    // the Small Blind limps; L: the Big Blind checks; LR: the Big Blind raises and the Small Blind calls
    const o = rfi("SB"), lp = need(PRE, "limp", "limp tables (solver/preflop/to_app.py)");
    const bb = need(lp, "BB", "limp table"), sbR = need(lp, "SB_vs_R", "limp table");
    if (spot === "SB_BB_L") {
      oopR = fromTable(o, 1); ipR = fromTable(bb, 1);
      pot = 2; stack = 99; oopLeads = true;             // nobody raised: either player may bet first
    } else {
      oopR = k => fromTable(o, 1)(k) * fromTable(sbR, 1)(k); ipR = fromTable(bb, 0);
      pot = 2 * sbR.facing; stack = 100 - sbR.facing; oopLeads = false;
    }
    FLOOR = 0.01;                                       // TexasSolver leaves out hands under 1%
  } else fail(`unknown spot ${spot}`);
} else {
  if (spot !== "BTN_BB") fail(`spot ${spot} needs app/src/preflop_data.js (the charts only cover BTN vs BB)`);
  // BTN = open-raise hands at weight 1, mixed at 0.5; BB = calls vs BTN at 1, call-or-fold and 3-bet-or-call at 0.5
  ipR = k => ({ R: 1, M: 0.5 })[C.actionOf("BTN", k)] || 0;
  oopR = k => ({ C: 1, CF: 0.5, "3C": 0.5 })[C.vsAction("BB_vs_BTN", k)] || 0;
  pot = 5.5; stack = 97.5; oopLeads = false;
}
const r2 = x => Math.round(x * 100) / 100;
// TexasSolver rounds bets to whole chips: in a 2bb limped pot 33% and 75% would both become 1bb, so that spot is
// solved in 0.1bb chips (x10); solver/fullhand/pack.py divides the amounts back (keep SCALE in sync there)
const SCALE = { SB_BB_L: 10 }[spot] || 1;
pot *= SCALE; stack *= SCALE;

const L = [
  `set_pot ${r2(pot)}`,
  `set_effective_stack ${r2(stack)}`,
  `set_board ${board}`,
  `set_range_ip ${rangeString(ipR)}`,
  `set_range_oop ${rangeString(oopR)}`,
  // flop: the preflop caller never leads; the preflop raiser has two c-bet sizes
  "set_bet_sizes ip,flop,bet,33,75",
];
if (oopLeads) L.push("set_bet_sizes oop,flop,bet,33,75");
if (tree === "simple") {
  L.push(
    "set_bet_sizes oop,turn,bet,66", "set_bet_sizes ip,turn,bet,66",
    "set_bet_sizes oop,river,bet,66", "set_bet_sizes ip,river,bet,66",
  );
} else {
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
  `set_dump_rounds ${dumpRounds}`,
  `dump_result ${out.replace(/\\/g, "/")}`,
);
process.stdout.write(L.join("\n") + "\n");
