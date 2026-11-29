"""Assemble app/index.html from the source files in app/src.
Usage: python app/build.py
Optional: app/src/post_index.js (list of solved flops, see solver/process.py) is embedded when present."""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(here, "src", f), encoding="utf-8").read()
core = src("core.js").split("if (typeof module")[0]
nash = src("nash_data.js")
# postflop: only the index is embedded; the flops themselves are app/post/<SPOT>/<board>.json
post_path = os.path.join(here, "src", "post_index.js")
post = open(post_path, encoding="utf-8").read() if os.path.exists(post_path) else "const POST_INDEX = [];\n"
html = src("shell.html").replace("/*CORE*/", core).replace("/*NASH*/", nash + post).replace("/*UI*/", src("ui.js"))
open(os.path.join(here, "index.html"), "w", encoding="utf-8", newline="\n").write(html)
print("Built app/index.html,", len(html) // 1024, "KB")
