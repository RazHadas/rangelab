"""Turn pilot (#12): measure what precomputed turn strategies would cost.

Reads a TexasSolver result dumped with `set_dump_rounds 2` (flop + turn) and extracts, for every flop line
that reaches the turn (check-check, bet-call, check-raise-call, ...), every turn card's decision nodes
(up to four actions deep). Packs them like app/post (shared hand lists, flat frequencies, EV as loss in
0.01bb) and prints node counts and sizes per flop line, so we can decide which lines to keep.

Usage: python turn_pack.py <result.json> [<out.json>]"""
import json, os, sys, gzip

src = sys.argv[1]
dst = sys.argv[2] if len(sys.argv) > 2 else src[:-5] + ".turn.json"
d = json.load(open(src))
MAX_DEPTH = 4


def pack(node):
    rec = {"a": node["actions"], "p": 0 if node.get("player") == 0 else 1,
           "s": {c: [round(x * 100) for x in v] for c, v in node["strategy"]["strategy"].items()}}
    ev = (node.get("evs") or {}).get("evs")
    if ev:
        rec["e"] = {c: v for c, v in ev.items() if c in rec["s"]}
    return rec


def turn_nodes(node, path, out):
    if node.get("node_type") != "action_node":
        return
    if "strategy" in node and len(node["actions"]) > 1:
        out["/".join(path)] = pack(node)
    if len(path) >= MAX_DEPTH:
        return
    for a, ch in (node.get("childrens") or {}).items():
        if a not in ("FOLD", "CALL"):
            turn_nodes(ch, path + [a], out)


lines = {}   # flop line -> {turn card -> {turn path -> node}}


def walk_flop(node, path):
    t = node.get("node_type")
    if t == "chance_node":
        cards = node.get("dealcards") or {}
        if cards:
            lines["/".join(path)] = {}
            for card, child in cards.items():
                out = {}
                turn_nodes(child, [], out)
                if out:
                    lines["/".join(path)][card] = out
        return
    if t != "action_node":
        return
    for a, ch in (node.get("childrens") or {}).items():
        if a != "FOLD":
            walk_flop(ch, path + [a])


walk_flop(d, [])

# compact, exactly like solver/process.py does for flops
hand_lists = []


def compact(n):
    hands = list(n["s"])
    key = "".join(hands)
    if key not in hand_lists:
        hand_lists.append(key)
    o = {"a": n["a"], "p": n["p"], "h": hand_lists.index(key), "s": [x for c in hands for x in n["s"][c]]}
    if "e" in n:
        e = []
        for c in hands:
            v = n["e"].get(c)
            if not v or any(not isinstance(x, (int, float)) or x != x for x in v):
                e += [-1] * len(n["a"])
            else:
                best = max(v)
                e += [round((best - x) * 100) for x in v]
        o["e"] = e
    return o


packed = {line: {card: {p: compact(n) for p, n in nodes.items()} for card, nodes in cards.items()} for line, cards in lines.items()}
out = {"b": os.path.basename(src)[:-5], "H": hand_lists, "t": packed}
text = json.dumps(out, separators=(",", ":"))
open(dst, "w").write(text)

raw = os.path.getsize(src)
print(f"raw dump: {raw / 1e6:.1f} MB | compact: {len(text) / 1e6:.2f} MB | gzip: {len(gzip.compress(text.encode())) / 1e6:.2f} MB | hand lists: {len(hand_lists)}")
for line, cards in sorted(packed.items(), key=lambda kv: -len(json.dumps(kv[1]))):
    size = len(json.dumps(cards, separators=(",", ":")))
    n_nodes = sum(len(v) for v in cards.values())
    print(f"  line {line or '(root)':45} turn cards {len(cards):2}  nodes {n_nodes:4}  compact {size / 1e6:.2f} MB")
