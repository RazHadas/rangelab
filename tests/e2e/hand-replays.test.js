// Example hands (Learn → Example hands): list, replay controls, cards and win % at every seat, no overlap at phone width.
// A 6-player fixture is pushed into HANDS at runtime to check the crowded table.
const { chromium } = require("./pw");
const base = process.argv[2]; let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const SIX = { id: "zz-six", kind: "famous", title: "Six players", level: "Test", event: "Fixture Open", blinds: "1/2", sources: ["a", "b"], spot: null,
  seats: ["UTG", "HJ", "CO", "BTN", "SB", "BB"].map((s, i) => ({ seat: s, name: "P" + i, stack: 50, cards: ["AsAh", "KsKh", "QsQh", "JsJh", "TsTh", "9s9h"][i] })),
  board: "2c7d8h3c4d",
  steps: [
    { street: "pre", actor: "UTG", action: "raise 2", text: "x", pot: 4.5, folded: [], eq: { UTG: 30, HJ: 18, CO: 15, BTN: 13, SB: 12, BB: 12 } },
    { street: "pre", actor: "HJ", action: "fold", text: "y", pot: 4.5, folded: ["HJ"], eq: { UTG: 35, CO: 18, BTN: 16, SB: 16, BB: 15 } },
    { street: "flop", actor: "SB", action: "check", text: "z", pot: 4.5, folded: ["HJ"], eq: { UTG: 40, CO: 15, BTN: 15, SB: 15, BB: 15 } }] };
const NINE = { id: "zz-nine", kind: "famous", title: "Nine players", level: "Test", event: "Fixture Open", blinds: "1/2", sources: ["a", "b"], spot: null,
  seats: ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"].map((s, i) => ({ seat: s, name: "Player" + i, stack: 50,
    cards: ["AsAh", "KsKh", "QsQh", "JsJh", "TsTh", "9s9h", "8s8h", "7s7h", "6s6h"][i] })),
  board: "2c3d4h5c9d",
  steps: [{ street: "flop", actor: null, action: "deal", text: "x", pot: 10, folded: [], eq: { UTG: 20, "UTG+1": 10, "UTG+2": 10, LJ: 10, HJ: 10, CO: 10, BTN: 10, SB: 10, BB: 10 } }] };
