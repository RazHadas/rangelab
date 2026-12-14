// A save that carries markup (from a #move= link, an old version or the cloud) must never run as HTML.
const { chromium } = require("./pw");
const base = process.argv[2];
(async () => {
  const b = await chromium.launch(); const out = [];
  const ok = (name, cond, detail = "") => out.push(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage(); const errors = []; page.on("pageerror", e => errors.push(e.message));
  const evil = { welcomed: true, daily: { last: "x", streak: "<img src=x onerror=window.__pwned=1>", best: "<b id=pw>" },
    buildBest: { "<i id=pw2>": "<i id=pw3>" }, path: { test: { n: "<u id=pw4>" } }, pad: "x".repeat(5000) };
  const link = base + "#move=" + encodeURIComponent(Buffer.from(JSON.stringify(evil)).toString("base64")) + "&to=" + encodeURIComponent("#train");
  // 1) an empty browser opening the link: the save is taken, but nothing in it runs
  await page.goto(link); await page.waitForTimeout(800);
  const r1 = await page.evaluate(() => ({ pwned: !!window.__pwned, nodes: document.querySelectorAll("#pw,#pw2,#pw3,#pw4").length, streak: S.daily.streak, best: S.daily.best }));
  ok("link into empty browser: no script", !r1.pwned && r1.nodes === 0, JSON.stringify(r1));
  ok("streak and best are numbers", r1.streak === 0 && r1.best === 0);
  // 2) a browser that already has a save: the link must not replace it
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, daily: { last: "", streak: 3, best: 5 } })));
  await page.goto(base + "#stats"); await page.goto(link); await page.waitForTimeout(800);
  const r2 = await page.evaluate(() => JSON.parse(localStorage.getItem("rangelab.v1")).daily.streak);
  ok("link does not replace an existing save", r2 === 3, String(r2));
  // 3) a poisoned save already in storage (e.g. from the cloud) is cleaned on load, every tab renders safely
  await page.evaluate(e => localStorage.setItem("rangelab.v1", JSON.stringify(e)), evil);
  for (const tab of ["train", "build", "math", "learn", "stats"]) { await page.goto(base + "#" + tab); await page.reload(); await page.waitForTimeout(400); }
  const r3 = await page.evaluate(() => ({ pwned: !!window.__pwned, nodes: document.querySelectorAll("#pw,#pw2,#pw3,#pw4").length }));
  ok("poisoned save in storage: no script on any tab", !r3.pwned && r3.nodes === 0, JSON.stringify(r3));
  console.log(out.join("\n")); console.log("errors:", errors.length ? errors.join(" | ") : "none");
  await b.close(); process.exit(out.some(l => l.startsWith("FAIL")) ? 1 : 0);
})();
