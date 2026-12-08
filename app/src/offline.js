// ===== Play offline: save the flop data on the phone =====
// The service worker (sw.js) already keeps the app itself, so the preflop drills, math quizzes and lessons work
// without internet. The solved flops (post/, fh/) are fetched one at a time when needed, so offline only the ones
// seen before work. This lets someone who installed the app save a whole set ahead of time, into the cache the
// service worker reads (DATA in sw.js, kept across updates). Shown only in the installed app (or with ?offline),
// so the website itself looks the same. var/function, not const: renderStats (ui.js) may call this first.
var offBusy = "", offStop = false, offMsg = "";
function offShown() {
  return !!window.caches && !window.POST_SHARD && location.protocol.startsWith("http")
    && (matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || /[?&]offline\b/.test(location.search));
}
function offPacks() {
  const packs = [];
  // about 72 KB per flop file, 420 KB per full-hand flop (sizes of the files as stored)
  if (HAS_POST) packs.push({ id: "post", name: "After the flop drills", kb: 72, urls: POST_LIST.map(x => `post/${x.s}/${x.b}.json`) });
  if (FH.index) [...new Set(FH.index.map(x => x.s))].forEach(s => packs.push({
    id: "fh-" + s, name: "Full hands: " + ((POST_SPOTS[s] || {}).name || s), kb: 420,
    urls: FH.index.filter(x => x.s === s).map(x => `fh/${s}/${x.b}.json.gz`), extra: ["fh/index.json"] }));
  // lesson audio: about 40 KB per paragraph; the list of recorded paragraphs is loaded when the Listen code first runs
  if (window.listenManifest && listenAudioList) packs.push({ id: "audio", name: "Lesson audio", kb: 40, urls: listenAudioList.map(h => `audio/lessons/${h}.mp3`), extra: ["audio/lessons/index.json"] });
  return packs;
}
const offHref = u => new URL(u, location.href).href;
const offMB = kb => kb >= 1024 ? Math.round(kb / 1024) + " MB" : Math.max(1, Math.round(kb)) + " KB";

async function renderOffline() {
  const box = $("#offline");
  if (!box || !offShown()) return;
  box.hidden = false;
  const c = await caches.open("rangelab-data"), have = new Set((await c.keys()).map(r => r.url));
  $("#offPacks").innerHTML = offPacks().map(p => {
    const n = p.urls.filter(u => have.has(offHref(u))).length, all = n === p.urls.length, busy = offBusy === p.id;
    const state = busy ? `Downloading… ${n} of ${p.urls.length}` : all ? "Saved on this device" : n ? `${n} of ${p.urls.length} saved` : "Not saved";
    return `<div class="offrow" data-id="${p.id}"><div><b>${p.name}</b><small>About ${offMB(p.urls.length * p.kb)} · ${state}</small></div>
      <div class="offbtns">${busy ? `<button class="ghost" data-off="stop">Stop</button>`
        : `${all ? "" : `<button class="ghost" data-off="get"${offBusy ? " disabled" : ""}>${n ? "Finish" : "Download"}</button>`}${n ? `<button class="ghost" data-off="del"${offBusy ? " disabled" : ""}>Delete</button>` : ""}`}</div></div>`;
  }).join("");
  let info = offMsg;
  try {
    const e = await navigator.storage.estimate();
    if (e && e.quota) info += (info ? " " : "") + `RangeLab uses ${offMB(e.usage / 1024)} on this device; this browser allows about ${offMB(e.quota / 1024)}.`;
  } catch (e) {}
  $("#offInfo").textContent = info;
}

async function offDownload(p) {
  offBusy = p.id; offStop = false; offMsg = "";
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
  const c = await caches.open("rangelab-data"), have = new Set((await c.keys()).map(r => r.url));
  const todo = [...(p.extra || []), ...p.urls.filter(u => !have.has(offHref(u)))];
  // re-recorded paragraphs get new file names: drop saved lesson audio the current list doesn't use
  if (p.id === "audio") { const keep = new Set(p.urls.map(offHref)); await Promise.all([...have].filter(u => /\/audio\/lessons\/[0-9a-f]+\.mp3$/.test(u) && !keep.has(u)).map(u => c.delete(u))); }   // extra: the list itself, refreshed
  let failed = 0, last = 0;
  renderOffline();
  const worker = async () => {
    while (todo.length && !offStop) {
      const u = todo.shift();
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error("HTTP " + r.status);
        await c.put(offHref(u), r);
      } catch (e) { failed++; }
      if (Date.now() - last > 400) { last = Date.now(); renderOffline(); }
    }
  };
  await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
  offBusy = "";
  if (failed) offMsg = `${failed} files didn’t download. Check the connection and tap Finish.`;
  renderOffline();
}

async function offDelete(p) {
  const c = await caches.open("rangelab-data");
  await Promise.all(p.urls.map(u => c.delete(offHref(u))));
  offMsg = ""; renderOffline();
}

$("#offPacks").addEventListener("click", e => {
  const b = e.target.closest("button[data-off]");
  if (!b) return;
  const p = offPacks().find(x => x.id === b.closest(".offrow").dataset.id);
  if (!p) return;
  if (b.dataset.off === "stop") offStop = true;
  else if (b.dataset.off === "get" && !offBusy) offDownload(p);
  else if (b.dataset.off === "del" && !offBusy) offDelete(p);
});
