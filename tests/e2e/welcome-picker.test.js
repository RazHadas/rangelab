// Final-review fixes: welcome text matches the picker; a new player who leaves without picking sees the picker again.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  await p.goto(base); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
  const wel = await p.evaluate(() => document.querySelector("#welcome").textContent);
  ok("welcome_mentions_drill_picker", /Pick a drill/.test(wel) && /Facing a 3-bet/.test(wel) && !/at the top of the Train tab/.test(wel), wel.slice(0, 160));
  await p.click("#startBtn"); await p.reload(); await p.waitForTimeout(600);
  ok("picker_shown_again_until_a_drill_is_picked", await p.evaluate(() => document.querySelector('.view[data-view="train"]').classList.contains("picking")), await p.evaluate(() => String(localStorage.getItem("rangelab.v1")).slice(0, 80)));
  await b.close(); process.exit(fail ? 1 : 0);
})();
