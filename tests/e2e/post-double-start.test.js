// Starting the postflop drill twice while its flops are still loading must not freeze the page
// (topUpPool used to resolve at once with loads in flight, so showPostLoading -> nextSpot looped forever).
const { chromium } = require("./pw");
const base = process.argv[2].replace(/#.*$/, ""); let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  let crashed = false; p.on("crash", () => { crashed = true; });
  await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => { startDrill("post"); startDrill("post"); startDrill("post"); });
  const alive = await Promise.race([p.evaluate(() => 1).then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]);
  ok("page_responsive_after_double_start", alive && !crashed);
  if (alive) ok("a_postflop_spot_is_dealt", await p.waitForFunction(() => spot && spot.post, null, { timeout: 15000 }).then(() => true, () => false));
  await b.close(); process.exit(fail ? 1 : 0);
})();
