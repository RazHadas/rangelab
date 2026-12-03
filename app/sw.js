// Offline support. The app is one HTML file plus icons, so cache them on install.
// Pages: network first (so a new build shows up as soon as you're online), cache as fallback.
// Fonts (hosted with the app) and icons: cache first.
const CACHE = "rangelab-v4";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./fonts/barlow-400.woff2", "./fonts/barlow-500.woff2", "./fonts/barlow-600.woff2", "./fonts/barlow-700.woff2",
  "./fonts/barlow-condensed-600.woff2", "./fonts/barlow-condensed-700.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // the static /videos/ pages are separate documents: leave them to the network, never cache them as the app shell
  if (url.origin === location.origin && url.pathname.startsWith(new URL("./videos/", location).pathname)) return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith(".html");
  // the full-hand list and the river solver: network first too, so new data and builds show up
  if (url.origin === location.origin && (url.pathname.endsWith("/fh/index.json") || url.pathname.includes("/river/"))) {
    e.respondWith(fetch(req)
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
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
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
