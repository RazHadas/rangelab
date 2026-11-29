"""Turns raw TexasSolver results (solver/results/*.json) into the compact data file the app reads
(app/src/post_data.js). Works with both the simple and the full tree.
Usage: python process.py [results folder ...]   (default: results/)   then   python ../app/build.py
With several folders, a flop found in more than one uses the LAST folder that has it, so list the
simple-tree folder first and the full-tree folder after it:  python process.py results_simple_200 results_full"""
import json, glob, os, sys
here = os.path.dirname(os.path.abspath(__file__))


def pack(node):
    rec = {"a": node["actions"], "s": {c: [round(x * 100) for x in v] for c, v in node["strategy"]["strategy"].items()}}
    # EV of each action for each hand, in bb (only from the EV-export build, see solver/ev-build)
    ev = (node.get("evs") or {}).get("evs")
    if ev:
        rec["e"] = {c: [round(x, 2) if x == x else None for x in v] for c, v in ev.items() if c in rec["s"]}
    return rec


def read_flop(p):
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
    text = open(log).read().strip() if os.path.exists(log) else ""
    rec["exploit"] = text.split()[-2] if text else None
    return rec


dirs = sys.argv[1:] or [os.path.join(here, "results")]
flops = {}
for res_dir in dirs:
    for p in sorted(glob.glob(os.path.join(res_dir, "*.json"))):
        if os.path.getsize(p) == 0:
            continue
        rec = read_flop(p)
        flops[rec["b"]] = rec                   # later folders win
def compact(rec):
    """Smaller format, expanded again by expandPost() in app/src/ui.js:
    - each hand list (BTN range, BB range) is stored once per flop in "H", as one string of 4-char combos;
      a node points at it with "h"
    - "s": all frequencies flat, hand by hand (len(a) numbers per hand)
    - "e": EV as bb lost against the hand's best play, in 0.01bb (0 = best; -1 = unknown)"""
    lists = []

    def node(n):
        hands = list(n["s"])
        key = "".join(hands)
        if key not in lists:
            lists.append(key)
        out = {"a": n["a"], "h": lists.index(key), "s": [x for c in hands for x in n["s"][c]]}
        if "e" in n:
            e = []
            for c in hands:
                v = n["e"].get(c)
                if not v or any(x is None for x in v):
                    e += [-1] * len(n["a"])
                else:
                    best = max(v)
                    e += [round((best - x) * 100) for x in v]
            out["e"] = e
        return out

    r = {"b": rec["b"], "exploit": rec["exploit"], "ip": node(rec["ip"]),
         "vsBet": {k: node(v) for k, v in rec["vsBet"].items()}}
    if rec.get("vsRaise"):
        r["vsRaise"] = {k: node(v) for k, v in rec["vsRaise"].items()}
    r["H"] = lists
    return r


expanded = [flops[k] for k in sorted(flops)]
out = [compact(r) for r in expanded]
dst = os.path.join(here, "..", "app", "src", "post_data.js")
open(dst, "w", newline="\n").write("const POST = " + json.dumps(out, separators=(",", ":")) + ";\n")
full = sum(1 for r in expanded if r.get("vsRaise"))
ev = sum(1 for r in expanded if "e" in r["ip"])
print(f"{len(out)} flops ({full} full tree, {ev} with EVs) -> {os.path.relpath(dst, here)} {os.path.getsize(dst) // 1024} KB")
