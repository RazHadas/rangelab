// Borderline short-stack hands say plainly that both plays are about equal, and where the hand stops being one.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: "block" })).newPage();
  await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: "pf", drill: "pf" }))); await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  const play = async (role, S, key, pick) => { await p.evaluate(([role, S, key]) => { const sp = { pf: true, role, stack: S, pos: role === "push" ? "SB" : "BB", key }; sp.cards = cardsForKey(key); showSpot(sp, ""); }, [role, S, key]);
    await p.click(`#actions [data-a="${pick}"]`);
    return p.evaluate(() => ({ title: document.querySelector("#vTitle").textContent, sub: document.querySelector("#vSub").textContent, tile: document.querySelector("#kstats .kstat b").textContent, reason: document.querySelector("#reason").textContent })); };
  let r = await play("push", 8, "65o", "A");
  ok("edge_hand_says_almost_equal", /almost the same/i.test(r.sub) && r.tile.startsWith("≈"), JSON.stringify(r));
  ok("edge_hand_says_where_it_flips", /12bb/.test(r.reason) && /fold/i.test(r.reason), r.reason);
  r = await play("push", 15, "65o", "F");
  ok("clear_fold_unchanged", r.title === "Correct" && r.tile.startsWith("+"), JSON.stringify(r));
  r = await play("call", 8, "65o", "A");
  ok("clear_mistake_unchanged", r.title === "Not the best play" && r.tile.startsWith("−"), JSON.stringify(r));
  await b.close(); process.exit(fail ? 1 : 0); })();
