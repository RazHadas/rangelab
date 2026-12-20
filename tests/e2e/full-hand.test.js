// Plays full hands: answers every decision with a random button, follows to the end, records errors.
const { chromium } = require("./pw");
(async () => {
  const b = await chromium.launch();
  const [w, h, sc] = (process.argv[4] || "390x844x light").split(/x| /).filter(Boolean);
  const p = await (await b.newContext({ viewport: { width: +w, height: +h }, colorScheme: sc || "light" })).newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(process.argv[2]);
  await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: "hand" })));
  await p.reload(); await p.waitForTimeout(800);   // the full-hand list loads first, then the saved drill (not the path's current stage) starts
  await p.evaluate(() => { if (document.querySelector('.view[data-view="train"]').classList.contains("picking") && S.drill) startDrill(S.drill); }); await p.waitForTimeout(300);
  const out = (process.argv[3] || require('os').tmpdir()); let shot = 0, hands = 0, decisions = 0, rivers = 0;
  for (let step = 0; step < 60 && hands < 6; step++) {
    await p.waitForFunction(() => !document.querySelector("#actionsWrap").hidden || !document.querySelector("#result").hidden, null, { timeout: 30000 }).catch(() => {});
    const st = await p.evaluate(() => ({ acts: document.querySelector("#actionsWrap").hidden ? 0 : document.querySelectorAll("#actions .act").length,
      res: !document.querySelector("#result").hidden, next: document.querySelector("#nextBtn").textContent, sit: document.querySelector("#situation").textContent,
      title: document.querySelector("#vTitle").textContent, street: hand && (hand.pre ? "preflop" : hand.street), board: hand && hand.board ? hand.board.length : 0 }));
    if (st.acts) {
      if (shot < 8) await p.screenshot({ path: `${out}/hand_${shot++}.png` });
      if (st.street === "river") rivers++;
      decisions++; await p.click(`#actions .act >> nth=${Math.floor(Math.random() * st.acts)}`);
    } else if (st.res) {
      console.log(`  ${st.street} board ${st.board}: ${st.title} | ${st.sit}`);
      if (["Next hand", "היד הבאה"].includes(st.next.trim())) { hands++; if (shot < 12) await p.screenshot({ path: `${out}/hand_${shot++}.png`, fullPage: true }); }
      await p.click("#nextBtn");
    } else { console.log("stuck:", st.sit); break; }
  }
  console.log(`hands ${hands}, decisions ${decisions}, river decisions ${rivers}, errors ${JSON.stringify(errs)}`);
  await b.close();
  process.exit(hands >= 3 && !errs.length ? 0 : 1);
})();
