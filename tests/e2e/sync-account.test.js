// Account sync safety, with a fake Firebase (no network): a second account on the same device must not take the
// first player's progress, and an account deleted on one device must not come back from another signed-in device.
const { chromium } = require("./pw");
const base = process.argv[2];
const cloud = {};   // the fake Firestore: "progress/<uid>" -> { data, savedAt, v }
const FAKE_APP = `export const initializeApp = c => ({ c });`;
const FAKE_AUTH = `
const subs = []; const cur = () => { const u = JSON.parse(localStorage.getItem("fake.user") || "null"); return u && { ...u, delete: async () => {} }; };
const A = { get currentUser() { return cur(); } };
export const getAuth = () => A;
export const onAuthStateChanged = (a, cb) => { subs.push(cb); setTimeout(() => cb(cur()), 0); };
export const signOut = async () => { localStorage.removeItem("fake.user"); subs.forEach(cb => cb(null)); };
export class GoogleAuthProvider {}
export const signInWithPopup = async () => { localStorage.setItem("fake.user", JSON.stringify(window.__nextUser)); subs.forEach(cb => cb(cur())); };
export const reauthenticateWithPopup = async () => {};`;
const FAKE_FS = `
const call = async (method, path, body) => { const r = await fetch("https://fakefb.test/" + path, { method, body: body && JSON.stringify(body) }); if (r.status === 404) { const e = new Error("nf"); e.code = "not-found"; throw e; } return r.status === 200 ? r.json() : null; };
export const getFirestore = () => ({});
export const doc = (d, col, id) => col + "/" + id;
export const getDoc = async p => { const d = await call("GET", p); return { exists: () => !!d, data: () => d }; };
export const setDoc = (p, d) => call("PUT", p, d);
export const updateDoc = (p, d) => call("PATCH", p, d);
export const deleteDoc = p => call("DELETE", p);`;
(async () => {
  const b = await chromium.launch(); const out = [];
  const ok = (name, cond, detail = "") => out.push(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  const device = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
    await ctx.route(/gstatic\.com\/firebasejs\/.*firebase-(app|auth|firestore)\.js/, r => {
      const m = r.request().url().match(/firebase-(\w+)\.js/)[1];
      r.fulfill({ status: 200, contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: { app: FAKE_APP, auth: FAKE_AUTH, firestore: FAKE_FS }[m] });
    });
    await ctx.route("https://fakefb.test/**", r => {
      const q = r.request(), p = new URL(q.url()).pathname.slice(1), cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "*" };
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      if (q.method() === "GET") return cloud[p] ? r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(cloud[p]) }) : r.fulfill({ status: 204, headers: cors });
      if (q.method() === "PATCH" && !cloud[p]) return r.fulfill({ status: 404, headers: cors });
      if (q.method() === "DELETE") delete cloud[p]; else cloud[p] = JSON.parse(q.postData());
      r.fulfill({ status: 204, headers: cors });
    });
    const page = await ctx.newPage(); page.errors = []; page.on("pageerror", e => page.errors.push(e.message));
    return page;
  };
  const best = p => (p ? JSON.parse(p.data).daily.best : null);
  const asUser = async (page, uid, save) => {   // put the device in "signed in as uid" and start the app
    await page.goto(base + "#stats");
    await page.evaluate(([uid, save]) => {
      localStorage.setItem("fake.user", JSON.stringify({ uid, email: uid + "@test", displayName: uid })); localStorage.setItem("rangelab.sync", "1");
      if (save) localStorage.setItem("rangelab.v1", JSON.stringify(save));
    }, [uid, save]);
    await page.reload(); await page.waitForTimeout(1500);
  };
  const A = await device();
  // 1) guest progress joins the first account that signs in
  await asUser(A, "u1", { welcomed: true, daily: { last: "", streak: 0, best: 7 } });
  ok("guest progress uploaded to the first account", best(cloud["progress/u1"]) === 7, JSON.stringify(cloud["progress/u1"] && best(cloud["progress/u1"])));
  // 2) another account with its own cloud save signs in on the same device: no mixing either way
  cloud["progress/u2"] = { data: JSON.stringify({ welcomed: true, daily: { last: "", streak: 0, best: 2 } }), savedAt: 1, v: 1 };
  await A.evaluate(() => localStorage.setItem("fake.user", JSON.stringify({ uid: "u2", email: "u2@test" })));
  await A.reload(); await A.waitForTimeout(2000);
  const r2 = await A.evaluate(() => S.daily.best);
  ok("second account sees its own progress", r2 === 2, String(r2));
  ok("second account's cloud save not mixed with the first", best(cloud["progress/u2"]) === 2, String(best(cloud["progress/u2"])));
  ok("first account's cloud save untouched", best(cloud["progress/u1"]) === 7);
  // 3) a brand-new account on that device starts empty
  await A.evaluate(() => localStorage.setItem("fake.user", JSON.stringify({ uid: "u3", email: "u3@test" })));
  await A.reload(); await A.waitForTimeout(2500);
  ok("new account on a used device starts from an empty save", best(cloud["progress/u3"]) === 0, String(best(cloud["progress/u3"])));
  // 4) account deleted on another device: this signed-in device must not bring the cloud copy back
  const B = await device();
  await asUser(B, "u1");
  ok("device B synced with u1", (await B.evaluate(() => S.daily.best)) === 7);
  delete cloud["progress/u1"];   // deleted on device A
  await B.evaluate(async () => { S.daily.best = 9; save(); await syncPush(); });
  await B.waitForTimeout(500);
  ok("deleted account not recreated by an upload", !cloud["progress/u1"], JSON.stringify(cloud["progress/u1"] || null));
  const r4 = await B.evaluate(() => ({ user: !!syncUser, flag: localStorage.getItem("rangelab.sync") }));
  ok("device B signed out after the account was deleted", !r4.user && !r4.flag, JSON.stringify(r4));
  // 4b) same, but the deletion is noticed at start-up
  await B.evaluate(() => { localStorage.setItem("fake.user", JSON.stringify({ uid: "u1", email: "u1@test" })); localStorage.setItem("rangelab.sync", "1"); localStorage.setItem("rangelab.syncUid", "u1"); });
  await B.reload(); await B.waitForTimeout(1500);
  ok("deleted account not recreated at start-up", !cloud["progress/u1"]);
  const errs = [...A.errors, ...B.errors];
  console.log(out.join("\n")); console.log("errors:", errs.length ? errs.join(" | ") : "none");
  await b.close(); process.exit(out.some(l => l.startsWith("FAIL")) ? 1 : 0);
})();
