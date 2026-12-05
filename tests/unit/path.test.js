// Learning path logic (app/src/path_logic.js). Run: node tests/unit/path.test.js
const L = require("../../app/src/path_logic.js");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const run = (n, f) => { try { f(); } catch (e) { ok(n, false, e.stack.split("\n").slice(0, 2).join(" ")); } };
const all = () => true, D1 = "2026-12-05", D2 = "2026-12-06";
const S = id => L.PATH.find(s => s.id === id);
run("eight_stages_in_order", () => ok("eight_stages_in_order", L.PATH.map(s => s.id).join() === "open,vs-raise,odds,vs-3bet,cbet,defend,full,short"));
run("stage_mapping", () => {
  const m = [["rfi", null, "open"], ["vs", null, "vs-raise"], ["vs3", null, "vs-3bet"], ["vs4", null, null], ["post", "first", "cbet"], ["post", "vsCheck", "cbet"],
    ["post", "vsBet", "defend"], ["post", "vsRaise", null], ["hand", null, "full"], ["pf", null, "short"], ["math", null, "odds"]];
  ok("stage_mapping", m.every(([a, k, s]) => L.stageForAnswer(a, k) === s), JSON.stringify(m.map(([a, k]) => L.stageForAnswer(a, k))));
});
run("pass_at_exact_bar_when_window_full", () => {
  const P = L.freshPath(); let passed = false;
  for (let i = 0; i < 30; i++) passed = L.recordAnswer(P, "open", i >= 30 - 26 || i < 0 ? true : i % 1 === 0 && i < 4 ? false : true, D1).passedNow || passed;
  const pr = L.stageProgress(P, S("open"));   // 26/30 = 86.7% >= 85%
  ok("pass_at_exact_bar_when_window_full", passed && pr.passed && pr.n === 30, JSON.stringify(pr));
});
run("not_passed_before_window_full", () => { const P = L.freshPath(); for (let i = 0; i < 29; i++) L.recordAnswer(P, "open", true, D1); ok("not_passed_before_window_full", !L.stageProgress(P, S("open")).passed); });
run("below_bar_not_passed_and_window_capped", () => {
  const P = L.freshPath(); for (let i = 0; i < 50; i++) L.recordAnswer(P, "open", i % 5 !== 0, D1);   // 80% < 85%
  const pr = L.stageProgress(P, S("open")); ok("below_bar_not_passed_and_window_capped", !pr.passed && P.recent.open.length === 30, JSON.stringify(pr));
});
run("never_unpassed", () => {
  const P = L.freshPath(); for (let i = 0; i < 30; i++) L.recordAnswer(P, "open", true, D1);
  for (let i = 0; i < 30; i++) L.recordAnswer(P, "open", false, D1); ok("never_unpassed", L.stageProgress(P, S("open")).passed);
});
run("full_hand_bar_6_of_10", () => { const P = L.freshPath(); [1, 1, 1, 0, 1, 0, 1, 0, 1, 0].forEach(x => L.recordAnswer(P, "full", !!x, D1)); ok("full_hand_bar_6_of_10", L.stageProgress(P, S("full")).passed); });
run("daily_count_and_rollover", () => {
  const P = L.freshPath(); for (let i = 0; i < 12; i++) L.recordAnswer(P, "open", true, D1);
  const a = P.today; L.recordAnswer(P, "open", true, D2); ok("daily_count_and_rollover", a === 12 && P.today === 1 && P.day === D2, `${a} ${P.today}`);
});
run("current_stage_skips_passed_and_unavailable", () => {
  const P = L.freshPath(); P.passed.open = D1;
  const st = L.availableStages(d => d !== "vs");   // facing-a-raise drill missing
  ok("current_stage_skips_passed_and_unavailable", L.currentStage(P, st).id === "odds" && st.length === 7, L.currentStage(P, st).id);
});
run("all_passed_gives_null", () => { const P = L.freshPath(); L.PATH.forEach(s => P.passed[s.id] = D1); ok("all_passed_gives_null", L.currentStage(P, L.availableStages(all)) === null); });
run("migrate_from_lifetime_stats", () => {
  const stats = { pos: { UTG: { n: 20, c: 19 }, BTN: { n: 20, c: 18 } }, vs: { BB_vs_BTN: { n: 10, c: 5 }, BTN_vs_BB_3B: { n: 40, c: 36 } }, pf: {},
    post: { "BTN_BB:first": { n: 20, c: 17 }, "CO_BB:vsCheck": { n: 15, c: 12 }, "BTN_BB:vsBet": { n: 30, c: 10 } }, odds: { n: 10, c: 9 }, dec: { n: 10, c: 9 }, hands: { n: 3, c: 3 },
    _ids: { vs: ["BB_vs_BTN"], vs3: ["BTN_vs_BB_3B"] } };
  const P = L.freshPath(), got = L.migrate(P, stats, L.availableStages(all)).sort().join();
  ok("migrate_from_lifetime_stats", got === "cbet,odds,open,vs-3bet", got);   // vs-raise weak, defend weak, full too few
});
run("warmup_once_per_day_quick_stages_only", () => {
  const P = L.freshPath(); P.passed.odds = D1; P.passed.full = D1;
  const none = L.warmupPick(P, L.availableStages(all), D2, () => 0.5);
  P.passed.open = D1; const w = L.warmupPick(P, L.availableStages(all), D2, () => 0.5), again = L.warmupPick(P, L.availableStages(all), D2, () => 0.5);
  ok("warmup_once_per_day_quick_stages_only", none === null && w && w.id === "open" && again === null, JSON.stringify([none, w && w.id, again]));
});
process.exit(fail ? 1 : 0);
