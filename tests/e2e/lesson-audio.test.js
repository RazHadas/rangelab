// Lesson audio (app/src/listen.js): the Listen button, the player bar, highlighting and keeping audio in step with the text.
// Also lists lessons whose text changed since they were recorded ("stale"): they never fail this test, they are written to
// lesson-audio-stale.json and printed as a GitHub warning (the live-site run turns them into a priority-high issue).
const { chromium } = require("./pw");
const fs = require("fs");
const base = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  const ok = (name, cond, detail = "") => { if (!cond) fails++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });   // so blocked audio requests are really blocked
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
  const open = async id => {
    await page.goto(base + "#learn/" + id); await page.reload();
    await page.waitForFunction(() => typeof listenLoadManifest === "function" && lessonReady(document.querySelector('.view[data-view="learn"]')), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
  };

  // which lessons match their recording
  const manifest = await page.evaluate(() => fetch("audio/lessons/index.json").then(r => (r.ok ? r.json() : null)).catch(() => null));
  const fhOk = await page.evaluate(() => fetch("fh/index.json").then(r => r.ok).catch(() => false));
  const ids = await page.evaluate(() => LESSONS.filter(l => l.body).map(l => l.id));
  const stale = new Set(), matching = [];
  // read every lesson twice: with the default 5% rake and with rake off (lessons that quote the solve read differently)
  for (const rake of ["5", "0"]) {
    await page.evaluate(r => localStorage.setItem("rangelab.v1", JSON.stringify(r === "0" ? { welcomed: true, rake: r } : { welcomed: true })), rake);
    await page.reload();   // the app saves its state on the way (the lesson you were in), so it must start from this one
    for (const id of ids) {
      // without full-hand data (a local build) the turn examples are missing: those lessons can't match here, skip them
      const needsFh = await page.evaluate(i => /turnEx|Full hand/.test(String(LESSONS.find(l => l.id === i).body)), id);
      if (!fhOk && needsFh) continue;
      await open(id);
      // examples that didn't load (a slow CDN) would look like changed text: fail here instead of reporting it as stale
      if (!(await page.evaluate(() => lessonReady(document.querySelector('.view[data-view="learn"]'))))) { ok(`examples load on ${id} (rake ${rake})`, false); continue; }
      const hs = await page.evaluate(() => lessonHashes(document.querySelector('.view[data-view="learn"]')));
      const want = manifest && manifest.lessons && ((rake === "0" && manifest.rake0 && manifest.rake0[id]) || manifest.lessons[id]);
      const same = !!want && want.length === hs.length && want.every((h, i) => h === hs[i]);
      const shown = await page.locator("#listenBtn").count() > 0;
      if (same) { if (rake === "5") matching.push(id); } else stale.add(id);
      if (shown !== same) ok(`Listen ${same ? "shown" : "hidden"} on ${id} (rake ${rake})`, false, `matches recording: ${same}, button: ${shown}`);
    }
  }
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await page.reload();
  console.log(`recorded and matching: ${matching.length}/${ids.length}${stale.size ? "; out of date or not recorded: " + [...stale].join(", ") : ""}`);
  fs.writeFileSync("lesson-audio-stale.json", JSON.stringify([...stale]));
  if (stale.size) console.log(`::warning::Lesson audio out of date or missing: ${[...stale].join(", ")}. Run: py -3 scripts/lesson_audio.py --only ${[...stale].join(",")}`);

  // the player, on the first lesson that has audio
  const id = matching[0];
  if (!id) { console.log("SKIP player checks: no lesson has audio yet"); }
  else {
    await open(id);
    await page.click("#listenBtn");
    await page.waitForFunction(() => LA && !LA.a.paused && LA.a.currentTime > 0, null, { timeout: 8000 }).catch(() => {});
    ok("plays", await page.evaluate(() => LA && !LA.a.paused));
    ok("first paragraph highlighted", await page.evaluate(() => document.querySelector('[data-say="0"]').classList.contains("saying")));
    ok("bar shown", await page.isVisible("#listenBar"));
    await page.click("#lsNext");
    ok("next moves the highlight", await page.evaluate(() => document.querySelector('[data-say="1"]').classList.contains("saying") && document.querySelectorAll(".saying").length === 1));
    const rates = [];
    for (let k = 0; k < 3; k++) { await page.click("#lsRate"); rates.push(await page.evaluate(() => LA.a.playbackRate)); }
    ok("speed cycles", rates.join() === "1.25,1.5,1", rates.join());
    // a hidden step opens when the voice reaches it
    const hiddenUnit = await page.evaluate(() => { const u = [...document.querySelectorAll("[data-say]")].find(e => e.closest(".lstep[hidden]")); return u ? +u.dataset.say : -1; });
    if (hiddenUnit > 0) { await page.evaluate(n => listenGo(n), hiddenUnit); ok("a hidden step opens when the voice reaches it", await page.evaluate(n => !document.querySelector(`[data-say="${n}"]`).closest(".lstep[hidden]"), hiddenUnit)); }
    else console.log("SKIP hidden step: this lesson has no steps");
    for (let k = 0; k < 20 && await page.locator(".lesson .lnext").count(); k++) await page.click(".lesson .lnext");
    // tap a plain paragraph: jump there
    const target = await page.evaluate(() => { const u = [...document.querySelectorAll(".lesson p[data-say]")].find(e => !e.closest(".lstep[hidden]") && +e.dataset.say > 1); return u ? +u.dataset.say : -1; });
    if (target > 0) { await page.click(`.lesson [data-say="${target}"]`, { position: { x: 5, y: 5 } }); ok("tap a paragraph jumps there", await page.evaluate(t => LA.i === t, target)); }
    else ok("tap a paragraph jumps there", false, "no paragraph to tap");
    // a glossary word keeps its job: the word list opens, the voice stays where it was
    const term = await page.locator(".lesson button.term:visible").first();
    if (await term.count()) {
      const before = await page.evaluate(() => LA.i);
      await term.click(); await page.waitForTimeout(200);
      ok("glossary word opens the word list, voice stays", await page.evaluate(b => LA.i === b && document.querySelector("#gloss").open, before));
      await page.evaluate(() => document.querySelector("#gloss").close());
    } else ok("glossary word opens the word list, voice stays", false, "no glossary word in this lesson");
    // leaving the lesson stops the voice
    await page.evaluate(() => { location.hash = "#train"; }); await page.waitForTimeout(300);
    ok("leaving stops the voice", await page.evaluate(() => LA.a.paused && !LA.on && !document.querySelector(".saying") && document.querySelector("#listenBar").hidden));
    // offline, a paragraph that isn't saved is skipped with a note (a fresh context: nothing cached yet)
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
    const p2 = await ctx2.newPage();
    await p2.goto(base); await p2.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await p2.reload();
    await p2.goto(base + "#learn/" + id); await p2.reload();
    await p2.waitForSelector("#listenBtn", { timeout: 20000 });
    await p2.route(/audio\/lessons\/.*\.mp3/, r => r.abort());
    await p2.click("#listenBtn"); await p2.waitForTimeout(1500);
    ok("missing audio: skipped with a note", await p2.evaluate(() => LA.on && LA.a.paused && !document.querySelector("#listenBar").hidden) && /לא שמור לשימוש בלי חיבור/.test(await p2.textContent("#lsNote")),
      await p2.evaluate(() => `i=${LA.i} on=${LA.on} note=${document.querySelector("#lsNote").textContent}`));
    await ctx2.close();
    // a text change hides Listen for that lesson
    await open(id);
    await page.evaluate(() => { document.querySelector(".lesson p").textContent += " Changed."; listenLesson(); });
    await page.waitForTimeout(800);
    ok("changed text hides Listen", await page.locator("#listenBtn").count() === 0);
  }
  console.log(errors.length ? "errors: " + errors.join(" | ") : "errors: none");
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