// any two seats, or a seat and the board/pot, that cover each other
const crowded = () => {
  const r = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const seats = [...document.querySelectorAll("#learnBody .table .seat")], out = [];
  seats.forEach((a, i) => seats.slice(i + 1).forEach(b => { if (hit(r(a), r(b))) out.push(a.querySelector("b").textContent + "/" + b.querySelector("b").textContent); }));
  return out;
};
const overlaps = () => {
  const r = el => el.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const fixed = [...document.querySelectorAll("#learnBody .table .board, #learnBody .table .pot")].map(r);
  return [...document.querySelectorAll("#learnBody .table .seat")].filter(s => fixed.some(f => hit(r(s), f))).map(s => s.querySelector("b").textContent);
};
(async () => {
  const b = await chromium.launch();
  for (const scheme of ["light", "dark"]) {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, serviceWorkers: "block" })).newPage();
    const errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.goto(base); await p.evaluate(() => localStorage.setItem("rangelab.v1", JSON.stringify({ welcomed: true })));
    await p.goto(base.replace(/#.*$/, "") + "#learn"); await p.reload(); await p.waitForTimeout(500);
    ok(`${scheme} learn_has_example_hands_card`, await p.locator('#learnBody a[href="#learn/hands"]').count() === 1);
    await p.click('#learnBody a[href="#learn/hands"]'); await p.waitForTimeout(200);
    ok(`${scheme} list_shows_teaching_group`, /Teaching hands/.test(await p.textContent("#learnBody")));
    if (await p.evaluate(() => HANDS.some(h => h.kind === "famous"))) ok(`${scheme} list_shows_famous_group`, /Famous hands/.test(await p.textContent("#learnBody")));
    // a heads-up famous hand: two seats, dealer chip on the small blind, all-in run-out steps render
    const hu = await p.evaluate(() => (HANDS.find(h => h.headsUp && h.steps.some(s => s.action === "deal")) || {}).id);
    if (hu) {
      await p.evaluate(id => { location.hash = "#learn/hands/" + id; }, hu); await p.waitForTimeout(200);
      ok(`${scheme} heads_up_two_seats`, await p.locator("#learnBody .table .seat").count() === 2);
      const n = await p.evaluate(id => HANDS.find(h => h.id === id).steps.length, hu);
      for (let i = 1; i < n; i++) await p.click("#rpNext");
      ok(`${scheme} heads_up_no_overlap_with_board`, (await p.evaluate(overlaps)).length === 0, JSON.stringify(await p.evaluate(overlaps)));
      ok(`${scheme} deal_step_renders`, /All in/.test(await p.textContent(".rp-act")) && await p.locator("#learnBody .table .board .card").count() === 5);
      await p.evaluate(() => { location.hash = "#learn/hands"; }); await p.waitForTimeout(200);
    }
    const first = await p.evaluate(() => HANDS[0].id);
    await p.click(`#learnBody a[href="#learn/hands/${first}"]`); await p.waitForTimeout(200);
    const seatsOk = await p.evaluate(() => [...document.querySelectorAll("#learnBody .table .seat.live")].every(s => s.querySelectorAll(".vcards .card").length === 2 && s.querySelector(".eqbar")));
    ok(`${scheme} seat_cards_and_bars_present`, seatsOk && await p.locator("#learnBody .table .seat.live").count() === 2);
    ok(`${scheme} back_disabled_on_first`, await p.isDisabled("#rpBack"));
    const n = await p.evaluate(() => HANDS[0].steps.length);
    for (let i = 1; i < n; i++) await p.click("#rpNext");
    ok(`${scheme} next_disabled_on_last`, await p.isDisabled("#rpNext"), await p.textContent("#rpStep"));
    ok(`${scheme} last_step_links_lesson`, await p.locator(`#learnBody a[href="#learn/${await p.evaluate(() => HANDS[0].lesson)}"]`).count() >= 1);
    ok(`${scheme} two_seat_no_overlap`, (await p.evaluate(overlaps)).length === 0, JSON.stringify(await p.evaluate(overlaps)));
    // the crowded table
    await p.evaluate(six => { HANDS.push(six); location.hash = "#learn/hands/" + six.id; }, SIX); await p.waitForTimeout(250);
    ok(`${scheme} six_seats_live`, await p.locator("#learnBody .table .seat.live").count() === 6);
    ok(`${scheme} famous_note_shown`, /no solver comparison/.test(await p.textContent("#learnBody")));
    await p.click("#rpNext");
    ok(`${scheme} folded_seat_greyed`, await p.evaluate(() => { const s = [...document.querySelectorAll("#learnBody .table .seat")].find(x => x.querySelector("b").textContent === "HJ"); return s.classList.contains("folded") && !s.querySelector(".eqbar"); }));
    await p.click("#rpNext");
    ok(`${scheme} six_seat_no_overlap_with_board`, await p.locator("#learnBody .table .board .card").count() === 3 && (await p.evaluate(overlaps)).length === 0, JSON.stringify(await p.evaluate(overlaps)));
    await p.click("#rpBack");
    ok(`${scheme} folded_stays_greyed_after_back`, await p.evaluate(() => [...document.querySelectorAll("#learnBody .table .seat")].find(x => x.querySelector("b").textContent === "HJ").classList.contains("folded")));
    await p.evaluate(nine => { HANDS.push(nine); location.hash = "#learn/hands/" + nine.id; }, NINE); await p.waitForTimeout(250);
    const c9 = await p.evaluate(crowded), o9 = await p.evaluate(overlaps);
    ok(`${scheme} nine_seats_no_overlap`, await p.locator("#learnBody .table .seat.live").count() === 9 && !c9.length && !o9.length, JSON.stringify([c9, o9]));
    ok(`${scheme} no_horizontal_scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    if (process.argv[3]) await p.screenshot({ path: `${process.argv[3]}/replay-six-${scheme}.png`, fullPage: true });
    await p.evaluate(() => { location.hash = "#learn/hands/nope"; }); await p.waitForTimeout(200);
    ok(`${scheme} bad_id_falls_back`, /Teaching hands/.test(await p.textContent("#learnBody")));
    ok(`${scheme} no_page_errors`, !errs.length, errs.join(" | "));
    await p.close();
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
