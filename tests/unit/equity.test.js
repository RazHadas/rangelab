// equityMulti: each player's share of the pot in %, any number of players. Run: node tests/unit/equity.test.js
const C = require("../../app/src/core.js");
const c = s => s.match(/../g).map(x => "23456789TJQKA".indexOf(x[0]) * 4 + "shdc".indexOf(x[1]));
let fail = 0;
// fixed-seed rng so sampled results are the same on every run
const rng = (a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(12345);
const ok = (n, cond, d = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!cond) fail++; };
const run = (n, f) => { try { f(); } catch (e) { ok(n, false, e.message); } };
run("aa_vs_kk_preflop", () => { const r = C.equityMulti([c("AsAh"), c("KsKh")], [], 20000, rng); ok("aa_vs_kk_preflop", Math.abs(r[0] - 82.4) < 1.5, r.join("/")); });
run("river_board_straight_splits", () => { const r = C.equityMulti([c("2c3d"), c("4c5d")], c("6h7s8d9cTh"), 1).map(Math.round); ok("river_board_straight_splits", r[0] === 50 && r[1] === 50, r.join("/")); });
run("river_exact_winner", () => { const r = C.equityMulti([c("AsAh"), c("KsKh")], c("2c7d9hJsQd"), 1); ok("river_exact_winner", r[0] === 100 && r[1] === 0, r.join("/")); });
run("three_way_sums_to_100", () => { const r = C.equityMulti([c("AsAh"), c("KsKh"), c("QsQh")], c("2c7d9h"), 5000, rng); ok("three_way_sums_to_100", Math.abs(r.reduce((a, b) => a + b, 0) - 100) < 1e-6 && r[0] > 75 && Math.abs(r[1] - r[2]) < 3, r.join("/")); });
run("turn_enumerated_ignores_rng", () => { const a = C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9cJd"), 1, () => 0.1), b = C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9cJd"), 1, () => 0.9); ok("turn_enumerated_ignores_rng", JSON.stringify(a) === JSON.stringify(b), a.join("/")); });
run("six_players", () => { const r = C.equityMulti([c("AsAh"), c("KsKh"), c("QsQh"), c("JsJh"), c("TsTh"), c("9s9h")], [], 3000, rng); ok("six_players", r.length === 6 && Math.abs(r.reduce((a, b) => a + b, 0) - 100) < 1e-6, r.map(x => x.toFixed(1)).join("/")); });
run("exact_everywhere", () => { const a = C.equityMulti([c("9c9d"), c("QdJd")], [], 1, () => 0.1), b = C.equityMulti([c("9c9d"), c("QdJd")], [], 1, () => 0.7);
  ok("exact_everywhere", JSON.stringify(a) === JSON.stringify(b) && Math.abs(a[0] - 52.04) < 0.05, a.map(x => x.toFixed(2)).join("/")); });
run("flop_exact", () => { const a = C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9c"), 1, () => 0.1), b = C.equityMulti([c("AsKs"), c("QhQd")], c("2s7s9c"), 1, () => 0.9);
  ok("flop_exact", JSON.stringify(a) === JSON.stringify(b), a.map(x => x.toFixed(2)).join("/")); });
process.exit(fail ? 1 : 0);
