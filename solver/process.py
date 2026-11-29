"""Turns raw TexasSolver results into the compact data file the app reads (app/src/post_data.js).

Usage: python process.py [folder[:SPOT] ...]   (default: results/, spot BTN_BB)   then   python ../app/build.py
  SPOT names the preflop line the folder was solved for (see SPOTS in solver/mkinput.js), e.g.
  python process.py results_simple_200 results_full results_sb:SB_BB results_3bet:BTN_BB_3B
With several folders for the same spot, a flop found in more than one uses the LAST folder, so list
simple-tree folders before full-tree ones.

Every flop decision node with at least two actions is kept, up to four actions deep, keyed by its
path from the root ("CHECK/BET 2.000000/RAISE 7.000000"); the out-of-position player acts first."""
import json, glob, os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
MAX_DEPTH = 4


def parse_range(text):
    """'AA,KQs:0.5' -> {'AA': 1.0, 'KQs': 0.5}"""
    out = {}
    for tok in text.split(","):
        tok = tok.strip()
        if not tok:
            continue
        k, _, w = tok.partition(":")
        out[k] = float(w) if w else 1.0
    return out


def combo_class(c):
    r = "23456789TJQKA"
    a, b = c[0], c[2]
    if a == b:
        return a + b
    hi, lo = (a, b) if r.index(a) > r.index(b) else (b, a)
    return hi + lo + ("s" if c[1] == c[3] else "o")


def pack(node):
    rec = {"a": node["actions"], "p": 0 if node.get("player") == 0 else 1,
           "s": {c: [round(x * 100) for x in v] for c, v in node["strategy"]["strategy"].items()}}
    ev = (node.get("evs") or {}).get("evs")       # only from the EV-export build (solver/ev-build)
    if ev:
        rec["e"] = {c: [round(x, 2) if x == x else None for x in v] for c, v in ev.items() if c in rec["s"]}
    return rec


def walk(node, path, out):
    if node.get("node_type") != "action_node":
        return
    if "strategy" in node and len(node["actions"]) > 1:
        out["/".join(path)] = pack(node)
    if len(path) >= MAX_DEPTH:
        return
    for a, child in (node.get("childrens") or {}).items():
        if a not in ("FOLD", "CALL"):             # a call or fold ends the flop betting
            walk(child, path + [a], out)


def read_flop(p, spot):
    d = json.load(open(p))
    nodes = {}
    walk(d, [], nodes)
    rec = {"b": os.path.basename(p)[:-5], "spot": spot, "n": nodes}
    inp = p[:-5] + ".in"
    if os.path.exists(inp):                        # preflop weights of each range, from the solver input
        txt = open(inp).read()
        m_ip, m_oop = re.search(r"set_range_ip (\S+)", txt), re.search(r"set_range_oop (\S+)", txt)
        rec["w"] = [parse_range(m_ip.group(1)) if m_ip else {}, parse_range(m_oop.group(1)) if m_oop else {}]
        m_pot, m_st = re.search(r"set_pot (\S+)", txt), re.search(r"set_effective_stack (\S+)", txt)
        if m_pot: rec["pot"] = float(m_pot.group(1))
        if m_st: rec["stack"] = float(m_st.group(1))
    log = p[:-5] + ".log"
    text = open(log).read().strip() if os.path.exists(log) else ""
    rec["exploit"] = text.split()[-2] if text else None
    return rec


def compact(rec):
    """Smaller format, expanded again by expandPost() in app/src/ui.js:
    "H": each distinct hand list once, as one string of 4-char combos; nodes point at it with "h".
    "R": preflop weight of each hand class in the IP and OOP range, only where it is not 1.
    "s": frequencies flat, hand by hand. "e": EV as bb lost against the hand's best play, in 0.01bb
    (0 = best; -1 = unknown)."""
    lists = []
    for path, n in rec["n"].items():
        key = "".join(n["s"])
        if key not in lists:
            lists.append(key)
    out_nodes = {}
    for path, n in rec["n"].items():
        hands = list(n["s"])
        o = {"a": n["a"], "p": n["p"], "h": lists.index("".join(hands)), "s": [x for c in hands for x in n["s"][c]]}
        if "e" in n:
            e = []
            for c in hands:
                v = n["e"].get(c)
                if not v or any(x is None for x in v):
                    e += [-1] * len(n["a"])
                else:
                    best = max(v)
                    e += [round((best - x) * 100) for x in v]
            o["e"] = e
        out_nodes[path] = o
    r = {"b": rec["b"], "spot": rec["spot"], "exploit": rec["exploit"], "n": out_nodes, "H": lists}
    for k in ("pot", "stack"):
        if k in rec: r[k] = rec[k]
    if rec.get("w"):
        r["R"] = [{k: v for k, v in w.items() if v != 1} for w in rec["w"]]
    return r


args = sys.argv[1:] or [os.path.join(here, "results")]
flops = {}
for arg in args:
    m = re.match(r"^(.*):([A-Z0-9_]+)$", arg)     # "folder:SPOT" (a Windows drive "C:\..." doesn't match)
    folder, spot = (m.group(1), m.group(2)) if m else (arg, "BTN_BB")
    for p in sorted(glob.glob(os.path.join(folder, "*.json"))):
        if os.path.getsize(p) == 0:
            continue
        rec = read_flop(p, spot)
        if rec["n"]:
            flops[(spot, rec["b"])] = rec          # later folders win
expanded = [flops[k] for k in sorted(flops)]
out = [compact(r) for r in expanded]
dst = os.path.join(here, "..", "app", "src", "post_data.js")
open(dst, "w", newline="\n").write("const POST = " + json.dumps(out, separators=(",", ":")) + ";\n")
by_spot = {}
for r in expanded:
    s = by_spot.setdefault(r["spot"], [0, 0, 0])
    s[0] += 1
    s[1] += any("RAISE" in k for k in r["n"])
    s[2] += any("e" in n for n in r["n"].values())
print(f"{len(out)} flops -> {os.path.relpath(dst, here)} {os.path.getsize(dst) // 1024} KB")
for s, (n, full, ev) in sorted(by_spot.items()):
    print(f"  {s}: {n} flops, {full} with raises (full tree), {ev} with EVs")
