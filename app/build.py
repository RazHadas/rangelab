"""Assemble app/index.html from the source files in app/src.
Usage: python app/build.py   (RANGELAB_NOW=2027-02-01T00:00:00+02:00 fakes the clock for the video pages)
Optional, embedded when present: app/src/post_index.js (list of solved flops, see solver/process.py) and
app/src/preflop_data.js (GTOpen preflop solve, see solver/preflop)."""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(here, "src", f), encoding="utf-8").read()
core = src("core.js").split("if (typeof module")[0]
nash = src("nash_data.js")
# postflop: only the index is embedded; the flops themselves are app/post/<SPOT>/<board>.json
post_path = os.path.join(here, "src", "post_index.js")
post = open(post_path, encoding="utf-8").read() if os.path.exists(post_path) else "const POST_INDEX = [];\n"
pre_path = os.path.join(here, "src", "preflop_data.js")
pre = open(pre_path, encoding="utf-8").read() if os.path.exists(pre_path) else ""
# optional second preflop solve without rake (PREFLOP_NORAKE), offered as an option in the preflop drills
norake_path = os.path.join(here, "src", "preflop_norake.js")
pre += open(norake_path, encoding="utf-8").read() if os.path.exists(norake_path) else ""
# example hands (hands/freeze.js -> app/src/hands_data.js); none yet -> an empty list
hands_path = os.path.join(here, "src", "hands_data.js")
pre += open(hands_path, encoding="utf-8").read() if os.path.exists(hands_path) else "const HANDS = [];\n"
html = src("shell.html").replace("<!--ANALYTICS-->", src("analytics_head.html")).replace("/*CORE*/", core).replace("/*NASH*/", nash + post + pre).replace("/*UI*/", src("path_logic.js").split("if (typeof module")[0] + src("ui.js") + src("hand.js") + src("learn.js") + src("learn_more.js") + src("replay.js") + src("drills.js") + src("path.js") + src("offline.js") + src("sync.js").split("if (typeof module")[0] + src("listen.js").split("if (typeof module")[0])
# one site address for canonical / Open Graph / JSON-LD (build_seo.SITE_URL; docs/seo/domain-switch.md)
import sys
sys.path.insert(0, here)
from build_seo import SITE_URL
html = html.replace("{{SITE_URL}}", SITE_URL)
# the word list's section headings are a JS template `<h3>${t}</h3>`; crawlers that scan the raw HTML read it as an
# empty-looking heading. The escape backslash-x33 is "3" inside a template literal, so the page renders the same <h3>.
html = html.replace("`<h3>${t}</h3>`", "`<h\\x33>${t}</h\\x33>`")
open(os.path.join(here, "index.html"), "w", encoding="utf-8", newline="\n").write(html)
print("Built app/index.html,", len(html) // 1024, "KB")

# static video-lesson pages (app/videos/, committed) and the sitemap; skipped when the local-only content folder is missing; only lessons whose publish time has passed
import build_videos
build_videos.build(os.path.join(here, "sitemap.xml"))

# static topic pages (charts, pot odds, outs, glossary...) from the app's own data, plus robots.txt, llms.txt and the
# topic entries in the sitemap; see build_seo.py
import build_seo
build_seo.build(os.path.join(here, "sitemap.xml"))
