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
    const termsSeen = new Set(), termsMissing = new Set();
    for (const id of ids) {
      await p.goto(process.argv[2] + "#learn/" + id); await p.waitForTimeout(1500);
      const t = await p.evaluate(() => ({ title: document.querySelector("#learnTitle").textContent, ex: document.querySelectorAll(".ex").length, loading: document.querySelectorAll(".ex .note").length, len: document.querySelector(".lesson").textContent.length, und: /undefined|NaN/.test(document.querySelector(".lesson").textContent) }));
      console.log(w, id, JSON.stringify(t));
      // reading units for lesson audio (app/src/listen.js): a title plus text, no suit symbols or loading notes read aloud
      const u = await p.evaluate(async () => { for (let i = 0; i < 40 && !lessonReady(document.querySelector('.view[data-view="learn"]')); i++) await new Promise(r => setTimeout(r, 100));
        const raw = sayUnits(document.querySelector('.view[data-view="learn"]')), us = raw.map(x => speakable(x.text));
        return { n: us.length, first: raw[0] && raw[0].text, bad: us.filter(t => /[♠♥♦♣]|Loading/.test(t)) }; });
      if (u.n < 3 || u.first !== t.title || u.bad.length) console.log(`FAIL reading units ${id}: ${JSON.stringify(u)}`);
      // every dotted (glossary) word in the lesson has a glossary entry
      for (const tid of await p.evaluate(() => [...document.querySelectorAll(".lesson button.term[data-t]")].map(b => b.dataset.t))) {
        termsSeen.add(tid);
        if (!(await p.evaluate(t => GLOSSARY.some(g => g[0] === t && g[1]), tid))) termsMissing.add(id + ":" + tid);
      }
      if (["raise-first", "cbet", "defend"].includes(id)) await p.screenshot({ path: `${(process.argv[3] || require('os').tmpdir())}/learn_${id}_${w}.png`, fullPage: true });
    }
    console.log(termsMissing.size ? "FAIL glossary entries missing: " + [...termsMissing].join(", ") : "PASS every lesson term is in the glossary");
    // poker words a beginner may not know are explained in the glossary and linked from the lessons (lesson audio proofread)
    const need = ["range", "stack", "showdown", "dominated", "rake", "4-bet", "suited connectors", "kicker", "set", "overcard", "backdoor draw", "gutshot", "open-ended", "closes the action", "street"];
    const unlinked = need.filter(t => !termsSeen.has(t));
    console.log(unlinked.length ? "FAIL not linked from any lesson: " + unlinked.join(", ") : "PASS beginner terms linked");
    await p.goto(process.argv[2] + "#learn/facing-3bet"); await p.waitForTimeout(500);
    for (let i = 0; i < 12 && await p.locator(".lnext").count(); i++) { await p.click(".lnext"); await p.waitForTimeout(60); }
    await p.click(".practice, .pathend [data-pathstart]");
    await p.waitForTimeout(500); console.log("practice ->", await p.evaluate(() => location.hash + " " + S.mode + " " + spot.vs));
    await p.goto(process.argv[2] + "#charts"); await p.waitForTimeout(300); console.log("charts tab current:", await p.evaluate(() => document.querySelector('.tabs a[aria-current="page"]').textContent));
    console.log("errors", JSON.stringify(errs));
  }
  await b.close();
})();
