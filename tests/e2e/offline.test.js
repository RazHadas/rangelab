// "Play offline" on the Progress tab (app/src/offline.js): hidden on the website, shown in the installed app
// (here: ?offline). Downloads a pack (cut to a few files so the test stays quick), then goes offline and checks
// that the app reloads, the saved flops load and play, unsaved ones don't, and Delete empties the pack.
const { chromium } = require("./pw");
const base = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  const ok = (name, cond, detail = "") => { if (!cond) fails++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`); };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));

  await page.goto(base + "#stats");
  await page.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
  await page.reload();
  await page.waitForTimeout(300);
  ok("hidden on the website", await page.evaluate(() => document.querySelector("#offline").hidden));

  const off = base + (base.includes("?") ? "&" : "?") + "offline";
  await page.goto(off + "#stats");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                                   // now the service worker controls the page
  await page.waitForFunction(() => navigator.serviceWorker.controller && !document.querySelector("#offline").hidden);
  await page.waitForSelector('.offrow[data-id="post"] button[data-off="get"]');
  ok("shown with ?offline", true);
  // with full-hand data (the live site), each spot gets its own pack once fh/index.json arrives
  const fh = await page.evaluate(() => fetch("fh/index.json").then(r => r.ok).catch(() => false));
  if (fh) {
    await page.waitForSelector('.offrow[data-id^="fh-"]', { timeout: 15000 }).catch(() => {});
    ok("full-hand packs listed", await page.$$eval('.offrow[data-id^="fh-"]', r => r.length) > 0);
  }

  // lesson audio: its own pack once the list of recordings has loaded
  if (await page.evaluate(() => fetch("audio/lessons/index.json").then(r => r.ok).catch(() => false))) {
    await page.waitForSelector('.offrow[data-id="audio"]', { timeout: 10000 }).catch(() => {});
    ok("lesson audio pack listed", await page.$$eval('.offrow[data-id="audio"]', r => r.length) === 1);
  }
  const N = 12;
  await page.evaluate(n => { const orig = offPacks; window.offPacks = () => orig().map(p => ({ ...p, urls: p.urls.slice(0, n) })); renderOffline(); }, N);
  await page.click('.offrow[data-id="post"] button[data-off="get"]');
  await page.waitForFunction(() => /Saved on this device/.test(document.querySelector('.offrow[data-id="post"]').textContent), null, { timeout: 30000 });
  ok("download finishes", true, await page.textContent('.offrow[data-id="post"] small'));
  ok("storage line", /RangeLab uses/.test(await page.textContent("#offInfo")), await page.textContent("#offInfo"));
  // lesson audio: a saved file answers a byte-range request with 206 and just those bytes (Safari plays only that)
  await page.click('.offrow[data-id="audio"] button[data-off="get"]');
  await page.waitForFunction(() => /Saved on this device/.test(document.querySelector('.offrow[data-id="audio"]').textContent), null, { timeout: 30000 });
  const rg = await page.evaluate(async () => { const r = await fetch(`audio/lessons/${listenAudioList[0]}.mp3`, { headers: { Range: "bytes=10-19" } });
    return { status: r.status, len: (await r.arrayBuffer()).byteLength, cr: r.headers.get("Content-Range") }; });
  ok("saved audio answers a range with 206", rg.status === 206 && rg.len === 10 && /^bytes 10-19\/\d+$/.test(rg.cr), JSON.stringify(rg));

  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof loadFlop === "function");
  ok("app reloads offline", true);
  const r = await page.evaluate(async n => {
    const got = [];
    for (let i = 0; i < n; i++) got.push(!!(await loadFlop(i).catch(() => null)));
    const miss = await fetch(`post/${POST_LIST[n + 5].s}/${POST_LIST[n + 5].b}.json`).then(r => r.ok).catch(() => false);
    const solver = await fetch("river/river_solver.wasm").then(r => r.ok).catch(() => false);
    return { got, miss, solver };
  }, N);
  ok("saved flops load offline", r.got.every(Boolean), JSON.stringify(r.got));
  ok("unsaved flop fails offline", !r.miss);
  ok("river solver saved", r.solver);

  await ctx.setOffline(false);
  await page.goto(off + "#stats");
  await page.waitForSelector('.offrow[data-id="post"] button[data-off="del"]');
  await page.evaluate(n => { const orig = offPacks; window.offPacks = () => orig().map(p => ({ ...p, urls: p.urls.slice(0, n) })); renderOffline(); }, N);
  await page.click('.offrow[data-id="post"] button[data-off="del"]');
  await page.waitForFunction(() => /Not saved/.test(document.querySelector('.offrow[data-id="post"]').textContent));
  const left = await page.evaluate(async n => {
    const c = await caches.open("rangelab-data");
    let k = 0; for (let i = 0; i < n; i++) if (await c.match(new URL(`post/${POST_LIST[i].s}/${POST_LIST[i].b}.json`, location.href).href)) k++;
    return k;
  }, N);
  ok("delete empties the pack", left === 0, left + " left");

  console.log(errors.length ? "errors: " + errors.join(" | ") : "errors: none");
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
