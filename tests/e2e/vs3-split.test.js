// Task 1: Facing a 3-bet is its own mode; Facing a raise deals only open spots.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
async function deal(p, n) {
  const ids = [];
  for (let i = 0; i < n; i++) {
    await p.waitForFunction(() => spot && !answered && document.querySelectorAll("#actions .act").length, null, { timeout: 10000 });
    ids.push(await p.evaluate(() => spot.vs || "(none)"));
    await p.click("#actions .act >> nth=0"); await p.click("#nextBtn");
  }
  return ids;
}
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext()).newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(base);
  await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: "vs3", drill: "vs3" }))); await p.reload(); await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  let ids = await deal(p, 8);
  ok("vs3 mode deals only 3-bet spots", ids.every(x => x.endsWith("_3B")), ids.join(" "));
  const open = await p.evaluate(() => VS_SPOTS.filter(x => !x.re).map(x => x.id));
  await p.evaluate(o => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: "vs", drill: "vs", seen3B: true, vsSpots: ["BTN_vs_CO", "BTN_vs_BB_3B"] })), open); await p.reload(); await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  ids = await deal(p, 10);
  ok("vs mode deals no 3-bet spots", ids.every(x => x !== "(none)" && !x.endsWith("_3B")), ids.join(" "));
  ok("no page errors", !errs.length, errs.join(" | "));
  await b.close(); process.exit(fail ? 1 : 0);
})();
