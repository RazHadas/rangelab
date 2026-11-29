"""Assemble app/index.html from the source files in app/src.
Usage: python app/build.py
Optional: if app/src/post_data.js exists (solver output, see solver/), it is embedded too."""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(here, "src", f), encoding="utf-8").read()
core = src("core.js").split("if (typeof module")[0]
nash = src("nash_data.js")
post_path = os.path.join(here, "src", "post_data.js")
post = open(post_path, encoding="utf-8").read() if os.path.exists(post_path) else "const POST = [];\n"
html = src("shell.html").replace("/*CORE*/", core).replace("/*NASH*/", nash + post).replace("/*UI*/", src("ui.js"))
open(os.path.join(here, "index.html"), "w", encoding="utf-8", newline="\n").write(html)
print("Built app/index.html,", len(html) // 1024, "KB")
