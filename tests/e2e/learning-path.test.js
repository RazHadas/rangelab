// Learning path: a new player is led from the welcome to a passed stage without choosing anything; existing players
// start at the right stage; warm-up, daily goal, Math stage and the "All" escapes work. Phone size, light and dark.
const { chromium } = require("./pw");
const base = process.argv[2].replace(/#.*$/, ""); let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const steps = async p => { for (let i = 0; i < 12 && await p.locator(".lnext").count(); i++) { await p.click(".lnext"); await p.waitForTimeout(60); } };
const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
async function fresh(b, scheme, store) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, serviceWorkers: "block" })).newPage();
  p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.goto(base); await p.evaluate(s => { localStorage.clear(); if (s) localStorage.setItem("rangelab.v1", JSON.stringify(s)); }, store);
  await p.goto(base + "#train"); await p.reload(); await p.waitForTimeout(600);
  return p;
}
(async () => {
  const b = await chromium.launch();
  for (const scheme of ["light", "dark"]) {
    const T = n => `${scheme} ${n}`;
    // 1. a brand-new player
    let p = await fresh(b, scheme, null);
    ok(T("welcome_points_to_continue"), /Continue/.test(await p.textContent("#welcome")));
    await p.click("#startBtn"); await p.waitForTimeout(200);
    ok(T("train_lands_on_path_card"), await vis(p, "#pathCard") && await vis(p, "#pathGo") && !(await vis(p, "#drillList")));
    ok(T("card_says_stage_1_lesson_first"), /Stage 1 of \d/.test(await p.textContent("#pathCard")) && /Start the lesson/.test(await p.textContent("#pathGo")));
    ok(T("welcome_names_the_first_button"), /Start the lesson/.test(await p.textContent("#welcome")));
    ok(T("no_horizontal_scroll"), await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    ok(T("no_stars_before_a_stage_is_passed"), await p.evaluate(() => { renderPathCard(); return !/[★☆]/.test(document.querySelector("#pathCard").innerHTML); }));
    await p.click("#pathGo"); await p.waitForTimeout(300);
    ok(T("continue_opens_the_words_lesson_first"), (await p.evaluate(() => location.hash)) === "#learn/basics");
    ok(T("lesson_opens_in_steps"), await p.locator(".lsteps").count() === 1 && !(await vis(p, ".pathend")) && await vis(p, ".lnext"));
    await steps(p);
    ok(T("last_step_shows_check_and_way_on"), await vis(p, ".lcheck") && await vis(p, ".pathend"));
    await p.click(".lcheck [data-ci=\"0\"]");
    ok(T("wrong_check_answer_not_done"), !(await p.evaluate(() => !!S.path.done.basics)));
    await p.click(".lcheck [data-ci=\"1\"]");
    ok(T("right_check_answer_marks_done"), await p.evaluate(() => !!S.path.done.basics) && /Lesson done/.test(await p.textContent(".lcheck")));
    ok(T("words_lesson_leads_to_next_stage_lesson"), /Next: Raise first/.test(await p.textContent(".pathend .primary")));
    await steps(p); await p.click(".pathend a.primary"); await p.waitForTimeout(300);
    ok(T("second_lesson_then_practice"), (await p.evaluate(() => location.hash)) === "#learn/raise-first");
    ok(T("lesson_has_one_way_to_practise"), await p.locator("#learnBody .practice").count() === 0 && await p.locator(".pathend [data-pathstart]").count() === 1);
    await steps(p); await p.click(".pathend [data-pathstart]"); await p.waitForTimeout(400);
    const st = await p.evaluate(() => ({ hash: location.hash, mode: S.mode, pos: S.positions.length, label: document.querySelector("#drillName").textContent }));
    ok(T("practice_starts_stage_drill_with_all_options"), st.hash === "#train" && st.mode === "rfi" && st.pos === 5 && st.label === "Stage 1 · 0/30", JSON.stringify(st));
    // 30 correct answers pass stage 1 (and reach the daily goal)
    for (let i = 0; i < 30; i++) {
      await p.waitForFunction(() => spot && !answered && document.querySelectorAll("#actions .act").length, null, { timeout: 10000 });
      await p.evaluate(() => { const f = openFreq(spot.pos, spot.key); answer(["R", "L", "F"][f.indexOf(Math.max(...f))]); });
      if (i < 29) await p.click("#nextBtn");
    }
    const sg = await p.evaluate(() => ({ hidden: document.querySelector("#suggest").hidden, text: document.querySelector("#suggest").textContent }));
    ok(T("stage_1_passed_message"), !sg.hidden && /Stage 1 passed/.test(sg.text) && /Next: Stage 2/.test(sg.text), sg.text);
    ok(T("daily_goal_message"), /Done for today: 30 hands/.test(sg.text), sg.text);
    await p.click("#suggest [data-path]"); await p.waitForTimeout(300);
    ok(T("next_stage_starts_with_its_lesson"), (await p.evaluate(() => location.hash)) === "#learn/three-or-fold");
    await steps(p); await p.click(".pathend [data-pathstart]"); await p.waitForTimeout(400);
    ok(T("then_stage_2_drill"), (await p.evaluate(() => S.mode + "|" + document.querySelector("#drillName").textContent)) === "vs|Stage 2 · 0/30");
    await p.click("#drillBack"); await p.waitForTimeout(200);
    ok(T("back_shows_path_card_on_stage_2"), /Stage 2 of/.test(await p.textContent("#pathCard")) && /Today: 30\/30/.test(await p.textContent("#pathCard")));
    ok(T("map_on_card_stage_1_done_stage_2_here"), (await p.locator("#pathCard .amap > li").count()) === 8 && await p.evaluate(() =>
      document.querySelector("#pathCard .amap > li:nth-child(1)").classList.contains("done") && document.querySelector("#pathCard .amap > li:nth-child(2)").classList.contains("current")
      && document.querySelector("#pathCard .amap > li:nth-child(3)").classList.contains("locked") && document.querySelector("#pathCard .amap > li:nth-child(2) details").open));
    ok(T("map_lessons_done_are_checked"), await p.evaluate(() => S.path.done.basics && document.querySelector("#pathCard .amap > li:nth-child(1) .nd").classList.contains("done")));
    await p.click("#pathAllDrills");
    ok(T("all_drills_shows_picker"), await vis(p, "#drillList"));
    ok(T("no_page_errors_new_player"), !p.errs.length, p.errs.join(" | "));
    await p.close();
    // 2. an existing strong player starts past stage 1
    p = await fresh(b, scheme, { welcomed: true, stats: { pos: { UTG: { n: 20, c: 19 }, HJ: { n: 20, c: 18 } } } });
    await p.evaluate(() => showPicker()); await p.waitForTimeout(100);
    ok(T("existing_player_migrated"), /Stage 2 of/.test(await p.textContent("#pathCard")) && await p.evaluate(() => S.path.passed.open === "migrated"));
    await p.close();
    // 2b. a returning player whose saved drill isn't the current stage lands on the card; one mid-stage resumes
    p = await fresh(b, scheme, { welcomed: true, drill: "rfi", mode: "rfi", path: { recent: {}, passed: { open: "x" }, read: { open: true }, day: "", today: 0, warm: { day: "", left: 0, stage: "" } } });
    ok(T("returning_player_off_stage_sees_card"), await vis(p, "#pathCard") && /Stage 2 of/.test(await p.textContent("#pathCard")));
    await p.close();
    p = await fresh(b, scheme, { welcomed: true, drill: "vs", mode: "vs", path: { recent: {}, passed: { open: "x" }, read: { open: true, "vs-raise": true }, day: "2099-01-01", today: 0, warm: { day: new Date().toISOString().slice(0, 10), left: 0, stage: "" } } });
    await p.evaluate(() => { if (S.path.warm.day !== dayStr()) { S.path.warm.day = dayStr(); save(); } }); await p.reload(); await p.waitForTimeout(600);
    ok(T("returning_player_mid_stage_resumes"), !(await vis(p, "#pathCard")) && (await p.evaluate(() => S.mode)) === "vs");
    await p.close();
    // 2c. the Learn tab is the map; a skip test opens a locked stage
    p = await fresh(b, scheme, { welcomed: true });
    await p.goto(base + "#learn"); await p.waitForTimeout(300);
    ok(T("learn_list_is_the_map"), (await p.locator("#learnBody .amap > li").count()) === 8 && (await p.locator("#learnBody ol.lessons").count()) === 0
      && /▶/.test(await p.textContent("#learnBody .amap > li:first-child .nd.current")));
    ok(T("every_lesson_has_a_check"), await p.evaluate(() => LESSONS.every(l => { const c = LESSON_CHECKS[l.id]; return c && c[1][c[2]] && c[3]; })));
    ok(T("new_value_sizing_lesson_in_stage_5"), await p.evaluate(() => PATH[4].lessons.includes("value-sizing") && LESSONS.some(l => l.id === "value-sizing")));
    ok(T("locked_stage_lessons_not_links"), (await p.locator("#learnBody .amap > li:nth-child(3) .nd a").count()) === 0);
    await p.evaluate(() => document.querySelector("#learnBody .amap > li:nth-child(2) details").open = true);
    await p.click("#learnBody .amap > li:nth-child(2) [data-skiptest]"); await p.waitForTimeout(400);
    ok(T("skip_test_runs_stage_before"), (await p.evaluate(() => S.mode + "|" + document.querySelector("#drillName").textContent)) === "rfi|Skip test · 0/10 · need 8");
    for (let i = 0; i < 10; i++) {
      await p.waitForFunction(() => spot && !answered && document.querySelectorAll("#actions .act").length, null, { timeout: 10000 });
      await p.evaluate(() => { const f = openFreq(spot.pos, spot.key); answer(["R", "L", "F"][f.indexOf(Math.max(...f))]); });
      if (i < 9) await p.click("#nextBtn");
    }
    const sk = await p.evaluate(() => ({ text: document.querySelector("#suggest").textContent, passed: S.path.passed.open, test: S.path.test }));
    ok(T("skip_test_passed_opens_stage_2"), /Skip test passed: 10 of 10/.test(sk.text) && /^skipped:/.test(sk.passed) && sk.test === null, JSON.stringify(sk));
    await p.goto(base + "#learn/three-or-fold"); await p.waitForTimeout(300);
    await steps(p); await p.click(`.lcheck [data-ci="${await p.evaluate(() => LESSON_CHECKS["three-or-fold"][2])}"]`);
    await p.click(".pathend a.primary"); await p.waitForTimeout(300);
    ok(T("finishing_lesson_marks_it_done"), await p.evaluate(() => !!S.path.done["three-or-fold"]) && (await p.evaluate(() => location.hash)) === "#learn/mixing");
    ok(T("no_page_errors_map"), !p.errs.length, p.errs.join(" | "));
    await p.close();
    // 3. warm-up on a new day, and skipping it
    p = await fresh(b, scheme, { welcomed: true, path: { recent: {}, passed: { open: "2026-01-01" }, read: { open: true, "vs-raise": true }, day: "2026-01-01", today: 4, warm: { day: "2026-01-01", left: 0, stage: "" } } });
    await p.evaluate(() => showPicker()); await p.waitForTimeout(100);
    ok(T("warmup_offered"), /Warm-up/.test(await p.textContent("#pathGo")) && await vis(p, "#pathSkipWarm") && /Today: 0\/30/.test(await p.textContent("#pathCard")));
    await p.click("#pathGo"); await p.waitForTimeout(300);
    ok(T("warmup_runs_a_passed_stage"), (await p.evaluate(() => S.mode + "|" + S.path.warm.left)) === "rfi|5");
    await p.click("#drillBack"); await p.waitForTimeout(100);
    ok(T("warmup_only_once_a_day"), !/Warm-up/.test(await p.textContent("#pathGo")));
    await p.close();
    p = await fresh(b, scheme, { welcomed: true, path: { recent: {}, passed: { open: "2026-01-01" }, read: {}, day: "", today: 0, warm: { day: "", left: 0, stage: "" } } });
    await p.evaluate(() => showPicker()); await p.waitForTimeout(100);
    await p.click("#pathSkipWarm"); await p.waitForTimeout(100);
    ok(T("skip_warmup"), !/Warm-up/.test(await p.textContent("#pathGo")) && !(await vis(p, "#pathSkipWarm")));
    await p.close();
    // 4. the Math stage
    p = await fresh(b, scheme, { welcomed: true, path: { recent: {}, passed: { open: "x", "vs-raise": "x" }, read: { odds: true }, day: "", today: 0, warm: { day: new Date().toISOString().slice(0, 10), left: 0, stage: "" } } });
    await p.evaluate(() => { S.path.warm.day = dayStr(); showPicker(); }); await p.waitForTimeout(100);
    await p.click("#pathGo"); await p.waitForTimeout(300);
    ok(T("math_stage_opens_math_tab"), (await p.evaluate(() => location.hash + "|" + S.mathMode)) === "#math|dec" && await vis(p, "#pathMath") && /Stage 3/.test(await p.textContent("#pathMath")));
    await p.click("#dOpts [data-v]"); await p.waitForTimeout(100);
    ok(T("math_answer_counts"), /1\/20/.test(await p.textContent("#pathMath")));
    await p.goto(base + "#train"); await p.waitForTimeout(200);
    ok(T("card_refreshes_after_math_progress"), /1 of 20 hands played/.test(await p.textContent("#pathCard")), await p.textContent("#pathCard"));
    await p.reload(); await p.evaluate(() => { location.hash = "#math"; }); await p.goto(base + "#math"); await p.reload(); await p.waitForTimeout(500);
    ok(T("math_stage_line_on_direct_load"), await vis(p, "#pathMath"));
    // only call-or-fold answers count for the math stage; Quick math is free practice
    await p.evaluate(() => { S.path.recent.odds = [1]; newDecision(); }); await p.click('#dOpts [data-v="call"]'); await p.waitForTimeout(100);
    const afterDec = await p.evaluate(() => (S.path.recent.odds || []).length - 1);
    await p.evaluate(() => { S.mathMode = "odds"; save(); renderMath(); newOdds(); }); await p.click("#oOpts [data-v]"); await p.waitForTimeout(100);
    ok(T("math_stage_counts_call_or_fold_only"), afterDec === 1 && (await p.evaluate(() => (S.path.recent.odds || []).length)) === 2 && !(await vis(p, "#pathMath")));
    // stars: a full window at 70% gives one star and passes the stage
    await p.evaluate(() => { S.mathMode = "dec"; save(); renderMath(); S.path.recent.odds = Array.from({ length: 19 }, (_, i) => (i < 13 ? 1 : 0)); });
    await p.evaluate(() => { newDecision(); dq.answer = "call"; }); await p.click('#dOpts [data-v="call"]'); await p.waitForTimeout(150);
    const ms = await p.evaluate(() => ({ stars: S.path.stars.odds, passed: !!S.path.passed.odds, line: document.querySelector("#pathMath").textContent }));
    ok(T("one_star_passes_math_stage"), ms.stars === 1 && ms.passed && ms.line.includes("★☆☆ · 70% · 5% more for ★★☆"), JSON.stringify(ms));
    ok(T("no_page_errors"), !p.errs.length, p.errs.join(" | "));
    await p.close();
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
