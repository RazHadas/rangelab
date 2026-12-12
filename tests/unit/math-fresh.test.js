// Math questions don't repeat (app/src/core.js freshQuestion / rememberQuestion). Run: node tests/unit/math-fresh.test.js
const C = require("../../app/src/core.js");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };

{ // every question has a key, and the pool is big enough
  const keys = new Set(); for (let i = 0; i < 5000; i++) keys.add(C.oddsQuestion().key);
  ok("odds_pool_size", keys.size >= 40 && ![...keys].includes(undefined), keys.size + " distinct");
  const d = new Set(); for (let i = 0; i < 3000; i++) d.add(C.decisionQuestion().key);
  ok("decision_pool_size", d.size >= 40, d.size + " distinct");
}
{ // no repeat within the last 30 questions
  const mem = { recent: [], right: {} }, seen = [];
  let rep = 0;
  for (let i = 0; i < 200; i++) {
    const q = C.freshQuestion(C.oddsQuestion, mem);
    if (seen.slice(-30).includes(q.key)) rep++;
    seen.push(q.key); C.rememberQuestion(mem, q.key, false);
  }
  ok("no_repeat_in_30", rep === 0, rep + " repeats");
  ok("recent_capped", mem.recent.length === 30);
}
{ // a question answered right 3 times is skipped while others are available
  let n = 0; const gen = () => ({ key: n++ % 2 ? "a" : "b" });
  const mem = { recent: [], right: { a: 3 } };
  const picks = Array.from({ length: 10 }, () => C.freshQuestion(gen, mem).key);
  ok("known_skipped", picks.every(k => k === "b"), picks.join());
}
{ // tiny pool: falls back instead of looping forever
  const mem = { recent: ["x"], right: { x: 5 } };
  ok("fallback_when_exhausted", C.freshQuestion(() => ({ key: "x" }), mem).key === "x");
}
{ // every outs question's rule-of-4/2 answer is near the exact one (sanity for the new draws)
  const bad = C.OUTS.filter(([o]) => Math.abs(o * 4 - (1 - ((47 - o) * (46 - o)) / (47 * 46)) * 100) > 8);
  ok("outs_rule_close", bad.length === 0, JSON.stringify(bad));
}
{ // real cards: every draw shows exactly its number of outs, none of them already in sight
  let bad = [];
  for (const [o] of C.OUTS) for (const n of [1, 2]) for (let k = 0; k < 30; k++) {
    const ex = C.outsExample(o, n), seen = new Set([...ex.hand, ...ex.board]);
    if (ex.outs.length !== o || ex.outs.some(c => seen.has(c)) || ex.board.length !== (n === 2 ? 3 : 4) || seen.size !== ex.hand.length + ex.board.length) bad.push(o + "/" + n + ":" + ex.outs.length);
  }
  ok("outs_examples_match", !bad.length, [...new Set(bad)].join());
}
{ // the math stage: call or fold, priced by bet size (the table), never a near coin flip, deduped on the situation
  const TABLE = { 0.25: 17, 0.33: 20, 0.5: 25, 0.66: 29, 0.75: 30, 1: 33, 1.5: 38, 2: 40 };
  ok("price_table", Object.entries(TABLE).every(([f, v]) => C.PRICE(+f) === v), Object.keys(TABLE).map(f => C.PRICE(+f)).join());
  const bad = [];
  for (let i = 0; i < 500; i++) {
    const q = C.decisionQuestion(), k = q.key.split(":");
    if (Math.abs(q.hit - q.need) < 6 || q.need !== C.PRICE(q.frac) || k.length !== 5 || +k[4] !== q.frac || q.frac > 1 || q.bet !== q.pot * ({ 0.33: 1 / 3, 0.66: 2 / 3 }[q.frac] || q.frac) || !q.size) bad.push(q.key + " need " + q.need + " hit " + q.hit);
  }
  ok("decision_by_bet_size", !bad.length, bad.slice(0, 3).join(" | "));
  const pots = [], outs = [];
  for (let i = 0; i < 800; i++) { const q = C.oddsQuestion(); (q.type === "pot" ? pots : outs).push(q); }
  ok("pot_question_from_table", pots.length > 100 && pots.every(q => q.answer === C.PRICE(q.frac) && q.options.includes(q.answer) && new Set(q.options).size === 4 && q.options.every(o => Object.values(TABLE).includes(o))),
    JSON.stringify(pots.find(q => !(q.answer === C.PRICE(q.frac) && q.options.every(o => Object.values(TABLE).includes(o))))));
  ok("outs_options_far", outs.length > 100 && outs.every(q => q.options.includes(q.answer) && q.options.filter(o => o !== q.answer).every(o => Math.abs(o - q.answer) >= 10 && Math.abs(o - q.rule) >= 10)),
    JSON.stringify(outs.find(q => !q.options.filter(o => o !== q.answer).every(o => Math.abs(o - q.answer) >= 10 && Math.abs(o - q.rule) >= 10))));
}
process.exit(fail ? 1 : 0);
