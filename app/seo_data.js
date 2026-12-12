// Prints, as JSON, the numbers the static topic pages (app/build_seo.py) are made from, computed with the app's own code:
// core.js (ranges, smoothing, mixLetters, rangeStats, vsStats, PRICE, OUTS), preflop_data.js (GTOpen solve, 5% rake: the
// app's default), nash_data.js (push/fold Nash), and the word list, seat texts and lesson titles from ui.js / learn*.js.
// Usage: node app/seo_data.js > data.json   (build_seo.py runs it)
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = f => fs.readFileSync(path.join(__dirname, "src", f), "utf8");
const ctx = vm.createContext({ console, Math, JSON, Set, Object, Array, Number, String });
const ui = src("ui.js");
// pull a top-level `const NAME = ...;` literal out of a file whose other code needs the DOM
function literal(text, name, close) {
  const i = text.indexOf("const " + name + " = ");
  if (i < 0) throw new Error(name + " not found");
  const j = text.indexOf(close, i);
  return text.slice(i, j + close.length);
}
const code = src("core.js").split("if (typeof module")[0] + "\n" + src("preflop_data.js") + "\n" + src("nash_data.js") + "\n"
  + literal(ui, "GLOSSARY", "\n];") + "\n" + literal(ui, "SEAT_NAME", "};") + "\n" + literal(ui, "SEAT_TIP", "\n};") + "\n" + `
applyPreflop(PREFLOP);
const PF_STACKS = [5, 8, 10, 12, 15, 20];
const pfEV = (role, st, key) => NASH[st][role][ALL_KEYS.indexOf(key)];
const grid = [];
for (let r = 0; r < 13; r++) { const row = []; for (let c = 0; c < 13; c++) row.push(cellKey(r, c)); grid.push(row); }
const rfi = {};
for (const p of POSITIONS) {
  const st = rangeStats(p), hands = {};
  // a: the plays used PRE_MIX % or more ("R", "L", "F", or two letters for a mix), as the trainer grades them
  for (const k of ALL_KEYS) hands[k] = { f: RFI_FREQ[p][k], a: mixLetters(RFI_FREQ[p][k], ["R", "L", "F"]) };
  rfi[p] = { pct: st.pct, limpPct: st.limpPct, hands };
}
const vs = VS_SPOTS.filter(s => !s.re && !s.re4).map(s => {
  const st = vsStats(s.id), hands = {};
  for (const k of ALL_KEYS) hands[k] = { f: VS_FREQ[s.id][k], a: VS[s.id].map[k] };
  return { id: s.id, hero: s.hero, opener: s.opener, threeTo: s.threeTo, three: st.three, call: st.call, defend: st.defend, hands };
});
const nash = {};
for (const st of PF_STACKS) {
  nash[st] = {};
  for (const role of ["push", "call"]) {
    const ev = {}; let c = 0;
    for (const k of ALL_KEYS) { ev[k] = pfEV(role, st, k); if (ev[k] > 0) c += combosOf(k); }
    nash[st][role] = { pct: c / 1326 * 100, ev };
  }
}
globalThis.OUT = {
  meta: PREFLOP.meta, grid, rfi, vs, nash, stacks: PF_STACKS, preMix: PRE_MIX,
  betSizes: BET_SIZES.map(([f, label]) => ({ f, exact: EXACT_FRAC(f), label, price: PRICE(f) })),
  outs: OUTS.map(([o, label]) => ({ outs: o, label })),
  glossary: GLOSSARY, seatName: SEAT_NAME, seatTip: SEAT_TIP,
  combos: Object.fromEntries(ALL_KEYS.map(k => [k, combosOf(k)])),
};`;
vm.runInContext(code, ctx, { filename: "seo_data.vm.js" });
// lesson ids, titles and blurbs (the bodies are functions of live data; the pages link into the app for those)
const lessons = [];
for (const f of ["learn.js", "learn_more.js"]) {
  const re = /\{ id: "([^"]+)", title: "([^"]+)", blurb: "([^"]+)"/g;
  let m; while ((m = re.exec(src(f)))) lessons.push({ id: m[1], title: m[2], blurb: m[3], hasBody: !/body: null/.test(src(f).slice(m.index, m.index + 400).split("\n  {")[0]) });
}
ctx.OUT.lessons = lessons;
process.stdout.write(JSON.stringify(ctx.OUT));
