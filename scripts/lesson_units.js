// Prints every lesson's reading units as JSON: {lessonId: [{hash, spoken}]}, read from the rendered page with the
// app's own functions (sayUnits / speakable / hashText in app/src/listen.js), so the recording matches the app.
// Usage: node scripts/lesson_units.js http://127.0.0.1:PORT/index.html [--rake=0] [lessonId ...]
// --rake=0 reads the lessons as a player who turned rake off sees them (some lessons quote the solve's numbers).
// A local build has no full-hand data (fh/); those requests are answered from the live site, so lessons with
// turn examples read the same as on the site.
const { chromium } = require("../tests/e2e/pw");
const LIVE = "https://razhadas.github.io/rangelab/";
(async () => {
  const [base, ...rest] = process.argv.slice(2);
  const rake = (rest.find(x => x.startsWith("--rake=")) || "").slice(7), only = rest.filter(x => !x.startsWith("--"));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(/\/fh\//, async route => { try {
    const path = new URL(route.request().url()).pathname.split("/fh/")[1];
    const local = await ctx.request.get(route.request().url()).catch(() => null);
    if (local && local.ok()) return route.fulfill({ response: local });
    const live = await ctx.request.get(LIVE + "fh/" + path);
    return route.fulfill({ response: live });
  } catch (e) { route.abort().catch(() => {}); } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(r => localStorage.setItem("rangelab.v1", JSON.stringify(r ? { welcomed: true, rake: r } : { welcomed: true })), rake);
  const ids = await page.evaluate(() => LESSONS.filter(l => l.body).map(l => l.id));
  const out = {};
  for (const id of ids.filter(i => !only.length || only.includes(i))) {
    await page.goto(base + "#learn/" + id);
    await page.reload();
    out[id] = await page.evaluate(async () => {
      const root = document.querySelector('.view[data-view="learn"]');
      for (let i = 0; i < 150 && !lessonReady(root); i++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 300));
      if (!lessonReady(root)) throw new Error("examples did not load");
      return sayUnits(root).map(u => { const spoken = speakable(u.text); return { hash: hashText(spoken), spoken }; });
    });
  }
  await ctx.unrouteAll({ behavior: "ignoreErrors" });
  await browser.close();
  if (errors.length) { console.error("page errors: " + errors.join(" | ")); process.exit(1); }
  process.stdout.write(JSON.stringify(out));
})();
