// Offline support. The app is one HTML file plus icons, so cache them on install.
// Pages: network first (so a new build shows up as soon as you're online), cache as fallback.
// Fonts (hosted with the app) and icons: cache first.
// Flop data (post/, fh/) goes into a second cache, DATA, that a new version leaves alone, so flops saved for
// offline play (the "Play offline" downloads on the Progress tab) survive updates.
const CACHE = "rangelab-v6", DATA = "rangelab-data";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./fonts/barlow-400.woff2", "./fonts/barlow-500.woff2", "./fonts/barlow-600.woff2", "./fonts/barlow-700.woff2",
  "./fonts/barlow-condensed-600.woff2", "./fonts/barlow-condensed-700.woff2",
  "./river/worker.js", "./river/river_solver.js", "./river/river_solver.wasm"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function ranged(res, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || "");
  if (!m) return res;
  const buf = await res.arrayBuffer(), len = buf.byteLength;
  let start = m[1] === "" ? Math.max(0, len - +m[2]) : +m[1], end = m[1] !== "" && m[2] !== "" ? Math.min(+m[2], len - 1) : len - 1;
  if (start >= len || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${len}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    "Content-Type": res.headers.get("Content-Type") || "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${len}`,
    "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
}
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const here = p => url.origin === location.origin && url.pathname.startsWith(new URL(p, location).pathname);
  // the static /videos/ pages are separate documents: leave them to the network, never cache them as the app shell
  if (here("./videos/")) return;
  // the same for the static topic pages (/preflop-charts/, /pot-odds-chart/, ...) and robots/sitemap/llms files: only the
  // app itself ("./" or "./index.html") is the shell; any other page must not be cached as (or answered with) index.html
  const root = new URL("./", location).pathname;
  if (url.origin === location.origin && (req.mode === "navigate" || /\.(html|txt|xml)$/.test(url.pathname))
      && url.pathname !== root && url.pathname !== root + "index.html") return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith(".html");
  const isData = here("./post/") || here("./fh/") || here("./audio/");
  // the full-hand list and the river solver: network first too, so new data and builds show up
  if (url.pathname.endsWith("/fh/index.json") || url.pathname.endsWith("/audio/lessons/index.json") || here("./river/")) {
    e.respondWith(fetch(req)
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(isData ? DATA : CACHE).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req)));
    return;
  }
  if (isPage) {
    e.respondWith(fetch(req)
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); } return res; })
      .catch(() => caches.match("./index.html")));
    return;
  }
  if (url.origin !== location.origin) return;
  // lesson audio: the player asks for byte ranges, and Safari plays only a real 206 answer, so a saved file is cut to
  // the range asked for. Files not saved go to the network untouched (the "Lesson audio" pack is what saves them).
  if (here("./audio/") && url.pathname.endsWith(".mp3")) {
    e.respondWith(caches.match(req).then(hit => (hit ? ranged(hit, req.headers.get("range")) : fetch(req))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(isData ? DATA : CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
