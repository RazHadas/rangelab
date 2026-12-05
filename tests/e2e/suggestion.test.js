// After 20 hands in a drill, under 60% suggests the lesson. In a learning-path stage the 80%+ "next drill" suggestion
// gives way to the path, which moves on when the stage's own bar is met (tests/e2e/learning-path.test.js).
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
async function play(p, n, best) {
  for (let i = 0; i < n; i++) {
    await p.waitForFunction(() => spot && !answered && document.querySelectorAll("#actions .act").length, null, { timeout: 10000 });
    const a = await p.evaluate(best => { const f = RFI_FREQ[spot.pos][spot.key], L = ["R", "L", "F"]; const allowed = [0, 1, 2].filter(j => j !== 1 || limpsFrom(spot.pos)); const pick = allowed.reduce((a, j) => (best ? f[j] > f[a] : f[j] < f[a]) ? j : a, allowed[0]); return L[pick]; }, best);
    await p.click(`#actions [data-a="${a}"]`);
    if (i < n - 1) { ok.quiet = await p.evaluate(() => document.querySelector("#suggest").hidden); if (!ok.quiet) return i + 1; await p.click("#nextBtn"); }
  }
  return n;
}
(async () => {
  const b = await chromium.launch();
  for (const best of [true, false]) {
    const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
    const errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, tips: false }))); await p.reload();
    await p.click("#pathAllDrills"); await p.click('#picker .drill[data-d="rfi"]');
    const at = await play(p, 20, best);
    ok(`${best ? "good" : "poor"} run: nothing suggested before hand 20`, at === 20, `first shown after ${at}`);
    const sug = await p.evaluate(() => ({ hidden: document.querySelector("#suggest").hidden, text: document.querySelector("#suggest").textContent, href: (document.querySelector("#suggest a") || {}).getAttribute ? document.querySelector("#suggest a").getAttribute("href") : null }));
    if (best) {
      ok("80%+ in a path stage: no next-drill suggestion (the path decides)", sug.hidden, sug.text);
      ok("drill bar shows stage progress", /^Stage 1 · 20\/30$/.test(await p.evaluate(() => document.querySelector("#drillName").textContent)));
    } else {
      ok("under 60% suggests the lesson", !sug.hidden && sug.href === "#learn/raise-first", JSON.stringify(sug));
      await p.click("#nextBtn"); await p.waitForFunction(() => !answered, null, { timeout: 5000 }); await play(p, 1, true);
      ok("hand 21 shows no suggestion", await p.evaluate(() => document.querySelector("#suggest").hidden));
    }
    ok("no page errors", !errs.length, errs.join(" | "));
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
