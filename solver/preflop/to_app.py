"""Turns a GTOpen crawl (crawl.py output) into app/src/preflop_data.js for RangeLab (#8, #9).

Extracts:
  rfi[pos]       first in (everyone before folded): {hand: [raise, limp, fold]} as percentages
                 (jam counts as raise; limp only exists where the solver limps, i.e. mostly the SB)
  vs3[OPENER_vs_3BETTOR]  the opener facing a 3-bet: {hand: [fourbet, call, fold]}
  vs4[3BETTOR_vs_OPENER]  the 3-bettor facing the opener's 4-bet: {hand: [fivebet, call, fold]} (needs --walk-raises 3)
  vs[HERO_vs_OPENER]  facing a single open (everyone between folded): {hand: [threebet, call, fold]}
                 plus the 3-bet size, for every hero/opener pair the crawl reached
Hands the actor never holds at that node (reach 0) are left out; the app treats them as fold.
Usage: python to_app.py <crawl.json> [<crawl.json> ...] [-o out.js]   (default ../../app/src/preflop_data.js)
With several crawls, later ones override the tables they contain: e.g. a 6-max solve without limps first,
then a heads-up SB-vs-BB solve with limps, which then supplies the SB's raise / limp / fold table (#9)."""
import json, os, sys

here = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]
dst = os.path.join(here, "..", "..", "app", "src", "preflop_data.js")
if "-o" in argv:
    i = argv.index("-o"); dst = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
crawls = [json.load(open(f)) for f in argv]


def parse_line(line):
    """['UTG:fold', 'HJ:raise 2.5'] -> [(seat, kind, to)]"""
    out = []
    for step in line:
        seat, act = step.split(":", 1)
        parts = act.split()
        out.append((seat, parts[0], float(parts[1]) if len(parts) > 1 and parts[1] != "None" else 0.0))
    return out


def pct(x):
    return round(x * 100)


rfi, vs, vs3, vs4, limp = {}, {}, {}, {}, {}
for d in crawls:
  for n in d["nodes"]:
      line = parse_line(n["line"])
      kinds = [k for _, k, _ in line]
      actor = n["actor"]
      acts = n["actions"]
      idx = {k: [i for i, a in enumerate(acts) if a["kind"] == k] for k in ("fold", "call", "check", "raise", "jam")}

      def share(hand_freqs, kinds_wanted):
          return sum(hand_freqs[i] for k in kinds_wanted for i in idx[k])

      if all(k == "fold" for k in kinds) and actor != "BB":
          # first in: raise (incl. jam) / limp / fold
          rfi[actor] = {
              "hands": {h: [pct(share(f, ("raise", "jam"))), pct(share(f, ("call",))), pct(share(f, ("fold",)))]
                        for h, f in n["strategy"].items()},
              "open": next((a["to"] for a in acts if a["kind"] == "raise"), None),
              "freq": {"raise": round(sum(a["freq"] for a in acts if a["kind"] in ("raise", "jam")) * 100, 1),
                       "limp": round(sum(a["freq"] for a in acts if a["kind"] == "call") * 100, 1)},
          }
      elif kinds.count("raise") == 1 and all(k in ("fold", "raise") for k in kinds):
          opener = next(s for s, k, _ in line if k == "raise")
          key = f"{actor}_vs_{opener}"
          three = [a for a in acts if a["kind"] == "raise"]
          vs[key] = {
              "hero": actor, "opener": opener,
              "threeTo": three[0]["to"] if three else None,
              "hands": {h: [pct(share(f, ("raise", "jam"))), pct(share(f, ("call",))), pct(share(f, ("fold",)))]
                        for h, f in n["strategy"].items()},
              "freq": {"threebet": round(sum(a["freq"] for a in acts if a["kind"] in ("raise", "jam")) * 100, 1),
                       "call": round(sum(a["freq"] for a in acts if a["kind"] == "call") * 100, 1)},
          }
      elif kinds.count("raise") == 2 and all(k in ("fold", "raise") for k in kinds):
          # the opener facing a 3-bet (everyone else folded): 4-bet / call / fold
          raisers = [s for s, k, _ in line if k == "raise"]
          if raisers[0] == actor:
              key = f"{actor}_vs_{raisers[1]}"
              four = [a for a in acts if a["kind"] == "raise"]
              vs3[key] = {
                  "hero": actor, "threebettor": raisers[1], "threeTo": max(t for _, k, t in line if k == "raise"),
                  "fourTo": four[0]["to"] if four else None,
                  "hands": {h: [pct(share(f, ("raise", "jam"))), pct(share(f, ("call",))), pct(share(f, ("fold",)))]
                            for h, f in n["strategy"].items()},
                  "freq": {"fourbet": round(sum(a["freq"] for a in acts if a["kind"] in ("raise", "jam")) * 100, 1),
                           "call": round(sum(a["freq"] for a in acts if a["kind"] == "call") * 100, 1)},
              }
      elif kinds.count("raise") == 3 and all(k in ("fold", "raise") for k in kinds):
          # the 3-bettor facing the opener's 4-bet (crawl.py --walk-raises 3): 5-bet / call / fold
          rs = [(s, t) for s, k, t in line if k == "raise"]
          if rs[0][0] == rs[2][0] and rs[1][0] == actor:
              five = [a for a in acts if a["kind"] in ("raise", "jam")]
              vs4[f"{actor}_vs_{rs[0][0]}"] = {
                  "hero": actor, "opener": rs[0][0], "openTo": rs[0][1], "threeTo": rs[1][1], "fourTo": rs[2][1],
                  "fiveTo": five[0]["to"] if five else None,
                  "hands": {h: [pct(share(f, ("raise", "jam"))), pct(share(f, ("call",))), pct(share(f, ("fold",)))]
                            for h, f in n["strategy"].items()},
                  "freq": {"fivebet": round(sum(a["freq"] for a in acts if a["kind"] in ("raise", "jam")) * 100, 1),
                           "call": round(sum(a["freq"] for a in acts if a["kind"] == "call") * 100, 1)},
              }

      # the Small Blind's limp, heads-up against the Big Blind (everyone before folded), for full-hand mode:
      #   limp.BB         the Big Blind after the limp: {hand: [raise, check, 0]}
      #   limp.SB_vs_R    the limper facing the Big Blind's raise: {hand: [reraise, call, fold]}
      #   limp.BB_vs_RR   the Big Blind facing the limper's re-raise: {hand: [raise, call, fold]}
      if kinds[:4] == ["fold"] * 4 and len(line) >= 5 and line[4][:2] == ("SB", "call"):
          rest = [(s, k) for s, k, _ in line[5:]]
          tab = lambda: {h: [pct(share(f, ("raise", "jam"))), pct(share(f, ("call", "check"))), pct(share(f, ("fold",)))]
                         for h, f in n["strategy"].items()}
          sizes = [a["to"] for a in acts if a["kind"] == "raise"]
          if actor == "BB" and not rest:
              limp["BB"] = {"hands": tab(), "raiseTo": sizes[0] if sizes else None}
          elif actor == "SB" and rest == [("BB", "raise")]:
              limp["SB_vs_R"] = {"hands": tab(), "facing": line[5][2], "raiseTo": sizes[0] if sizes else None}
          elif actor == "BB" and rest == [("BB", "raise"), ("SB", "raise")]:
              limp["BB_vs_RR"] = {"hands": tab(), "facing": line[6][2], "raiseTo": sizes[0] if sizes else None}

