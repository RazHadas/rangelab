"""Solve a 6-max preflop game with GTOpen (Apache-2.0) and save the spots RangeLab trains (#8, #9).

Talks to a running GTOpen server (crates/server, default http://127.0.0.1:3737):
  1. POST /api/preflop/estimate and /api/preflop/spot with a PreflopConfig
  2. POST /api/preflop/solve, poll GET /api/preflop/status until it stops
  3. walk the tree with POST /api/preflop/node and keep every node with at most two raises (--walk-raises),
     one limp and one flat call before it (opens, facing an open, facing a 3-bet, SB limp lines)
Writes <out>/<name>.json: {config, status, nodes: [{path, line, actor, actions, strategy: {class: [freq]}, reach}]}

Usage: python crawl.py <name> <out dir> [--rake 5 --cap 3] [--open 2.5] [--no-limp] [--iterations 2000]
                       [--realization balanced] [--server http://127.0.0.1:3737] [--max-nodes 600]"""
import argparse, json, os, sys, time, urllib.request, urllib.error

RANKS = "23456789TJQKA"


def class_label(idx):
    """GTOpen's 169-class order (crates/solver/src/preflop/equity.rs class_parts)."""
    r, c = divmod(idx, 13)
    if r == c:
        return RANKS[r] * 2
    if r > c:
        return RANKS[r] + RANKS[c] + "s"
    return RANKS[c] + RANKS[r] + "o"


LABELS = [class_label(i) for i in range(169)]

ap = argparse.ArgumentParser()
ap.add_argument("name"); ap.add_argument("out")
ap.add_argument("--server", default="http://127.0.0.1:3737")
ap.add_argument("--rake", type=float, default=0.0); ap.add_argument("--cap", type=float, default=0.0)
ap.add_argument("--open", type=float, default=2.5)
ap.add_argument("--stack", type=float, default=100.0, help="starting stack in bb")
ap.add_argument("--no-limp", action="store_true")
ap.add_argument("--players", default="UTG,HJ,CO,BTN,SB,BB", help="seats, e.g. SB,BB for the blind battle alone")
ap.add_argument("--max-raises", type=int, default=4)
ap.add_argument("--no-allin", action="store_true", help="no extra all-in option at every decision")
ap.add_argument("--iterations", type=int, default=2000)
ap.add_argument("--target-gap", type=float, default=None)
ap.add_argument("--realization", default="balanced")
ap.add_argument("--max-nodes", type=int, default=600)
ap.add_argument("--walk-raises", type=int, default=2, help="keep nodes with up to this many raises (3 adds the 3-bettor facing a 4-bet)")
ap.add_argument("--timeout-min", type=float, default=300)
ap.add_argument("--attach", action="store_true", help="don't build or start a solve: wait for the running one, then crawl")
args = ap.parse_args()


def call(method, path, body=None, timeout=600):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(args.server + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:2000]}")


config = {
    "positions": args.players.split(","),
    "stack": args.stack,
    "posts": [0] * (len(args.players.split(",")) - 2) + [0.5, 1],
    "limp": not args.no_limp,
    "open_raises": [args.open],
    "raise_mults": [3.0],          # 3-bet to 3x in position
    "raise_mults_oop": [4.0],      # 3-bet to 4x out of position (blinds)
    "fourbet_mults": [2.3],
    "max_raises": args.max_raises,
    "add_allin": not args.no_allin,
    "rake_pct": args.rake,
    "rake_cap": args.cap,
    "realization": args.realization,
}
t0 = time.time()
est = call("POST", "/api/preflop/estimate", config)
print("estimate:", json.dumps(est)[:400], flush=True)
if not args.attach:
    built = call("POST", "/api/preflop/spot", config)
    print("built:", json.dumps(built)[:400], flush=True)
    solve = {"iterations": args.iterations}
    if args.target_gap is not None:
        solve["target_gap"] = args.target_gap
    print("solve:", call("POST", "/api/preflop/solve", solve), flush=True)
last = None
while True:
    st = call("GET", "/api/preflop/status")
    brief = {k: st.get(k) for k in ("state", "iteration", "gap_total", "stop_reason") if k in st}
    if brief != last:
        print(f"[{(time.time() - t0) / 60:5.1f} min] {brief}", flush=True)
        last = brief
    if st.get("state") not in ("running", "building"):
        break
    if time.time() - t0 > args.timeout_min * 60:
        call("POST", "/api/preflop/stop", {})
        time.sleep(5)
        st = call("GET", "/api/preflop/status")
        break
    time.sleep(15)


def summary(step):
    a = step["actions"][step["chosen"]] if step.get("chosen") is not None else None
    return f'{step.get("actor_pos")}:{a["kind"]}{"" if a is None else (" " + str(a.get("to")))}' if a else ""


nodes, queue, seen = [], [[]], 0
while queue and len(nodes) < args.max_nodes:
    path = queue.pop(0)
    v = call("POST", "/api/preflop/node", {"path": path})
    if v.get("kind") != "action" or not v.get("strategy"):
        continue
    kinds = [h["actions"][h["chosen"]]["kind"] for h in v["history"] if h.get("chosen") is not None]
    raises = sum(k in ("raise", "jam") for k in kinds)
    limps = sum(1 for i, k in enumerate(kinds) if k == "call" and not any(x in ("raise", "jam") for x in kinds[:i]))
    calls = sum(1 for i, k in enumerate(kinds) if k == "call" and any(x in ("raise", "jam") for x in kinds[:i]))
    if raises > args.walk_raises or limps > 1 or calls > 1:
        continue
    if raises > 2 and (limps or calls):                 # beyond two raises only raise-or-fold lines (4-bet pots)
        continue
    na = len(v["actions"])
    strat = v["strategy"]
    reach = v.get("reach") or [1.0] * 169
    nodes.append({
        "path": path,
        "line": [summary(h) for h in v["history"] if h.get("chosen") is not None],
        "actor": v["actor_pos"],
        "pot": v["pot"],
        "invested": v["invested"],
        "actions": [{"label": a["label"], "kind": a["kind"], "to": a["to"], "freq": round(a["freq"], 4)} for a in v["actions"]],
        "strategy": {LABELS[c]: [round(strat[a * 169 + c], 4) for a in range(na)] for c in range(169) if reach[c] > 0.001},
        "reach": {LABELS[c]: round(reach[c], 4) for c in range(169) if reach[c] > 0.001},
        "low_reach": v.get("low_reach", False),
    })
    for i, a in enumerate(v["actions"]):
        queue.append(path + [i])

os.makedirs(args.out, exist_ok=True)
dst = os.path.join(args.out, args.name + ".json")
json.dump({"config": config, "status": st, "estimate": est, "seconds": round(time.time() - t0),
           "nodes": nodes}, open(dst, "w"), separators=(",", ":"))
print(f"{len(nodes)} nodes -> {dst} ({os.path.getsize(dst) // 1024} KB) in {(time.time() - t0) / 60:.1f} min")
