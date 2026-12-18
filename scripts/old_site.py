"""The old address (razhadas.github.io/rangelab) after the move to rlpoker.org: one small page per old page that sends the
visitor to the same path on the new site, plus a service worker that removes the old installed app.

The app page hands over the progress saved in this browser (localStorage "rangelab.v1"), because the new address
can't read the old one's storage: it goes in the URL fragment (#move=..., never sent to any server), and the inline
script at the top of app/src/shell.html stores it on rlpoker.org.

Usage: python scripts/old_site.py SITE_DIR OUT_DIR   (pages.yml runs it on the built site)
"""
import os
import shutil
import sys

NEW = "https://rlpoker.org"
STUB = r"""<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>RangeLab עברה ל-rlpoker.org</title>
<link rel="canonical" href="{url}"><meta name="robots" content="noindex,follow">
<meta http-equiv="refresh" content="3;url={url}">
<script>
(function () {{
  var path = location.pathname.replace(/^\/rangelab/, "") || "/", to = "{new}" + path + location.search, h = location.hash;
  try {{
    var s = localStorage.getItem("rangelab.v1");
    if (s && (path === "/" || path === "/index.html")) {{ to += "#move=" + encodeURIComponent(btoa(unescape(encodeURIComponent(s)))) + (h ? "&to=" + encodeURIComponent(h) : ""); h = ""; }}
  }} catch (e) {{}}
  location.replace(to + h);
}})();
</script></head>
<body style="font:18px system-ui;max-width:560px;margin:60px auto;padding:0 16px">
<h1>RangeLab עברה לכתובת חדשה</h1><p>אפליקציית האימון החינמית לפוקר נמצאת עכשיו ב-<a href="{url}">rlpoker.org</a>. ההתקדמות נשמרת ועוברת איתך.</p></body></html>
"""
SW = """// The app moved to rlpoker.org: remove this old installed copy and its caches, then reload into the redirect page.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
})()));
"""


def main(src, out):
    shutil.rmtree(out, ignore_errors=True)
    n = 0
    for root, _, files in os.walk(src):
        for f in files:
            if not f.endswith(".html"):
                continue
            rel = os.path.relpath(os.path.join(root, f), src).replace(os.sep, "/")
            path = "/" + (rel[:-len("index.html")] if rel.endswith("index.html") else rel)
            dst = os.path.join(out, *rel.split("/"))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            open(dst, "w", encoding="utf-8", newline="\n").write(STUB.format(url=NEW + path, new=NEW))
            n += 1
    open(os.path.join(out, "404.html"), "w", encoding="utf-8", newline="\n").write(STUB.format(url=NEW + "/", new=NEW))
    open(os.path.join(out, "sw.js"), "w", encoding="utf-8", newline="\n").write(SW)
    print(f"{n} redirect pages")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
