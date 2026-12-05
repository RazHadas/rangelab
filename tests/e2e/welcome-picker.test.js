// The welcome text points to the learning path; a new player who leaves without starting sees the path card again.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  await p.goto(base); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const wel = await p.evaluate(() => document.querySelector("#welcome").textContent);
  ok("welcome_points_to_the_path", /press Continue/.test(wel) && /8 stages/.test(wel) && !/Pick a drill/.test(wel), wel.slice(0, 200));
  await p.click("#startBtn"); await p.reload(); await p.waitForTimeout(600);
  ok("path_card_shown_again_until_a_drill_is_started", await p.evaluate(() => document.querySelector('.view[data-view="train"]').classList.contains("picking") && !!document.querySelector("#pathGo")), await p.evaluate(() => String(localStorage.getItem("rangelab.v1")).slice(0, 80)));
  await b.close(); process.exit(fail ? 1 : 0);
})();
