"""Full-hand mode (#12): pack one flop's flop + turn strategies for the app.

Reads a TexasSolver result dumped with `set_dump_rounds 2` (simple tree, see solver/mkinput.js) and its
solver input (.in, for ranges, pot and stack), and writes app data as gzipped JSON:

  {"b": board, "spot", "pot", "stack", "exploit",
   "R": [IP weights, OOP weights]          preflop weight per hand class, only where it is not 1
   "H": [hand list, ...]                   each distinct list once, as one string of 4-char combos
   "n": {flop path: node}                  every flop decision ("" = root, "CHECK/BET 2.000000", ...)
   "t": {flop line: {turn card: {turn path: node}}}}   every turn decision after each flop line that
                                           reaches the turn (check-check, bet-call, ...)
  node = {"a": actions, "p": 0 IP / 1 OOP, "h": hand list index, "s": frequencies (0-100) flat hand by
          hand, "e": EV loss vs the hand's best action in 0.01bb, flat (-1 = unknown)}

The river is solved live in the browser from the ranges these strategies leave.
Usage: python pack.py <result.json> <solver input .in> <SPOT> <out.json.gz>"""
import gzip, json, os, re, sys

src, inp, spot, dst = sys.argv[1:5]
d = json.load(open(src))
MAX_DEPTH = 4
H = []
# spots solved in smaller chips (solver/mkinput.js SCALE): amounts are divided back to big blinds here
SCALE = {"SB_BB_L": 10}.get(spot, 1)


def lab(a):
    """'BET 13.000000' -> 'BET 1.300000' when the spot was solved in 0.1bb chips."""
    w, _, x = a.partition(" ")
    return f"{w} {float(x) / SCALE:.6f}" if x and SCALE != 1 else a


def node_rec(node):
    strat = node["strategy"]["strategy"]
    hands = list(strat)
    key = "".join(hands)
    if key not in H:
        H.append(key)
    o = {"a": [lab(a) for a in node["actions"]], "p": 0 if node.get("player") == 0 else 1, "h": H.index(key),
         "s": [round(x * 100) for c in hands for x in strat[c]]}
    ev = (node.get("evs") or {}).get("evs")
    if ev:
        e = []
        for c in hands:
            v = ev.get(c)
            # a loss above 250bb cannot happen at 100bb stacks: a numeric glitch on a hand that almost never gets here
            if not v or any(not isinstance(x, (int, float)) or x != x for x in v) or (max(v) - min(v)) / SCALE > 250:
                e += [-1] * len(node["actions"])
            else:
                best = max(v)
                e += [round((best - x) * 100 / SCALE) for x in v]
        o["e"] = e
    return o


def decisions(node, path, out):
    """Decision nodes of one street, keyed by path; stops at chance nodes (next street)."""
    if node.get("node_type") != "action_node":
        return
    if "strategy" in node and len(node["actions"]) > 1:
        out["/".join(path)] = node_rec(node)
    if len(path) >= MAX_DEPTH:
        return
    for a, ch in (node.get("childrens") or {}).items():
        if a not in ("FOLD", "CALL"):
            decisions(ch, path + [lab(a)], out)


turn = {}


def walk_flop(node, path):
    t = node.get("node_type")
    if t == "chance_node":
        cards = node.get("dealcards") or {}
        line = {}
        for card, child in cards.items():
            out = {}
            decisions(child, [], out)
            if out:
                line[card] = out
        if line:
            turn["/".join(path)] = line
        return
    if t != "action_node":
        return
    for a, ch in (node.get("childrens") or {}).items():
        if a != "FOLD":
            walk_flop(ch, path + [lab(a)])


flop = {}
decisions(d, [], flop)
walk_flop(d, [])


def parse_range(text):
    out = {}
    for tok in text.split(","):
        k, _, w = tok.strip().partition(":")
        if k and w and float(w) != 1:
            out[k] = float(w)
    return out


txt = open(inp).read()
rec = {"b": os.path.basename(src)[:-5], "spot": spot}
m = {k: re.search(rf"{k} (\S+)", txt) for k in ("set_pot", "set_effective_stack", "set_range_ip", "set_range_oop")}
rec["pot"] = float(m["set_pot"].group(1)) / SCALE
rec["stack"] = float(m["set_effective_stack"].group(1)) / SCALE
rec["R"] = [parse_range(m["set_range_ip"].group(1)), parse_range(m["set_range_oop"].group(1))]
log = src[:-5] + ".log"
rec["exploit"] = open(log).read().split()[-2] if os.path.exists(log) and open(log).read().strip() else None
rec.update({"H": H, "n": flop, "t": turn})
text = json.dumps(rec, separators=(",", ":"))
with gzip.open(dst, "wb", compresslevel=9) as f:
    f.write(text.encode())
lines = ", ".join(f"{(k or '(root)')}: {len(v)} cards" for k, v in turn.items())
print(f"{rec['b']} {spot}: flop nodes {len(flop)}, turn lines {len(turn)} ({lines}); json {len(text) / 1e6:.2f} MB, gz {os.path.getsize(dst) / 1e6:.2f} MB")