d = crawls[0]
# A seat that limps less than LIMP_MIN % of all hands is treated as raise-or-fold: those rare limps are
# unconverged lines in GTOpen (it warns that lines under 0.1% reach mean little), so they join the raises.
LIMP_MIN = 2.0
for p, t in rfi.items():
    if t["freq"]["limp"] < LIMP_MIN:
        t["hands"] = {h: [f[0] + f[1], 0, f[2]] for h, f in t["hands"].items()}
        t["freq"]["raise"] = round(t["freq"]["raise"] + t["freq"]["limp"], 1)
        t["freq"]["limp"] = 0

cfg = d["config"]
SEATS = cfg["positions"]
meta = {
    "source": "GTOpen (Apache-2.0) preflop solve, run by RangeLab's preflop-solve workflow",
    "players": len(SEATS), "stack": cfg["stack"], "open": cfg["open_raises"], "rake_pct": cfg["rake_pct"],
    "rake_cap": cfg["rake_cap"], "limp": cfg["limp"], "realization": cfg["realization"],
    "iterations": d["status"].get("iteration"), "gap": d["status"].get("gap_total", d["status"].get("gap")),
    "solves": [{"positions": c["config"]["positions"], "limp": c["config"]["limp"], "max_raises": c["config"]["max_raises"],
                "iterations": c["status"].get("iteration"), "gap": c["status"].get("gap_total", c["status"].get("gap")), "stop": c["status"].get("stop_reason")}
               for c in crawls],
    "limp": any(c["config"]["limp"] for c in crawls),
}
out = {"meta": meta, "rfi": rfi, "vs": vs, "vs3": vs3, "vs4": vs4}
if limp:
    out["limp"] = limp
open(dst, "w", newline="\n").write("const PREFLOP = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(f"rfi: {sorted(rfi)} | vs3: {len(vs3)} | vs4: {len(vs4)} | vs: {len(vs)} spots ({', '.join(sorted(vs))}) -> {dst} {os.path.getsize(dst) // 1024} KB")
for p in SEATS[:-1]:
    if p in rfi:
        print(f"  {p}: raise {rfi[p]['freq']['raise']}%, limp {rfi[p]['freq']['limp']}%")
