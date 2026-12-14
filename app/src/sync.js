// ===== Optional sign-in: keep progress on every device (Firebase Auth with Google + Firestore) =====
// Nothing changes for players who don't sign in: the save stays in localStorage and no Firebase code is loaded.
// Signed in, the whole save (S) is kept in Firestore at progress/{uid} as one JSON string (firestore.rules allows
// only the owner). On sign-in and on every app start the two saves are merged (syncMerge: progress only grows), and
// later saves are uploaded a few seconds after they happen. The config below is public by design: access is decided
// by the rules, not by these keys.
const FB_CONFIG = { apiKey: "AIzaSyDLfKGY_i9K559h0BhI28C6ATKEWqu6190", authDomain: "rlpoker.firebaseapp.com", projectId: "rlpoker",
  appId: "1:825766266289:web:5209cc8c0ce91677d82990", messagingSenderId: "825766266289" };
const FB_VER = "13.5.0", FB_CDN = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
const SYNC_FLAG = "rangelab.sync";   // "1" while signed in on this device, so the next start loads Firebase
const SYNC_UID = "rangelab.syncUid";   // the account this device's save was last synced with (its cloud copy exists)
var FB = null, syncUser = null, syncTimer = 0, syncState = "", syncLast = 0;   // var: save() may run before this file does

// ---- merging two saves: counters and dates keep the larger value, the rest comes from the newer save ----
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const isBucket = v => isObj(v) && typeof v.n === "number" && typeof v.c === "number";
function syncMerge(a, b) {   // a, b: two saves (plain objects); returns a new merged save
  const newer = (b.savedAt || 0) > (a.savedAt || 0) ? b : a, older = newer === a ? b : a;
  const m = (x, y) => {      // x from the newer save, y from the older one
    if (x === undefined) return y;
    if (y === undefined) return x;
    if (isBucket(x) && isBucket(y)) return x.n >= y.n ? x : y;
    if (isObj(x) && isObj(y)) { const o = {}; for (const k of new Set([...Object.keys(y), ...Object.keys(x)])) o[k] = m(x[k], y[k]); return o; }
    if (typeof x === "number" && typeof y === "number") return Math.max(x, y);
    if (typeof x === "string" && typeof y === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && /^\d{4}-\d\d-\d\d$/.test(y)) return x > y ? x : y;
    if (typeof x === "boolean" && typeof y === "boolean") return x;
    return x;
  };
  const out = m(newer, older);
  out.welcomed = !!(a.welcomed || b.welcomed);
  if (out.path && newer.path && newer.path.warm) out.path.warm = newer.path.warm;   // today's warm-up belongs to one device
  if (out.path && "test" in (newer.path || {})) out.path.test = newer.path.test;
  out.lastLesson = newer.lastLesson === undefined ? older.lastLesson : newer.lastLesson;
  return out;
}

// ---- Firebase, loaded only when needed ----
async function fbLoad() {
  if (FB) return FB;
  const [app, auth, fs] = await Promise.all(["app", "auth", "firestore"].map(m => import(`${FB_CDN}firebase-${m}.js`)));
  const a = app.initializeApp(FB_CONFIG);
  FB = { auth, fs, A: auth.getAuth(a), D: fs.getFirestore(a) };
  return FB;
}
const progressDoc = () => FB.fs.doc(FB.D, "progress", syncUser.uid);

