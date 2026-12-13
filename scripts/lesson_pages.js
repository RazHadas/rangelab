// Reads every lesson as the app draws it (all steps open, worked examples loaded) and writes plain HTML for the static
// lesson pages (app/build_seo.py makes app/learn/<id>/ from it): app/lessons_static.json = [{id, title, blurb, html, check}].
// Card pictures become text (A♠ K♦), strategy bars become small tables, hand rows become lists, so search engines and
// answer engines read the same numbers the app shows. Glossary words link to the glossary page.
// Usage: node scripts/lesson_pages.js http://127.0.0.1:PORT/index.html
// Full-hand turn examples load fh/ data; a local build without it gets those files from the live site (as lesson_units.js).
const { chromium } = require("../tests/e2e/pw");
const fs = require("fs"), path = require("path");
const LIVE = "https://razhadas.github.io/rangelab/";
(async () => {
  const base = process.argv[2];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(/\/fh\//, async route => { try {
    const p = new URL(route.request().url()).pathname.split("/fh/")[1];
    const local = await ctx.request.get(route.request().url()).catch(() => null);
    if (local && local.ok()) return route.fulfill({ response: local });
    return route.fulfill({ response: await ctx.request.get(LIVE + "fh/" + p) });
  } catch (e) { route.abort().catch(() => {}); } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
  const list = await page.evaluate(() => LESSONS.filter(l => l.body).map(l => ({ id: l.id, title: l.title, blurb: l.blurb })));
  const out = [];
  for (const l of list) {
    await page.goto(base + "#learn/" + l.id); await page.reload();
    const r = await page.evaluate(async () => {
      const root = document.querySelector('.view[data-view="learn"]');
      for (let i = 0; i < 150 && !lessonReady(root); i++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 300));
      const art = document.querySelector("#learnBody .lesson").cloneNode(true);
      const cardsText = el => [...el.querySelectorAll(".card")].map(c => c.getAttribute("aria-label") || c.textContent.replace(/\s+/g, "")).join(" ");
      const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      art.querySelectorAll(".lsteps, .practice, .note, button:not(.term)").forEach(e => e.remove());
      art.querySelectorAll(".lstep").forEach(s => s.replaceWith(...s.childNodes));
      art.querySelectorAll("button.term").forEach(b => { const a = document.createElement("a"); a.href = "../../glossary/#g-" + b.dataset.t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); a.textContent = b.textContent; b.replaceWith(a); });
      // worked example: heading, spot, the strategy as a table, the explanation
      art.querySelectorAll(".ex").forEach(ex => {
        const t = ex.querySelector(".ex-head b"), sm = ex.querySelector(".ex-head small"), rows = [...ex.querySelectorAll(".srow")];
        const p = [...ex.children].filter(c => c.tagName === "P").map(c => c.outerHTML).join("");
        const tb = rows.length ? `<table class="t"><thead><tr><th scope="col">Play</th><th scope="col" class="n">How often</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r.querySelector("span").textContent)}</th><td class="n">${esc(r.querySelector("em").textContent)}</td></tr>`).join("")}</tbody></table>` : "";
        const box = document.createElement("div"); box.className = "ex";
        box.innerHTML = `<h3>${t ? esc(t.textContent) : "Example"}</h3>${sm ? `<p class="meta">${esc(sm.textContent)}</p>` : ""}${tb}${p}`;
        ex.replaceWith(box);
      });
      art.querySelectorAll(".hrow").forEach(h => {
        const lab = h.querySelector(".hlab"), items = [...h.querySelectorAll(".hchip")].map(c => `<li><b>${esc(c.querySelector("b").textContent)}</b>: ${esc(c.querySelector("em").textContent)}</li>`).join("");
        const d = document.createElement("div"); d.innerHTML = `${lab ? `<p class="meta">${esc(lab.textContent)}</p>` : ""}<ul class="hl">${items}</ul>`; h.replaceWith(...d.childNodes);
      });
      art.querySelectorAll(".pbars").forEach(pb => {
        const rows = [...pb.querySelectorAll(".bar")].map(b => `<tr><th scope="row">${esc(b.querySelector("span").textContent)}</th><td class="n">${esc(b.querySelector("b").textContent)}</td></tr>`).join("");
        const d = document.createElement("div"); d.innerHTML = `<div class="tw"><table class="t"><tbody>${rows}</tbody></table></div>`; pb.replaceWith(d.firstChild);
      });
      art.querySelectorAll(".potpic").forEach(pp => { const s = pp.querySelector("small"); const d = document.createElement("p"); d.innerHTML = s ? s.innerHTML : ""; pp.replaceWith(d); });
      art.querySelectorAll(".ex-cards, .card").forEach(c => { const s = document.createElement("span"); s.textContent = (c.classList.contains("card") ? c.textContent.replace(/s+/g, "") : cardsText(c)) + " "; c.replaceWith(s); });
      art.querySelectorAll("[data-say], [style]").forEach(e => { e.removeAttribute("data-say"); if (!e.matches(".fill")) e.removeAttribute("style"); });
      const html = art.innerHTML.replace(/\s+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
      return { html, ready: lessonReady(root) };
    });
    const check = await page.evaluate(id => (window.LESSON_CHECKS || {})[id] || null, l.id);
    if (!r.ready) throw new Error("examples did not load: " + l.id);
    out.push({ ...l, html: r.html, check });
  }
  await ctx.unrouteAll({ behavior: "ignoreErrors" });
  await browser.close();
  if (errors.length) { console.error("page errors: " + errors.join(" | ")); process.exit(1); }
  fs.writeFileSync(path.join(__dirname, "..", "app", "lessons_static.json"), JSON.stringify(out, null, 1) + "\n");
  console.log(`wrote ${out.length} lessons`);
})();
