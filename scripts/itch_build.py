"""Builds the itch.io upload: dist/rangelab-itch.zip, the app with the flop files packed into shards.

itch.io's HTML5 player limits the number of files in an upload (500-1000), and the site's app/post/ holds one
file per solved flop (2,000+). This packs them POST_SHARD per file (post/shard-<n>.json, same order as
POST_INDEX) and tells the app so (window.POST_SHARD). Left out: the full-hand data (fh/, too big; the
learning path skips that stage there), the video pages and build scripts.
Usage: python app/build.py && python scripts/itch_build.py"""
import json, os, re, shutil, zipfile

here = os.path.dirname(os.path.abspath(__file__))
app = os.path.join(here, "..", "app")
out = os.path.join(here, "..", "dist", "itch")
POST_SHARD = 8

shutil.rmtree(out, ignore_errors=True)
os.makedirs(os.path.join(out, "post"))
skip_dirs = {"post", "fh", "videos", "content", "src", "__pycache__", "river", "audio"}   # audio: lesson audio stays on the website (Listen hides without it)
for name in os.listdir(app):
    src = os.path.join(app, name)
    if os.path.isdir(src):
        if name not in skip_dirs:
            shutil.copytree(src, os.path.join(out, name))
    elif not name.endswith(".py") and name not in ("README.md", "sitemap.xml"):
        shutil.copy(src, out)

# the flop list in the same order the app numbers it (POST_INDEX in app/src/post_index.js)
idx_js = open(os.path.join(app, "src", "post_index.js"), encoding="utf-8").read()
index = json.loads(idx_js[idx_js.index("["):idx_js.rindex("]") + 1])
for n in range(0, len(index), POST_SHARD):
    chunk = [json.load(open(os.path.join(app, "post", x["s"], x["b"] + ".json"), encoding="utf-8")) for x in index[n:n + POST_SHARD]]
    with open(os.path.join(out, "post", f"shard-{n // POST_SHARD}.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(chunk, f, separators=(",", ":"))

# tell the app about the shards, and drop the service worker (itch serves the game from its own CDN in an iframe)
page = os.path.join(out, "index.html")
html = open(page, encoding="utf-8").read()
html = html.replace("<head>", f"<head>\n<script>window.POST_SHARD = {POST_SHARD};</script>", 1)
# Google sign-in only works on rlpoker.org (authorized domain, API key limited to it): hide the account button and card
html = html.replace("</head>", "<style>.acct,#syncCard{display:none!important}</style>\n</head>", 1)
html = re.sub(r"navigator\.serviceWorker\.register\([^)]*\)", "Promise.resolve()", html)
open(page, "w", encoding="utf-8", newline="\n").write(html)

files = [os.path.join(d, f) for d, _, fs in os.walk(out) for f in fs]
size = sum(os.path.getsize(f) for f in files)
zpath = os.path.join(here, "..", "dist", "rangelab-itch.zip")
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f, os.path.relpath(f, out))
print(f"{len(files)} files, {size // 1024 // 1024} MB unpacked, zip {os.path.getsize(zpath) // 1024 // 1024} MB -> dist/rangelab-itch.zip")
