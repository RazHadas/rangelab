// Getting around: a lesson left half way reopens where you stopped (from Charts' Lessons button or the Learn tab),
// "‹ The map" goes to the map, star messages lead back to the path card, the map lists the extra drills, and the
// After the flop answer says why, with what a play lost shown as a cost (0 is perfect) and no "More details".
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await p.reload();
  await p.goto(base + "#learn/basics"); await p.waitForTimeout(800);
  const steps = await p.locator("#learnBody .lnext").count();
  if (steps) { await p.click("#learnBody .lnext"); await p.waitForTimeout(300); }
  const shown = await p.evaluate(() => document.querySelectorAll("#learnBody .lstep:not([hidden])").length);
  await p.goto(base + "#charts"); await p.waitForTimeout(300);
  await p.click('#chartsSeg [data-m="lessons"]'); await p.waitForTimeout(600);
  ok("lessons_button_returns_to_the_lesson", await p.evaluate(() => location.hash) === "#learn/basics", await p.evaluate(() => location.hash));
  ok("same_step_open", await p.evaluate(() => document.querySelectorAll("#learnBody .lstep:not([hidden])").length) === shown, String(shown));
  await p.goto(base + "#stats"); await p.waitForTimeout(300);
  await p.click('.tabs a[href="#learn"]'); await p.waitForTimeout(600);
  ok("learn_tab_returns_to_the_lesson", await p.evaluate(() => location.hash) === "#learn/basics");
  await p.click("#learnBody .back"); await p.waitForTimeout(500);
  await p.goto(base + "#charts"); await p.waitForTimeout(300);
  await p.click('#chartsSeg [data-m="lessons"]'); await p.waitForTimeout(500);
  ok("after_the_map_link_lessons_opens_the_map", await p.evaluate(() => location.hash) === "#learn" && await p.locator("#learnBody .amap").count() > 0);
  ok("map_lists_extra_drills", await p.locator("#learnBody [data-extra]").count() >= 3, String(await p.locator("#learnBody [data-extra]").count()));

  // a star message has a way back to the path card
  await p.goto(base + "#train"); await p.waitForTimeout(400);
  const msg = await p.evaluate(() => { const st = PATH[0]; return starsAllHTML(st, false); });
  ok("three_stars_message", /★★★/.test(msg) && /mastered/.test(msg) && /data-home/.test(msg));
  await p.evaluate(() => { startDrill("rfi"); const s = document.querySelector("#suggest"); s.innerHTML = HOME_BTNS; s.hidden = false; });
  await p.evaluate(() => document.querySelector("#suggest [data-home]").click()); await p.waitForTimeout(400);   // #suggest sits in the answer panel
  ok("back_to_the_path_button", await p.evaluate(() => document.querySelector('.view[data-view="train"]').classList.contains("picking") && !!document.querySelector("#pathGo") && document.querySelector("#suggest").hidden));

  // After the flop: a reason, a cost, no More details
  if (await p.evaluate(() => drillAvailable("post"))) {
    await p.evaluate(() => startDrill("post")); await p.waitForTimeout(1500);
    await p.locator("#actions button").first().click(); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ reason: document.querySelector("#reason").textContent, ev: document.querySelector("#evline").textContent, k: document.querySelector("#result").textContent }));
    ok("post_answer_says_why", /You have .+\. .{20,}/.test(r.reason), r.reason);
    ok("no_more_details", !/More details/.test(r.ev + r.k));
    ok("cost_label", !/what your play cost/.test(r.k), r.k.slice(0, 200));
  } else console.log("SKIP post: no flop data");
  ok("no_page_errors", !errors.length, errors.join(" | "));
  await b.close(); process.exit(fail ? 1 : 0);
})();
