const { chromium } = require("./pw");
(async () => {
  const b = await chromium.launch();
  for (const [w, h, sc] of [[390, 844, "light"], [1280, 800, "dark"]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: sc })).newPage();
    const errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(process.argv[2]); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await p.reload(); 
    await p.goto(process.argv[2] + "#learn"); await p.waitForTimeout(500);
    if (w === 390) await p.screenshot({ path: `${(process.argv[3] || require('os').tmpdir())}/learn_list_${w}.png` });
    const ids = await p.evaluate(() => LESSONS.map(l => l.id));
    for (const id of ids) {
      await p.goto(process.argv[2] + "#learn/" + id); await p.waitForTimeout(1500);
      const t = await p.evaluate(() => ({ title: document.querySelector("#learnTitle").textContent, ex: document.querySelectorAll(".ex").length, loading: document.querySelectorAll(".ex .note").length, len: document.querySelector(".lesson").textContent.length, und: /undefined|NaN/.test(document.querySelector(".lesson").textContent) }));
      console.log(w, id, JSON.stringify(t));
      if (["raise-first", "cbet", "defend"].includes(id)) await p.screenshot({ path: `${(process.argv[3] || require('os').tmpdir())}/learn_${id}_${w}.png`, fullPage: true });
    }
    await p.goto(process.argv[2] + "#learn/facing-3bet"); await p.waitForTimeout(500);
    for (let i = 0; i < 12 && await p.locator(".lnext").count(); i++) { await p.click(".lnext"); await p.waitForTimeout(60); }
    await p.click(".practice, .pathend [data-pathstart]");
    await p.waitForTimeout(500); console.log("practice ->", await p.evaluate(() => location.hash + " " + S.mode + " " + spot.vs));
    await p.goto(process.argv[2] + "#charts"); await p.waitForTimeout(300); console.log("charts tab current:", await p.evaluate(() => document.querySelector('.tabs a[aria-current="page"]').textContent));
    console.log("errors", JSON.stringify(errs));
  }
  await b.close();
})();