async function syncGone() {   // the account was deleted on another device: sign out here, never recreate its cloud copy
  localStorage.removeItem(SYNC_UID); localStorage.removeItem(SYNC_FLAG);
  syncUser = null; clearTimeout(syncTimer);
  try { await FB.auth.signOut(FB.A); } catch (e) {}
  syncSet("");
}
function syncSwitch(remote) {   // a different account signs in on this device: keep the two players' progress apart
  try {
    localStorage.setItem("rangelab.v1.prev", JSON.stringify(S));   // the other player's save, kept aside (it is also in their account)
    if (remote) { localStorage.setItem(STORE_KEY, JSON.stringify(remote)); localStorage.setItem(SYNC_UID, syncUser.uid); }
    else { localStorage.removeItem(STORE_KEY); localStorage.removeItem(SYNC_UID); }   // a new account starts from an empty save
  } catch (e) {}
  sessionStorage.setItem("rangelab.synced", "1"); location.reload();
}
async function syncPull() {   // merge the cloud save into this one; reload if anything changed
  const snap = await FB.fs.getDoc(progressDoc());
  const prev = localStorage.getItem(SYNC_UID), other = !!prev && prev !== syncUser.uid;
  let remote = null;
  if (snap.exists()) { try { remote = JSON.parse(snap.data().data); } catch (e) {} }
  if (!snap.exists() && prev === syncUser.uid) { await syncGone(); return; }
  if (other) { syncSwitch(isObj(remote) ? remote : null); return; }
  if (!isObj(remote)) { await syncPush(S, true); return; }
  const local = JSON.parse(JSON.stringify(S)), merged = syncMerge(local, remote);
  const same = (x, y) => JSON.stringify(Object.assign({}, x, { savedAt: 0 })) === JSON.stringify(Object.assign({}, y, { savedAt: 0 }));
  const changed = !same(merged, local);
  if (changed) {
    merged.savedAt = Date.now();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(merged)); } catch (e) {}
  }
  localStorage.setItem(SYNC_UID, syncUser.uid);
  if (changed || !same(merged, remote)) await syncPush(changed ? merged : S);
  // reload so every screen shows the merged save; at most once a minute, in case loading reshapes the save
  const last = +sessionStorage.getItem("rangelab.syncReload") || 0;
  if (changed && Date.now() - last > 60000) { sessionStorage.setItem("rangelab.syncReload", Date.now()); sessionStorage.setItem("rangelab.synced", "1"); location.reload(); }
  else syncSet("ok");
}
async function syncPush(data, create) {   // create: first upload for this account; later uploads only update the copy
  if (!syncUser) return;
  const save = data || S, doc = { data: JSON.stringify(save), savedAt: save.savedAt || Date.now(), v: 1 };
  syncSet("saving");
  try {
    if (create) { await FB.fs.setDoc(progressDoc(), doc); localStorage.setItem(SYNC_UID, syncUser.uid); }
    else await FB.fs.updateDoc(progressDoc(), doc);   // fails if the copy was deleted, so a deleted account stays deleted
    syncLast = Date.now(); syncSet("ok");
  } catch (e) { if (e && e.code === "not-found") await syncGone(); else syncSet("error"); }
}
function syncSoon() {   // called by save(): upload a few seconds after the last change
  if (!syncUser) return;
  clearTimeout(syncTimer); syncTimer = setTimeout(() => syncPush(), 4000);
}
document.addEventListener("visibilitychange", () => { if (document.hidden && syncTimer && syncUser) { clearTimeout(syncTimer); syncTimer = 0; syncPush(); } });

async function syncStart() {   // load Firebase and follow the signed-in user
  try { await fbLoad(); } catch (e) { syncSet("offline"); return; }
  FB.auth.onAuthStateChanged(FB.A, async u => {
    syncUser = u;
    if (u) { localStorage.setItem(SYNC_FLAG, "1"); syncSet("saving"); try { await syncPull(); } catch (e) { syncSet("error"); } }
    else { localStorage.removeItem(SYNC_FLAG); syncSet(""); }
  });
}
async function syncSignIn() {
  syncSet("signing");
  try {
    await fbLoad();
    if (!syncUser) await FB.auth.signInWithPopup(FB.A, new FB.auth.GoogleAuthProvider());
    if (!localStorage.getItem(SYNC_FLAG)) syncStart();
  } catch (e) {
    syncSet(e && e.code === "auth/popup-closed-by-user" ? "" : "error", e && e.code);
  }
}
async function syncSignOut() {
  if (syncUser) { clearTimeout(syncTimer); await syncPush(); }
  await FB.auth.signOut(FB.A);   // the save stays on this device
}
async function syncDelete() {   // remove the cloud copy and the account; this device keeps its save
  if (!syncUser) return;
  if (!confirm("Delete your saved progress from the cloud and your RangeLab account? Progress on this device stays.")) return;
  try {
    await FB.fs.deleteDoc(progressDoc());
    await syncUser.delete().catch(async e => {
      if (e.code !== "auth/requires-recent-login") throw e;
      await FB.auth.reauthenticateWithPopup(syncUser, new FB.auth.GoogleAuthProvider()); await syncUser.delete();
    });
    localStorage.removeItem(SYNC_FLAG); localStorage.removeItem(SYNC_UID);
  } catch (e) { syncSet("error", e && e.code); }
}

