"""Tell Bing, Yandex and other IndexNow search engines that the pages in sitemap.xml changed (https://www.indexnow.org).
The key is public by design: it only proves we control the site, because it is served at https://rlpoker.org/indexnow-key.txt.
Run after a deploy: python scripts/indexnow.py"""
import json, pathlib, re, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = "rlpoker.org"
key = (ROOT / "app" / "indexnow-key.txt").read_text().strip()
urls = re.findall(r"<loc>([^<]+)</loc>", (ROOT / "app" / "sitemap.xml").read_text(encoding="utf-8"))
body = json.dumps({"host": HOST, "key": key, "keyLocation": f"https://{HOST}/indexnow-key.txt", "urlList": urls}).encode()
req = urllib.request.Request("https://api.indexnow.org/indexnow", body, {"Content-Type": "application/json; charset=utf-8"})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print(f"IndexNow: {r.status} for {len(urls)} URLs")
except urllib.error.HTTPError as e:
    print(f"IndexNow: HTTP {e.code} {e.read()[:200]!r}")
    sys.exit(0 if e.code in (200, 202) else 1)
