// Preflop noise smoothing (app/src/core.js smoothHands / smoothPreflop). Run: node tests/unit/smooth.test.js
const C = require("../../app/src/core.js"), fs = require("fs"), path = require("path");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const F = [0, 0, 100], CALL = [0, 100, 0], R = [100, 0, 0];
const load = f => { const s = fs.readFileSync(path.join(__dirname, "../../app/src", f), "utf8"); return eval("(" + s.replace(/^const PREFLOP\w*\s*=\s*/, "").replace(/;\s*$/, "") + ")"); };

{ // a lone fold between two calls is blended to a mix of both
  const h = { Q6o: CALL, Q5o: CALL, Q4o: F, Q3o: CALL, Q2o: CALL };
  const ch = C.smoothHands(h);
  ok("lone_flip_blended", ch.join() === "Q4o" && h.Q4o[1] >= 15 && h.Q4o[2] >= 15, JSON.stringify(h.Q4o));
}
{ // neighbours that disagree, or a mixed cell: left alone
  const h = { Q6o: R, Q5o: CALL, Q4o: F, Q3o: F };
  ok("neighbours_disagree_untouched", C.smoothHands(h).length === 0);
  const m = { Q6o: CALL, Q5o: [0, 50, 50], Q4o: CALL };
  ok("mixed_cell_untouched", C.smoothHands(m).length === 0);
}
{ // an edge kicker (no lower neighbour) and A5 are never touched
  const h = { Q3o: CALL, Q2o: F };
  ok("edge_kicker_untouched", C.smoothHands(h).length === 0);
  const a = { A6s: CALL, A5s: R, A4s: CALL };
  ok("a5_kept", C.smoothHands(a).length === 0 && a.A5s[0] === 100);
}
{ // the reported case: BB vs SB, offsuit queens
  const P = load("preflop_data.js"), ch = C.smoothPreflop(P), h = P.vs.BB_vs_SB.hands;
  ok("reported_q4o_mixed", h.Q4o[1] >= 15 && h.Q4o[2] >= 15, JSON.stringify(h.Q4o));
  ok("idempotent", C.smoothPreflop(P) === ch);
  ok("few_cells", ch.length > 0 && ch.length < 60, ch.length + " cells");
  ok("not_enumerable", !Object.keys(P).includes("_smoothed"));
}
process.exit(fail ? 1 : 0);
