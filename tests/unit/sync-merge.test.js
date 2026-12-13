// syncMerge (app/src/sync.js): two saves become one without losing progress
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../../app/src/sync.js"), "utf8");
const code = src.slice(src.indexOf("const isObj"), src.indexOf("// ---- Firebase"));
const { syncMerge } = new Function(code + "; return { syncMerge };")();

const phone = { savedAt: 100, theme: "dark", welcomed: true, daily: { last: "2026-12-10", streak: 4, best: 6 },
  stats: { pre: { n: 50, c: 40 }, post: { "A:x": { n: 3, c: 2 } } }, path: { done: { basics: "2026-12-01" }, stars: { open: 2 }, warm: { day: "2026-12-10", left: 3 } } };
const laptop = { savedAt: 200, theme: "light", welcomed: false, daily: { last: "2026-12-12", streak: 1, best: 2 },
  stats: { pre: { n: 20, c: 19 }, post: { "B:y": { n: 5, c: 5 } } }, path: { done: { position: "2026-12-12" }, stars: { open: 1, vs: 3 }, warm: { day: "2026-12-12", left: 0 } } };
const m = syncMerge(phone, laptop);
assert.strictEqual(m.theme, "light", "settings come from the newer save");
assert.strictEqual(m.welcomed, true);
assert.deepStrictEqual(m.stats.pre, { n: 50, c: 40 }, "the bucket with more answers wins");
assert.deepStrictEqual(Object.keys(m.stats.post).sort(), ["A:x", "B:y"]);
assert.deepStrictEqual(m.path.done, { basics: "2026-12-01", position: "2026-12-12" }, "lessons done on either device");
assert.deepStrictEqual(m.path.stars, { open: 2, vs: 3 }, "best stars kept");
assert.strictEqual(m.daily.last, "2026-12-12"); assert.strictEqual(m.daily.best, 6);
assert.deepStrictEqual(m.path.warm, { day: "2026-12-12", left: 0 }, "warm-up from the newer save");
assert.deepStrictEqual(syncMerge(m, m), m, "merging a save with itself changes nothing");
assert.deepStrictEqual(syncMerge(phone, laptop), syncMerge(laptop, phone), "order doesn't matter");
console.log("sync-merge ok");
