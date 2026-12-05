// Learning path: a new player is led from the welcome to a passed stage without choosing anything; existing players
// start at the right stage; warm-up, daily goal, Math stage and the "All" escapes work. Phone size, light and dark.
const { chromium } = require("./pw");
const base = process.argv[2].replace(/#.*$/, ""); let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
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
    await p.click("#pathGo"); await p.waitForTimeout(300);
    ok(T("continue_opens_the_words_lesson_first"), (await p.evaluate(() => location.hash)) === "#learn/basics");
    ok(T("words_lesson_leads_to_next_stage_lesson"), /Next: Raise first/.test(await p.textContent(".pathend .primary")));
    await p.click(".pathend a.primary"); await p.waitForTimeout(300);
    ok(T("second_lesson_then_practice"), (await p.evaluate(() => location.hash)) === "#learn/raise-first");
    ok(T("lesson_has_one_way_to_practise"), await p.locator("#learnBody .practice").count() === 0 && await p.locator(".pathend [data-pathstart]").count() === 1);
    await p.click(".pathend [data-pathstart]"); await p.waitForTimeout(400);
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
    await p.click(".pathend [data-pathstart]"); await p.waitForTimeout(400);
    ok(T("then_stage_2_drill"), (await p.evaluate(() => S.mode + "|" + document.querySelector("#drillName").textContent)) === "vs|Stage 2 · 0/30");
    await p.click("#drillBack"); await p.waitForTimeout(200);
    ok(T("back_shows_path_card_on_stage_2"), /Stage 2 of/.test(await p.textContent("#pathCard")) && /Today: 30\/30/.test(await p.textContent("#pathCard")));
    await p.click("#pathCard .pstages summary");
    ok(T("all_stages_lists_stages_with_check"), (await p.locator("#pathCard .pstages li").count()) >= 7 && /✓/.test(await p.textContent("#pathCard .pstages li:first-child")));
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
    ok(T("math_stage_opens_math_tab"), (await p.evaluate(() => location.hash + "|" + S.mathMode)) === "#math|odds" && await vis(p, "#pathMath") && /Stage 3/.test(await p.textContent("#pathMath")));
    await p.click("#oOpts .opt"); await p.waitForTimeout(100);
    ok(T("math_answer_counts"), /1\/20/.test(await p.textContent("#pathMath")));
    await p.goto(base + "#train"); await p.waitForTimeout(200);
    ok(T("card_refreshes_after_math_progress"), /1 of 20 hands played/.test(await p.textContent("#pathCard")), await p.textContent("#pathCard"));
    await p.reload(); await p.evaluate(() => { location.hash = "#math"; }); await p.goto(base + "#math"); await p.reload(); await p.waitForTimeout(500);
    ok(T("math_stage_line_on_direct_load"), await vis(p, "#pathMath"));
    ok(T("no_page_errors"), !p.errs.length, p.errs.join(" | "));
    await p.close();
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
