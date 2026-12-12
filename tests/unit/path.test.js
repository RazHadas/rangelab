// Learning path logic (app/src/path_logic.js). Run: node tests/unit/path.test.js
const L = require("../../app/src/path_logic.js"), fs = require("fs");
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
  const P = L.freshPath(); for (let i = 0; i < 50; i++) L.recordAnswer(P, "open", i % 10 >= 3, D1);   // 70% < 75% (1 star on an 85% bar)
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
run("every_lesson_in_one_stage", () => {
  const ids = L.PATH.flatMap(s => s.lessons), src = ["learn.js", "learn_more.js"].map(f => fs.readFileSync(__dirname + "/../../app/src/" + f, "utf8")).join(" ");
  const lessons = [...src.matchAll(/{ id: "([a-z0-9-]+)", title:/g)].map(m => m[1]);
  ok("every_lesson_in_one_stage", new Set(ids).size === ids.length && lessons.every(l => ids.includes(l)) && ids.every(l => lessons.includes(l)),
    "missing: " + lessons.filter(l => !ids.includes(l)) + " extra: " + ids.filter(l => !lessons.includes(l)));
});
run("map_new_player", () => {
  const m = L.mapState(L.freshPath(), all), c = m.chapters;
  ok("map_new_player", c[0].state === "current" && c[0].lessons[0].state === "current" && c[0].lessons[1].state === "locked" && c[0].bossState === "locked"
    && c.slice(1).every(x => x.state === "locked") && m.next.kind === "lesson" && m.next.id === "basics", JSON.stringify(m.next));
});
run("map_boss_after_lessons", () => {
  const P = L.freshPath(); L.PATH[0].lessons.forEach(id => P.done[id] = D1);
  const m = L.mapState(P, all);
  ok("map_boss_after_lessons", m.chapters[0].bossState === "current" && m.next.kind === "boss" && m.next.stage === "open", JSON.stringify(m.next));
});
run("map_passed_stage_marks_lessons_done", () => {
  const P = L.freshPath(); P.passed.open = D1;
  const m = L.mapState(P, all);
  ok("map_passed_stage_marks_lessons_done", m.chapters[0].state === "done" && m.chapters[0].lessons.every(l => l.state === "done") && m.chapters[1].state === "current" && m.next.id === "three-or-fold");
});
run("map_stage_without_drill_done_by_lessons", () => {
  const P = L.freshPath(); L.PATH.slice(0, 6).forEach(s => P.passed[s.id] = D1);
  const av = d => d !== "hand", m = L.mapState(P, av), full = m.chapters.find(x => x.id === "full");
  ok("no_drill_current_until_read", full.state === "current" && full.bossState === null && m.next.id === "turn-cards");
  L.PATH.find(s => s.id === "full").lessons.forEach(id => P.done[id] = D1);
  const m2 = L.mapState(P, av);
  ok("no_drill_done_when_read", m2.chapters.find(x => x.id === "full").state === "done" && m2.next.stage === "short", JSON.stringify(m2.next));
});
run("migrate_read_once", () => {
  const P = Object.assign(L.freshPath(), { read: { open: true } }); delete P.done;
  const a = L.migrateRead(P), b = L.migrateRead(P);
  ok("migrate_read_once", a && !b && L.PATH[0].lessons.every(id => P.done[id]) && !P.done["three-or-fold"]);
});
run("skip_test_pass_and_fail", () => {
  const P = L.freshPath();
  P.test = L.skipTestFor("vs-3bet", all);
  ok("skip_test_uses_stage_before", P.test.stage === "odds");
  let r; for (let i = 0; i < 10; i++) r = L.skipTestAnswer(P, "odds", i !== 3, D1) || r;
  ok("skip_test_pass_opens_all_before", r.passed && P.passed.open && P.passed["vs-raise"] && P.passed.odds && !P.passed["vs-3bet"] && P.test === null);
  const Q = L.freshPath(); Q.test = L.skipTestFor("vs-raise", all); let r2;
  for (let i = 0; i < 10; i++) r2 = L.skipTestAnswer(Q, "open", i < 7, D1) || r2;
  ok("skip_test_fail_keeps_locked", !r2.passed && r2.c === 7 && !Q.passed.open && Q.test === null);
  ok("skip_test_ignores_other_stage", (() => { const R = L.freshPath(); R.test = L.skipTestFor("vs-raise", all); return L.skipTestAnswer(R, "odds", true, D1) === null && R.test.n === 0; })());
  ok("skip_test_none_for_first", L.skipTestFor("open", all) === null);
});
// ===== stars: 3 = the stage's bar, 2 = 5 points less, 1 = 10 points less; 1 star passes; the best is kept =====
const feed = (P, id, right, n) => { let last; for (let i = 0; i < n; i++) last = L.recordAnswer(P, id, i < right, D1); return last; };
run("stars_thresholds", () => {
  const o = S("odds"), f = S("full");
  ok("stars_thresholds", [69, 70, 74, 75, 79, 80, 100].map(p => L.starsFor(o, p)).join() === "0,1,1,2,2,3,3" && L.starsFor(f, 49) === 0 && L.starsFor(f, 50) === 1 && L.starsFor(f, 60) === 3,
    [69, 70, 74, 75, 79, 80, 100].map(p => L.starsFor(o, p)).join());
});
run("one_star_passes", () => {
  const P = L.freshPath(), r = feed(P, "odds", 14, 20);   // 70%
  ok("one_star_passes", r.passedNow && r.starsNow === 1 && P.passed.odds && L.stageStars(P, S("odds")) === 1, JSON.stringify(r));
});
run("stars_rise_and_never_drop", () => {
  const P = L.freshPath(); feed(P, "odds", 14, 20);
  const seen = []; for (let i = 0; i < 20; i++) seen.push(L.recordAnswer(P, "odds", true, D1));   // the window climbs to 100%
  const same = feed(P, "odds", 20, 20);
  feed(P, "odds", 0, 20);              // 0%
  ok("stars_rise_and_never_drop", seen.map(r => r.starsNow).filter(Boolean).join() === "2,3" && !seen.some(r => r.passedNow) && same.starsNow === 0
    && L.stageStars(P, S("odds")) === 3 && L.stageProgress(P, S("odds")).stars === 3, seen.map(r => r.starsNow).join(""));
});
run("no_stars_before_window_full", () => { const P = L.freshPath(); const r = feed(P, "odds", 19, 19); ok("no_stars_before_window_full", !r.starsNow && L.stageStars(P, S("odds")) === 0); });
run("legacy_passed_stars", () => {
  const P = L.freshPath(); delete P.stars; P.passed = { open: "2026-01-01", "vs-raise": "migrated", odds: "skipped:2026-01-02" };
  ok("legacy_passed_stars", L.stageStars(P, S("open")) === 3 && L.stageStars(P, S("vs-raise")) === 3 && L.stageStars(P, S("odds")) === 1 && L.stageStars(P, S("vs-3bet")) === 0);
  feed(P, "odds", 20, 20); ok("legacy_skipped_can_rise", L.stageStars(P, S("odds")) === 3);
});
run("next_star", () => {
  const o = S("odds");
  ok("next_star", JSON.stringify(L.nextStar(o, { n: 20, pct: 73, stars: 1 })) === JSON.stringify({ stars: 2, need: 75 })
    && L.nextStar(o, { n: 20, pct: 85, stars: 3 }) === null && L.nextStar(o, { n: 5, pct: 60, stars: 0 }).need === 70);
});
process.exit(fail ? 1 : 0);
