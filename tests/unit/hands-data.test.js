// The frozen example hands (app/src/hands_data.js, written by hands/freeze.js) are consistent.
// Run: node tests/unit/hands-data.test.js
const fs = require("fs"), path = require("path");
const f = path.join(__dirname, "../../app/src/hands_data.js");
let fail = 0;
const ok = (n, cond, d = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!cond) fail++; };
if (!fs.existsSync(f)) { ok("hands_data_exists", false, f); process.exit(1); }
const HANDS = new Function(fs.readFileSync(f, "utf8") + "; return HANDS;")();
ok("has_hands", Array.isArray(HANDS) && HANDS.length > 0);
for (const h of HANDS) {
  const seats = h.seats.map(s => s.seat);
  h.steps.forEach((st, i) => {
    const prev = h.steps[i - 1];   // no new card and the same players: the bars must not move
    if (prev && prev.street === st.street && prev.folded.length === st.folded.length && JSON.stringify(prev.eq) !== JSON.stringify(st.eq))
      ok("eq_stable_within_street", false, `${h.id} step ${i + 1}: ${JSON.stringify(prev.eq)} -> ${JSON.stringify(st.eq)}`);
    const at = `${h.id} step ${i + 1}`, live = seats.filter(s => !st.folded.includes(s)), sum = live.reduce((a, s) => a + (st.eq[s] || 0), 0);
    if (Math.abs(sum - 100) > 1) ok("eq_sums_to_100", false, `${at}: ${JSON.stringify(st.eq)}`);
    if (st.folded.some(s => st.eq[s] !== undefined)) ok("folded_has_no_eq", false, at);
    if (!(st.pot > 0)) ok("pot_present", false, at);
    if (h.kind === "famous" && st.solver) ok("famous_has_no_solver", false, at);
    if (st.solver) {
      const mine = st.solver.find(r => r[2]);
      if (!mine) ok("solver_marks_scripted_action", false, at);
      else if (mine[1] < 15 && !st.mistake) ok("solver_threshold", false, `${at}: ${mine[0]} ${mine[1]}%`);
    }
  });
}
ok("all_steps_checked", fail === 0);
process.exit(fail ? 1 : 0);
