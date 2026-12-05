// Full smoke test of the PR #27 build: every tab and train mode, phone widths, dark mode, overlaps, errors.
const { chromium } = require("./pw");
const base = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const out = [];
  const ok = (name, cond, detail = "") => out.push(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  for (const [w, scheme] of [[320, "light"], [390, "dark"], [430, "light"]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, colorScheme: scheme });
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "#train");
    await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
    for (const mode of ["rfi", "vs", "pf", "post"]) {
      await page.goto(base + "#train");
      await page.evaluate(m => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: m })), mode);
      await page.reload();
      await page.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await page.waitForTimeout(300);
      if (mode === "post") await page.waitForFunction(() => spot && spot.post, null, { timeout: 20000 });
      let played = 0;
      for (let i = 0; i < 6; i++) {
        const n = await page.evaluate(() => document.querySelectorAll("#actions .act").length);
        if (!n) break;
        await page.click(`#actions .act >> nth=${i % n}`);
        const shown = await page.evaluate(() => !document.querySelector("#result").hidden && document.querySelector("#vTitle").textContent.length > 0);
        if (shown) played++;
        await page.click("#nextBtn");
        if (mode === "post") await page.waitForFunction(() => spot && spot.post && !answered, null, { timeout: 15000 });
      }
      const overlap = await page.evaluate(() => {
        const els = [...document.querySelectorAll("#table > .herocards, #table > .board, #table > .seat.hero")].map(e => e.getBoundingClientRect());
        let worst = 0;
        for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
          const a = els[i], b = els[j];
          const ov = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          worst = Math.max(worst, ov);
        }
        return Math.round(worst);
      });
      const hscroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      ok(`${w}px ${scheme} Train/${mode}: 6 hands answered`, played === 6, `answered ${played}, card/seat overlap ${overlap}px², sideways scroll: ${hscroll}`);
    }
    for (const v of ["build", "math", "charts", "stats"]) {
      await page.goto(base + "#" + v); await page.waitForTimeout(150);
      const visible = await page.evaluate(v => !document.querySelector(`[data-view="${v}"]`).hidden, v);
      ok(`${w}px ${scheme} tab ${v} renders`, visible);
    }
    // build mode keyboard + check
    await page.goto(base + "#build");
    await page.focus('#paintGrid [data-k="AA"]'); await page.keyboard.press("Space"); await page.click("#bCheck");
    ok(`${w}px build check gives a score`, await page.evaluate(() => /% right/.test(document.querySelector("#bTitle").textContent)));
    // math
    await page.goto(base + "#math"); await page.click("#eqCheck");
    ok(`${w}px equity drill`, await page.evaluate(() => /You win \d+%/.test(document.querySelector("#eqTitle").textContent)));
    ok(`${w}px ${scheme} no page errors`, errors.length === 0, errors.slice(0, 2).join(" | "));
    await ctx.close();
  }
  console.log(out.join("\n"));
  await browser.close();
})();
