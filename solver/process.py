"""Turns raw TexasSolver results (solver/results/*.json) into the compact data file the app reads
(app/src/post_data.js). Works with both the simple and the full tree.
Usage: python process.py [results folder, default results/]   then   python ../app/build.py"""
import json, glob, os, sys
here = os.path.dirname(os.path.abspath(__file__))
out = []
def pack(node):
    rec = {"a": node["actions"], "s": {c: [round(x * 100) for x in v] for c, v in node["strategy"]["strategy"].items()}}
    # EV of each action for each hand, in bb (only from the EV-export build, see solver/ev-build)
    ev = (node.get("evs") or {}).get("evs")
    if ev:
        rec["e"] = {c: [round(x, 2) if x == x else None for x in v] for c, v in ev.items() if c in rec["s"]}
    return rec
res_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "results")
for p in sorted(glob.glob(os.path.join(res_dir, "*.json"))):
    if os.path.getsize(p) == 0: continue
    d = json.load(open(p))
    ipn = d["childrens"]["CHECK"]              # BB checks, BTN to act
    rec = {"b": os.path.basename(p)[:-5], "ip": pack(ipn), "vsBet": {}}
    for a, child in (ipn.get("childrens") or {}).items():
        if a.startswith("BET") and "strategy" in child:
            rec["vsBet"][a] = pack(child)       # BB facing each bet size (call / fold / raise)
            if "childrens" in child:            # full tree: BTN facing BB's check-raise
                for a2, c2 in child["childrens"].items():
                    if a2.startswith("RAISE") and "strategy" in c2:
                        rec.setdefault("vsRaise", {})[a + "|" + a2] = pack(c2)
    log = p[:-5] + ".log"
    rec["exploit"] = open(log).read().split()[-2] if os.path.exists(log) and open(log).read().strip() else None
    out.append(rec)
dst = os.path.join(here, "..", "app", "src", "post_data.js")
open(dst, "w", newline="\n").write("const POST = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(len(out), "flops ->", os.path.relpath(dst, here), os.path.getsize(dst) // 1024, "KB")
