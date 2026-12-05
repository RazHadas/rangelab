// Task 2: drill picker, compact header, options, resume, keyboard, daily, missing full-hand data.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return !!(r.width && r.height) && getComputedStyle(e).visibility !== "hidden"; }, sel);
async function fresh(b, state, block) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }); const p = await ctx.newPage();
  p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  if (block) await p.route("**/fh/index.json", r => r.fulfill({ status: 404, body: "" }));
  await p.goto(base); await p.evaluate(s => localStorage.setItem("rangelab.v1", JSON.stringify(s)), state); await p.reload(); await p.waitForTimeout(600);
  return p;
}
(async () => {
  const b = await chromium.launch();
  let p = await fresh(b, { welcomed: true });
  ok("new user sees the picker", await vis(p, "#picker"));
  ok("no table on the picker", !(await vis(p, "#table")));
  const names = await p.evaluate(() => [...document.querySelectorAll("#picker .drill b")].map(x => x.textContent));
  ok("drill cards in order", names.slice(0, 6).join("|") === "No raise yet|Facing a raise|Facing a 3-bet|Facing a 4-bet|Short stack|After the flop", names.join("|"));
  await p.keyboard.press("r"); await p.waitForTimeout(200);
  ok("keys do nothing on the picker", !(await vis(p, "#result")) && await vis(p, "#picker"));
  await p.evaluate(() => document.querySelector('.view[data-view=\"train\"]').classList.add('alldrills')); await p.click('#picker .drill[data-d="vs"]'); await p.waitForTimeout(300);
  ok("drill header shows the drill's path stage", /^Stage 2 · \d+\/30$/.test(await p.evaluate(() => document.querySelector("#drillName").textContent)));
  ok("a hand is dealt", await p.evaluate(() => !!(spot && spot.vs && !document.querySelector("#actionsWrap").hidden)));
  ok("filters folded away", !(await vis(p, "#filter")));
  await p.click("#optsBtn"); ok("Options shows the filters", await vis(p, "#filter"));
  await p.click("#optsBtn"); ok("Options hides them again", !(await vis(p, "#filter")));
  await p.reload(); await p.waitForTimeout(600);
  ok("reload resumes the drill", !(await vis(p, "#picker")) && /^Stage 2 · /.test(await p.evaluate(() => document.querySelector("#drillName").textContent)));
  await p.click("#drillBack"); await p.waitForTimeout(200);
  ok("‹ Drills opens the picker", await vis(p, "#picker"));
  await p.click("#dailyCard"); await p.waitForTimeout(300);
  ok("daily hand opens in the drill view", !(await vis(p, "#picker")) && await p.evaluate(() => !!(spot && spot.daily)) && (await p.evaluate(() => document.querySelector("#drillName").textContent)) === "Today’s hand");
  ok("no errors (new user)", !p.errs.length, p.errs.join(" | "));
  p = await fresh(b, { welcomed: true, mode: "pf" });
  ok("existing user resumes their drill", !(await vis(p, "#picker")) && /^Stage \d+ · /.test(await p.evaluate(() => document.querySelector("#drillName").textContent)) && (await p.evaluate(() => S.mode)) === "pf");
  p = await fresh(b, { welcomed: true, mode: "hand", drill: "hand" }, true);
  await p.waitForTimeout(800);
  ok("full hand without data falls back to the picker", await vis(p, "#picker"), await p.evaluate(() => S.mode));
  ok("no errors (fallback)", !p.errs.length, p.errs.join(" | "));
  await b.close(); process.exit(fail ? 1 : 0);
})();
