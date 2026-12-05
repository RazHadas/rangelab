// Deferred minors: full hand counts hands, daily hand doesn't count, no hidden startup hand, dead code gone.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  const page = async state => { const p = await (await b.newContext({ serviceWorkers: "block" })).newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
    await p.goto(base); await p.evaluate(s => localStorage.setItem("rangelab.v1", JSON.stringify(s)), state); await p.reload(); await p.waitForTimeout(700); return p; };
  // no hidden hand behind the picker for a new player
  let p = await page({ welcomed: true });
  ok("startup_deals_no_hidden_hand", await p.evaluate(() => spot === null && S.tipCount === 0), await p.evaluate(() => JSON.stringify([!!spot, S.tipCount])));
  // daily hand doesn't count toward the drill's 20
  await p.click("#pathAllDrills"); await p.click('#picker .drill[data-d="rfi"]'); await p.click("#drillBack"); await p.click("#dailyCard");
  await p.waitForFunction(() => spot && spot.daily && !answered); await p.click("#actions .act >> nth=0");
  ok("daily_hand_not_counted_in_run", await p.evaluate(() => run.n === 0), await p.evaluate(() => run.n));
  // full hand: counted per finished hand
  p = await page({ welcomed: true, mode: "hand", drill: "hand" }); await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  await p.waitForFunction(() => !document.querySelector("#actionsWrap").hidden || (hand && hand.finished), null, { timeout: 20000 });
  let first = true, perDecision = -1;
  for (let i = 0; i < 20; i++) {
    const st = await p.evaluate(() => ({ fin: !!(hand && hand.finished), acts: document.querySelectorAll("#actions .act").length, res: !document.querySelector("#result").hidden }));
    if (st.fin) break;
    // the hand now starts before the flop, where a fold ends it at once: check the count only while the hand goes on
    if (!st.res && st.acts) { await p.click(`#actions .act >> nth=${st.acts - 1}`); if (first) { perDecision = await p.evaluate(() => hand && hand.finished ? 0 : run.n); first = false; } }
    else await p.click("#nextBtn");
    await p.waitForTimeout(400);
  }
  ok("full_hand_not_counted_per_decision", perDecision === 0, String(perDecision));
  ok("full_hand_counted_once_when_finished", await p.evaluate(() => hand.finished && run.n === 1 && drillStats("hand").n === 1), await p.evaluate(() => JSON.stringify([hand.finished, run.n, drillStats("hand")])));
  ok("no_page_errors", !p.errs.length, p.errs.join(" | "));
  const html = await (await fetch(base)).text();   // the built page as served
  ok("dead_code_removed", !html.includes("#modeSeg") && !html.includes("drillOf"));
  await b.close(); process.exit(fail ? 1 : 0);
})();
