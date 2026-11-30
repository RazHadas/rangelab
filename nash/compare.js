// Compares two nash_data.js files: largest EV difference, and hands whose right play flips where both files are
// clearly on one side (|EV| over 0.3bb; closer hands are near-indifferent and move with sampling noise).
// Usage: node nash/compare.js nash/out.js app/src/nash_data.js
const fs = require("fs");
const load = f => { const s = fs.readFileSync(f, "utf8"); return JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)); };
const [a, b] = process.argv.slice(2).map(load), { ALL_KEYS } = require("../app/src/core.js");
let worst = 0, flips = [];
for (const S in b) for (const role of ["push", "call"]) b[S][role].forEach((v, i) => {
  const w = a[S][role][i]; worst = Math.max(worst, Math.abs(w - v));
  if (Math.sign(w) !== Math.sign(v) && Math.abs(w) > 0.3 && Math.abs(v) > 0.3) flips.push(`${S}bb ${role} ${ALL_KEYS[i]} ${w} vs ${v}`);
});
console.log(`largest EV difference: ${worst.toFixed(2)}bb; plays that flip: ${flips.length}`);
flips.slice(0, 20).forEach(x => console.log("  " + x));
process.exit(flips.length ? 1 : 0);