// ---- the card on the Progress tab and the account button at the top right ----
function syncSet(state, code) { syncState = state; syncCode = code || ""; syncRender(); }
var syncCode = "";
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function syncErrHtml() {
  return syncState === "error" ? `<small class="syncerr">Sign-in didn’t work${syncCode ? ` (${esc(syncCode)})` : ""}. Try again, or allow pop-ups for this site.</small>` : "";
}
function syncInBtn() {
  return `<button class="primary" data-sync="in"${syncState === "signing" ? " disabled" : ""}>${syncState === "signing" ? "Signing in…" : "Sign in with Google"}</button>`;
}
function syncStatus() {
  return { saving: "Saving…", ok: "Saved to your account", error: "Couldn’t reach the server. Your progress is safe here and will be saved later.", offline: "Offline" }[syncState] || "Signed in";
}
function syncRender() {
  const sub = document.querySelector('[data-view="stats"] .sub');
  if (sub) sub.textContent = syncUser ? "Saved on this device and in your account." : "Saved on this device.";
  const box = document.getElementById("syncCard");
  if (box) box.innerHTML = !syncUser
    ? `<div><b>Keep your progress on all your devices</b><small>Optional. Sign in with Google and your phone and computer share one save.
      We store only your progress, linked to your Google account. <a href="privacy/">Privacy</a></small></div>${syncInBtn()}${syncErrHtml()}`
    : `<div><b>${syncStatus()}</b><small>Signed in as ${esc(syncUser.email || "Google account")}</small></div>
    <div class="syncbtns"><button class="chip" data-sync="out">Sign out</button><button class="chip" data-sync="del">Delete my account</button></div>`;
  acctRender();
}
function acctRender() {
  const btn = document.getElementById("acctBtn"), menu = document.getElementById("acctMenu"); if (!btn || !menu) return;
  const u = syncUser, name = u ? (u.displayName || u.email || "Google account") : "";
  btn.classList.toggle("in", !!u);
  btn.setAttribute("aria-label", u ? `Account: signed in as ${name}` : "Account: not signed in");
  const pic = u && u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : "";
  const ini = u ? `<span class="ini">${esc((name.trim()[0] || "?").toUpperCase())}</span>` : "";
  const html = u ? (pic || ini) : `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>`;
  if (btn.dataset.k !== html) { btn.innerHTML = html; btn.dataset.k = html; }
  const img = btn.querySelector("img"); if (img) img.onerror = () => { btn.innerHTML = ini; btn.dataset.k = ini; };
  menu.innerHTML = u
    ? `<b>${esc(u.displayName || "Signed in")}</b><small>${esc(u.email || "")}</small><small>${syncStatus()}</small>
      <div class="syncbtns"><button class="chip" data-sync="out">Sign out</button></div>`
    : `<b>Not signed in</b><small>Your progress is saved on this device. Sign in with Google to keep it on all your devices.</small>${syncInBtn()}${syncErrHtml()}`;
}
function acctOpen(open) {
  const btn = document.getElementById("acctBtn"), menu = document.getElementById("acctMenu"); if (!btn || !menu) return;
  menu.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false");
}
document.addEventListener("click", e => {
  const act = e.target.closest("[data-sync]");
  if (act) {
    const a = act.dataset.sync;
    if (a === "in") syncSignIn(); else if (a === "out") { acctOpen(false); syncSignOut(); } else if (a === "del") syncDelete();
    return;
  }
  if (e.target.closest("#acctBtn")) { acctOpen(document.getElementById("acctMenu").hidden); return; }
  if (!e.target.closest("#acctMenu")) acctOpen(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !document.getElementById("acctMenu")?.hidden) { acctOpen(false); document.getElementById("acctBtn").focus(); } });
syncRender();
if (localStorage.getItem(SYNC_FLAG)) syncStart();
if (sessionStorage.getItem("rangelab.synced")) { sessionStorage.removeItem("rangelab.synced"); syncSet("ok"); }
if (typeof module !== "undefined") module.exports = { syncMerge };
