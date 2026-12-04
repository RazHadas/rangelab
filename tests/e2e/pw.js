// Playwright for the tests: PW_CORE (a local playwright-core path) if set, else the installed package.
// Every test context starts with the analytics consent answered ("denied", so the banner doesn't cover the
// page) and with Google Analytics requests blocked, so test runs are never counted as visits.
let pw = null;
for (const m of [process.env.PW_CORE, "playwright", "playwright-core"]) {
  if (!m) continue;
  try { pw = require(m); break; } catch (e) {}
}
if (!pw) throw new Error("Playwright not found: npm i -D playwright@1.61.1 && npx playwright install chromium");
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const browser = await launch(...a), newContext = browser.newContext.bind(browser);
  browser.newContext = async (...o) => {
    const ctx = await newContext(...o);
    await ctx.addInitScript(() => { try { localStorage.setItem("rl.consent", "denied"); } catch (e) {} });
    await ctx.route(/google-analytics\.com|googletagmanager\.com/, r => r.fulfill({ status: 204, body: "" }));   // empty reply, not abort: no console error
    return ctx;
  };
  return browser;
};
module.exports = pw;
