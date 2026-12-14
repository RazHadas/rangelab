// Runs every browser test against a RangeLab URL and fails if any test fails.
// Usage: node tests/e2e/run.js <base url, e.g. http://127.0.0.1:8765/index.html> [--no-fh]
//   --no-fh skips the tests that need the full-hand data (fh/), which a local build doesn't have.
const { spawnSync } = require("child_process");
const path = require("path");
const base = process.argv[2], noFh = process.argv.includes("--no-fh");
if (!base) { console.error("usage: node tests/e2e/run.js <url> [--no-fh]"); process.exit(2); }
const TESTS = [
  ["smoke"], ["postflop-spots"], ["vs3-split"], ["vs4"], ["drill-picker"], ["suggestion"], ["welcome-picker"],
  ["pf-edge"], ["rake-option"], ["lessons"], ["hand-replays"], ["learning-path"], ["post-double-start"], ["offline"], ["lesson-audio"], ["nav-fixes"], ["save-xss"], ["sync-account"], ["picker-minors", "fh"], ["full-hand", "fh"],
];
let failed = 0;
for (const [name, needs] of TESTS) {
  if (needs === "fh" && noFh) { console.log(`SKIP ${name} (needs full-hand data)`); continue; }
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, name + ".test.js"), base], { encoding: "utf8", timeout: 10 * 60 * 1000 });
  const out = (r.stdout || "") + (r.stderr || "");
  // tests print PASS/FAIL lines, "errors: none" / "errors []", and newer ones also set the exit code
  const bad = r.status !== 0 || /^FAIL/m.test(out) || /errors: (?!none)/.test(out) || /errors \[(?!\])/.test(out);
  console.log(`${bad ? "FAIL" : "ok  "} ${name} (${Math.round((Date.now() - t0) / 1000)}s)`);
  if (bad) { failed++; console.log(out.split("\n").filter(l => /FAIL|Error|errors/.test(l)).slice(0, 15).map(l => "     " + l).join("\n")); }
}
console.log(failed ? `${failed} test file(s) failed` : "all passed");
process.exit(failed ? 1 : 0);
