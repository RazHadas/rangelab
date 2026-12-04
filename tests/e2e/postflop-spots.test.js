// Every spot x kind: load, show the hand, check pot / seats / text / buttons, answer it, no errors.
const { chromium } = require("./pw");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  const base = process.argv[2];
  await page.goto(base + "#train");
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true, mode: "post" })));
  await page.reload();
  await page.waitForFunction(() => spot && spot.post, null, { timeout: 20000 });
  const meta = await page.evaluate(() => ({ spots: POST_SPOTS_PRESENT, kinds: POST_KINDS_PRESENT, chips: [...document.querySelectorAll("#filter .chip")].map(c => c.textContent) }));
  console.log(JSON.stringify(meta));
  for (const sp of meta.spots) for (const kind of meta.kinds) {
    const ok = await page.evaluate(async ([sp, kind]) => {
      S.postSpots = [sp]; S.postKinds = [kind]; save();
      for (let i = 0; i < 60 && !loadedWanted().length; i++) { await topUpPool(); }
      const s = samplePost(); if (!s) return null;
      s.cards = cardsForKey(s.key); showSpot(s, "");
      return true;
    }, [sp, kind]);
    if (!ok) { console.log(`${sp} ${kind}: none`); continue; }
    const r = await page.evaluate(() => {
      const f = POST[spot.flop];
      return { pot: f.pot, stack: f.stack, sit: document.querySelector("#situation").textContent,
        seats: [...document.querySelectorAll("#table .seat")].filter(s => !s.classList.contains("folded")).map(s => s.querySelector("b").textContent + ":" + s.querySelector(".st").textContent),
        buttons: [...document.querySelectorAll("#actions .act")].map(b => b.innerText.replace(/\n/g, " ")) };
    });
    await page.keyboard.press("1");
    const res = await page.evaluate(() => document.querySelector("#vTitle").textContent + " | " + document.querySelector("#evline").innerText.split("\n")[0]);
    console.log(`${sp} ${kind}: pot ${r.pot} stack ${r.stack} | ${r.seats.join(" ")} | "${r.sit}" | [${r.buttons.join(" / ")}] -> ${res}`);
  }
  console.log("errors:", errors.length ? errors : "none");
  await browser.close();
})();
