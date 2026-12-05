const { chromium } = require("./pw");
(async () => { const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 320, height: 800 } })).newPage();
  let crashed = false; page.on("crash", () => { crashed = true; console.log("CRASH"); });
  await page.goto(process.argv[2] + "#train"); await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
  for (const mode of ["rfi", "vs", "pf", "post"]) {
    await page.goto(process.argv[2] + "#train");
    await page.evaluate(m => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: m })), mode);
    await page.reload();
    const ev = page.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); });
    await Promise.race([ev, new Promise(r => setTimeout(r, 4000))]); if (crashed) break;
    await page.waitForTimeout(300);
    if (mode === "post") { console.log("post ok"); break; }
    for (let i = 0; i < 6; i++) { const n = await page.evaluate(() => document.querySelectorAll("#actions .act").length); await page.click(`#actions .act >> nth=${i % n}`); await page.click("#nextBtn"); }
  }
  await b.close(); process.exit(crashed ? 1 : 0); })();
