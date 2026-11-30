// Heads-up push/fold Nash equilibrium, Small Blind against Big Blind, no antes, no rake.
// Rebuilds app/src/nash_data.js: for every stack and every hand class, the EV of the aggressive play
// (SB all-in, BB call) minus the EV of folding, in bb, at the equilibrium.
//
// 1. Equity of every hand class against every other, with card removal: for each pair of classes, every
//    pair of non-overlapping combos is weighted equally; boards are sampled (Monte Carlo).
// 2. Fictitious play: each side best-responds to the other's average strategy until neither can gain.
//
// Usage: node nash/compute.js [boards per class pair, default 4000] > nash/out.js
//        node nash/compare.js nash/out.js app/src/nash_data.js
const { ALL_KEYS, eval7, RANKS } = require("../app/src/core.js");
const BOARDS = +(process.argv[2] || 4000);
const STACKS = [5, 8, 10, 12, 15, 20];

// combos of a class as card ids (rank * 4 + suit), the same encoding as core.js
function combos(key) {
  const r1 = RANKS.indexOf(key[0]), r2 = RANKS.indexOf(key[1]), out = [];
  for (let s1 = 0; s1 < 4; s1++) for (let s2 = 0; s2 < 4; s2++) {
    const a = r1 * 4 + s1, b = r2 * 4 + s2;
    if (key.length === 2) { if (s1 < s2) out.push([a, b]); }
    else if (key[2] === "s" ? s1 === s2 : s1 !== s2) out.push([a, b]);
  }
  return out;
}
const C = ALL_KEYS.map(combos), N = ALL_KEYS.length;

// deterministic random numbers, so a run can be repeated
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };

// E[i][j] = equity of class i against class j; W[i][j] = number of non-overlapping combo pairs
const E = Array.from({ length: N }, () => new Float64Array(N)), W = Array.from({ length: N }, () => new Float64Array(N));
const deck = new Int32Array(52);
for (let i = 0; i < N; i++) for (let j = i; j < N; j++) {
  const pairs = [];
  for (const a of C[i]) for (const b of C[j]) if (a[0] !== b[0] && a[0] !== b[1] && a[1] !== b[0] && a[1] !== b[1]) pairs.push([a, b]);
  W[i][j] = W[j][i] = pairs.length;
  if (!pairs.length) continue;
  let win = 0;
  for (let t = 0; t < BOARDS; t++) {
    const [a, b] = pairs[t % pairs.length];
    let n = 0;
    for (let c = 0; c < 52; c++) if (c !== a[0] && c !== a[1] && c !== b[0] && c !== b[1]) deck[n++] = c;
    for (let k = 0; k < 5; k++) { const r = k + Math.floor(rnd() * (n - k)); const x = deck[k]; deck[k] = deck[r]; deck[r] = x; }
    const board = [deck[0], deck[1], deck[2], deck[3], deck[4]];
    const va = eval7([a[0], a[1], ...board]), vb = eval7([b[0], b[1], ...board]);
    win += va > vb ? 1 : va === vb ? 0.5 : 0;
  }
  E[i][j] = win / BOARDS; E[j][i] = 1 - E[i][j];
}

// EVs relative to folding: SB fold loses its 0.5bb, BB fold loses its 1bb
function pushEV(i, call, S) {     // SB hand i goes all-in against BB calling strategy `call`
  let w = 0, ev = 0;
  for (let j = 0; j < N; j++) { const p = W[i][j]; if (!p) continue; w += p; ev += p * (call[j] * (2 * S * E[i][j] - S) + (1 - call[j]) * 1); }
  return ev / w + 0.5;
}
function callEV(j, push, S) {     // BB hand j calls against SB pushing strategy `push`
  let w = 0, ev = 0;
  for (let i = 0; i < N; i++) { const p = W[i][j] * push[i]; if (!p) continue; w += p; ev += p * (2 * S * E[j][i] - S); }
  return w ? ev / w + 1 : 1;      // nothing pushes: calling never happens, treat as +1 so it stays "call"
}

const out = {};
for (const S of STACKS) {
  let push = new Float64Array(N).fill(1), call = new Float64Array(N).fill(0.5);
  for (let it = 1; it <= 3000; it++) {
    const br = Float64Array.from({ length: N }, (_, i) => (pushEV(i, call, S) > 0 ? 1 : 0));
    for (let i = 0; i < N; i++) push[i] += (br[i] - push[i]) / (it + 1);
    const bc = Float64Array.from({ length: N }, (_, j) => (callEV(j, push, S) > 0 ? 1 : 0));
    for (let j = 0; j < N; j++) call[j] += (bc[j] - call[j]) / (it + 1);
  }
  const r = x => Math.round(x * 100) / 100;
  out[S] = { push: ALL_KEYS.map((_, i) => r(pushEV(i, call, S))), call: ALL_KEYS.map((_, j) => r(callEV(j, push, S))) };
  process.stderr.write(`${S}bb: SB pushes ${Math.round(push.reduce((a, x, i) => a + x * C[i].length, 0) / 13.26)}%, BB calls ${Math.round(call.reduce((a, x, j) => a + x * C[j].length, 0) / 13.26)}%\n`);
}
process.stdout.write("const NASH = " + JSON.stringify(out) + ";\n");
