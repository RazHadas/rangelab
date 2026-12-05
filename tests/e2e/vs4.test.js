// Facing a 4-bet drill.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true }))); await p.reload(); await p.waitForTimeout(500);
  const names = await p.evaluate(() => [...document.querySelectorAll("#picker .drill b")].map(x => x.textContent));
  ok("picker_lists_facing_a_4bet_after_3bet", names[2] === "Facing a 3-bet" && names[3] === "Facing a 4-bet", names.join("|"));
  await p.evaluate(() => document.querySelector('.view[data-view=\"train\"]').classList.add('alldrills')); await p.click('#picker .drill[data-d="vs4"]');
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await p.waitForFunction(() => spot && !answered, null, { timeout: 8000 });
    seen.push(await p.evaluate(() => ({ id: spot.vs, key: spot.key, three: (VS_FREQ[VS[spot.vs].hero + "_vs_" + VS[spot.vs].opener] || {})[spot.key], sit: document.querySelector("#situation").textContent, btns: [...document.querySelectorAll("#actions .act")].map(x => x.textContent).join("|") })));
    await p.click("#actions .act >> nth=2"); await p.click("#nextBtn");
  }
  ok("only_4bet_spots", seen.every(s => s.id && s.id.endsWith("_4B")), seen.map(s => s.id).join(" "));
  ok("hands_are_ones_hero_3bets", seen.every(s => s.three && s.three[0] >= 15), seen.map(s => s.key + ":" + (s.three || [])[0]).join(" "));
  ok("situation_and_buttons", /You 3-bet to .* 4-bet to/.test(seen[0].sit) && /5-bet/.test(seen[0].btns), seen[0].sit + " / " + seen[0].btns);
  await p.evaluate(() => { S.mode = "vs"; S.drill = "vs"; save(); }); await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  const ids = [];
  for (let i = 0; i < 10; i++) { await p.waitForFunction(() => spot && !answered, null, { timeout: 8000 }); ids.push(await p.evaluate(() => spot.vs)); await p.click("#actions .act >> nth=0"); await p.click("#nextBtn"); }
  ok("facing_a_raise_has_no_4bet_spots", ids.every(x => !/_(3|4)B$/.test(x)), ids.join(" "));
  ok("no_errors", !errs.length, errs.join(" | "));
  await b.close(); process.exit(fail ? 1 : 0); })();
