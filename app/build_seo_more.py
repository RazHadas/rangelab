"""More static pages for build_seo.py (kept apart so the first file stays readable):
  learn/<id>/          every lesson as a static article (from app/lessons_static.json, written by scripts/lesson_pages.js)
  hands/, hands/<key>/ how to play popular starting hands, from the preflop solve and the push/fold Nash data
  preflop-charts/rake-vs-no-rake/   what rake changes, from the two preflop solves
  bb-defense-chart/    the Big Blind against every open, with the grids
  c-bet-chart/         Button vs Big Blind c-bets by flop texture, from 1,755 solved flops (app/seo_extra.json)
  poker-odds-chart/    exact preflop matchups and flop odds
  data/                the charts as JSON and CSV, free to reuse (MIT)
Numbers come from D (app/seo_data.js) and X (app/seo_extra.json, made by app/seo_extra.js and cached because it takes
about two minutes). Delete app/seo_extra.json to compute it again.
"""
import csv
import io
import json
import os
import re
import subprocess
import sys

import build_seo as B
from build_seo import E, pct, table, legend, grid, rfi_grid, vs_grid, order_keys, hand_list, cards, SEAT_LONG, THE, POS, SITE, LEG_RFI, LEG_SB, LEG_VS

here = B.here
SUIT = {"s": "♠", "h": "♥", "d": "♦", "c": "♣"}
RANK_NAME = {"A": "Ace", "K": "King", "Q": "Queen", "J": "Jack", "T": "Ten", "9": "Nine", "8": "Eight", "7": "Seven", "6": "Six", "5": "Five", "4": "Four", "3": "Three", "2": "Two"}
PAIR_NAME = {"A": "aces", "K": "kings", "Q": "queens", "J": "jacks", "T": "tens", "9": "nines", "8": "eights", "7": "sevens", "6": "sixes", "5": "fives", "4": "fours", "3": "threes", "2": "deuces"}
HANDS = ["AA", "KK", "QQ", "JJ", "TT", "77", "AKs", "AKo", "AQs", "AQo", "AJo", "KQo", "A5s", "KJs", "QJs", "T9s", "76s", "K9o"]


def extra():
    p = os.path.join(here, "seo_extra.json")
    if not os.path.isfile(p):
        out = subprocess.run(["node", os.path.join(here, "seo_extra.js")], capture_output=True, text=True, encoding="utf-8")
        if out.returncode:
            sys.exit("seo_extra.js failed:\n" + out.stderr)
        open(p, "w", encoding="utf-8", newline="\n").write(out.stdout)
    return json.load(open(p, encoding="utf-8"))


def fit(*titles):
    return next((t for t in titles if len(t) <= 60), titles[-1][:60])


def trim(s, n=160):
    return s if len(s) <= n else s[:n - 1].rsplit(" ", 1)[0] + "…"


def plain(h):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", h)).strip()


def board(b):
    return " ".join(("10" if c[0] == "T" else c[0]) + SUIT[c[1]] for c in re.findall("..", b))


def hand_name(k):
    if k[0] == k[1]:
        return f"Pocket {PAIR_NAME[k[0]].capitalize()}"
    return f"{RANK_NAME[k[0]]}-{RANK_NAME[k[1]]} {'suited' if k[2] == 's' else 'offsuit'}"


# ---------------------------------------------------------------- lessons
def lesson_pages(P):
    p = os.path.join(here, "lessons_static.json")
    if not os.path.isfile(p):
        return []
    L = json.load(open(p, encoding="utf-8"))
    for i, l in enumerate(L):
        thumbs = re.findall(r'<p class="thumb"><b>Rule of thumb:</b>(.*?)</p>', l["html"], re.S)
        answer = E(l["blurb"]) + (" <b>Rule of thumb:</b> " + E(plain(thumbs[0])) if thumbs else "")
        body = '<article class="lesson">\n' + l["html"] + "\n</article>\n"
        faqs = []
        if l.get("check"):
            q, opts, ai, why = l["check"]
            body += (f'<div class="q"><h2>Check yourself</h2><h3>{E(q)}</h3><ol type="A">' + "".join(f"<li>{E(o)}</li>" for o in opts)
                     + f'</ol><details><summary>Show the answer</summary><p><b>{E(opts[ai])}.</b> {E(why)}</p></details></div>\n')
            faqs = [(q, f"{opts[ai]}. {why}")]
        nav = []
        if i:
            nav.append(f'<a href="../{L[i - 1]["id"]}/">‹ {E(L[i - 1]["title"])}</a>')
        nav.append('<a href="../../learn-poker/">All lessons</a>')
        if i + 1 < len(L):
            nav.append(f'<a href="../{L[i + 1]["id"]}/">{E(L[i + 1]["title"])} ›</a>')
        body += f'<h2>Lesson {i + 1} of {len(L)}</h2>\n<p>{" &middot; ".join(nav)}</p>\n'
        t = l["title"].replace("’", "'")
        P(slug="learn/" + l["id"], crumb=t, nav=t, trail=[("Learn poker", SITE + "learn-poker/")],
          title=fit(f"{t} | Free Poker Lesson", f"{t} | Poker Lesson", t),
          desc=trim(f"{l['blurb']} A free poker lesson with real hands and solver numbers" + (f": {plain(thumbs[0])}" if thumbs else "."), 160),
          h1=t, answer=answer, body=body, faqs=faqs, kind="Article",
          cta=[("Open the interactive lesson", f"#learn/{l['id']}"), ("Practise it free", "#train")])
    return L


# ---------------------------------------------------------------- hands
def hand_pages(D, X, P):
    R, N = D["rfi"], D["nash"]
    rows_hub = []
    for k in HANDS:
        name = hand_name(k)
        rrows, first = [], None
        for p in POS:
            r, l, f = R[p]["hands"][k]["f"]
            rrows.append([f"{SEAT_LONG[p]} ({p})", f"{r}%"] + [f"{l}%" if p == "SB" else "—"] + [f"{f}%"])
            if first is None and r >= 50:
                first = p
        vrows = []
        for s in D["vs"]:
            t, c, f = s["hands"][k]["f"]
            best = max([("3-bet", t), ("Call", c), ("Fold", f)], key=lambda x: x[1])[0]
            vrows.append([f'{s["hero"]} vs {s["opener"]} open', f"{t}%", f"{c}%", f"{f}%", best])
        prows = [[f"{st}bb", f'{N[str(st)]["push"]["ev"][k]:+.2f}bb', "All-in" if N[str(st)]["push"]["ev"][k] > 0 else "Fold",
                  f'{N[str(st)]["call"]["ev"][k]:+.2f}bb', "Call" if N[str(st)]["call"]["ev"][k] > 0 else "Fold"] for st in D["stacks"]]
        bb = next(s for s in D["vs"] if s["id"] == "BB_vs_BTN")["hands"][k]["f"]
        btn3 = next(s for s in D["vs"] if s["id"] == "BTN_vs_CO")["hands"][k]["f"]
        opens = "opens it from every seat" if first == "UTG" else (f"opens it from {THE[first]} onward" if first else "folds it from every seat except some Small Blind spots")
        push_from = next((st for st in sorted(D["stacks"], reverse=True) if N[str(st)]["push"]["ev"][k] > 0), None)
        ans = (f"{name} ({k}): in 6-max at 100bb a solver {opens}. Facing a Cutoff open on the Button it 3-bets {btn3[0]}% and calls {btn3[1]}%; "
               f"in the Big Blind against a Button open it 3-bets {bb[0]}%, calls {bb[1]}% and folds {bb[2]}%."
               + (f" With {push_from}bb or less from the Small Blind it is an all-in." if push_from else ""))
        body = f"<h2>Opening {k} when everyone folds to you</h2>\n" + table(["Seat", "Raise", "Limp", "Fold"], rrows, f"{k}: how often the solver opens it from each seat (6-max, 100bb)", (1, 2, 3))
        body += f"<h2>Facing an open: 3-bet, call or fold {k}</h2>\n" + table(["Spot", "3-bet", "Call", "Fold", "Most often"], vrows, f"{k} against an open raise to 2.5bb, every seat", (1, 2, 3))
        body += f"<h2>{k} with a short stack (push/fold)</h2>\n" + table(["Stack", "Small Blind all-in EV", "Play", "Big Blind call EV", "Play"], prows,
                                                                       "Heads-up Nash, Small Blind vs Big Blind, no antes. EV against folding.", (1, 3))
        mm = [m for m in X["matchups"] if k in (m["name"].split(" vs ")[0], m["name"].split(" vs ")[1])]
        if mm:
            body += f"<h2>{k} all-in against other hands</h2>\n" + table(["Matchup", "Equity, first hand", "Equity, second hand"],
                                                                         [[m["name"], pct(m["ea"], 1), pct(m["eb"], 1)] for m in mm], "Exact preflop all-in equity, every board dealt", (1, 2))
        others = " &middot; ".join(f'<a href="../{o.lower()}/">{o}</a>' for o in HANDS if o != k)
        body += f"<h2>Other hands</h2>\n<p>{others} &middot; <a href=\"../\">All hands</a> &middot; <a href=\"../../preflop-charts/\">Preflop charts</a></p>\n"
        P(slug="hands/" + k.lower(), crumb=k, nav=k, trail=[("Starting hands", SITE + "hands/")],
          title=fit(f"How to Play {name} ({k}) Preflop", f"How to Play {k} Preflop", f"{k} Preflop Strategy"),
          desc=trim(f"How to play {name} ({k}) before the flop in 6-max: open, 3-bet, call or fold from every seat, plus short-stack push/fold, from solver data."),
          h1=f"How to play {name} ({k}) preflop", answer=ans, body=body,
          cta=[("Drill preflop hands free", "#train"), ("Open the interactive charts", "#charts")],
          faqs=[(f"Should you open {k} from under the gun?", f"The solve raises {k} from UTG {R['UTG']['hands'][k]['f'][0]}% of the time and folds {R['UTG']['hands'][k]['f'][2]}%."),
                (f"Should you 3-bet or call with {k} in the Big Blind?", f"Against a Button open: 3-bet {bb[0]}%, call {bb[1]}%, fold {bb[2]}%, per RangeLab's 100bb 6-max solve.")])
        rows_hub.append([f'<a href="{k.lower()}/">{k}</a>', E(name), (THE[first][0].upper() + THE[first][1:]) if first else "Small Blind only", f"{bb[0]}% / {bb[1]}%"])
    body = "<h2>Popular starting hands</h2>\n" + table(["Hand", "Name", "Opened from", "BB vs BTN: 3-bet / call"], rows_hub, "Earliest seat that opens the hand at least half the time", (3,))
    body += '<p>For all 169 hands at once, see the <a href="../preflop-charts/">preflop charts</a> and the <a href="../hand-rankings/">starting-hand tiers</a>.</p>\n'
    P(slug="hands", crumb="Starting hands", nav="Starting hands",
      title="How to Play Poker Starting Hands Preflop (6-Max)",
      desc=f"How to play {len(HANDS)} popular starting hands preflop, from pocket aces to 76s: opening seats, 3-bet or call, and push/fold, from solver data.",
      h1="How to play popular starting hands",
      answer=("Each page shows one starting hand the way a 6-max solver plays it at 100bb: how often to open it from every seat, whether to 3-bet, call or fold it against an open, "
              "and when it becomes an all-in with a short stack. Pocket aces open from every seat; hands like 76s and K9o open only from later seats."),
      body=body, cta=[("Drill preflop hands free", "#train"), ("Open the interactive charts", "#charts")])


# ---------------------------------------------------------------- rake vs no rake
def rake_page(D, X, P):
    R, NR = D["rfi"], X["norake"]
    rows = [[f"{SEAT_LONG[p]} ({p})", pct(R[p]["pct"], 1), pct(NR["rfi"][p]["pct"], 1), f"{NR['rfi'][p]['pct'] - R[p]['pct']:+.1f}"] for p in POS]
    vrows = [[f'{s["hero"]} vs {s["opener"]}', pct(s["defend"], 1), pct(NR["vs"][s["id"]]["defend"], 1), f"{NR['vs'][s['id']]['defend'] - s['defend']:+.1f}",
              pct(s["call"], 1), pct(NR["vs"][s["id"]]["call"], 1)] for s in D["vs"] if s["id"] in NR["vs"]]
    changed = []
    for p in POS:
        for k, v in R[p]["hands"].items():
            d = NR["hands"][p][k][0] - v["f"][0]
            if abs(d) >= 30:
                changed.append((abs(d), p, k, v["f"][0], NR["hands"][p][k][0]))
    changed.sort(reverse=True)
    crows = [[f"{k} from {p}", f"{a}%", f"{b}%"] for _, p, k, a, b in changed[:14]]
    btn_d = NR["rfi"]["BTN"]["pct"] - R["BTN"]["pct"]
    bbv = next(s for s in D["vs"] if s["id"] == "BB_vs_BTN")
    body = "<h2>Opening ranges with and without rake</h2>\n" + table(["Seat", "5% rake (cap 3bb)", "No rake", "Change (points)"], rows, "Share of all hands opened when everyone folded to you", (1, 2, 3))
    body += "<h2>Defending against an open</h2>\n" + table(["Spot", "Defend, rake", "Defend, no rake", "Change", "Call, rake", "Call, no rake"], vrows, "Share of all hands that 3-bet or call", (1, 2, 3, 4, 5))
    body += "<h2>Why rake matters</h2>\n<p>Rake is taken from pots that see a flop. It hurts close, small-edge calls most: a call that wins a little before rake loses a little after it. So with rake the solver calls less, folds more of its borderline hands, and leans on 3-bets, which often win the pot before the flop, where no rake is taken.</p>\n"
    if crows:
        body += "<h2>Hands whose play changes most</h2>\n" + table(["Hand", "Raise with rake", "Raise, no rake"], crows, "Largest changes in raise frequency between the two solves", (1, 2))
    body += '<p>The trainer lets you switch between the two solves (Settings → rake). Charts: <a href="../">preflop charts</a> &middot; <a href="../../3-bet-chart/">3-bet charts</a>.</p>\n'
    P(slug="preflop-charts/rake-vs-no-rake", crumb="Rake vs no rake", nav="Rake vs no rake", trail=[("Preflop charts", SITE + "preflop-charts/")],
      title="How Rake Changes Preflop Ranges: Two Solves Compared",
      desc=trim(f"Two 6-max 100bb preflop solves, with 5% rake and without: opening and defending ranges side by side, and the hands whose play changes most."),
      h1="How rake changes preflop ranges",
      answer=(f"Comparing two 6-max 100bb solves, one with 5% rake capped at 3bb and one without: the Button opens {pct(R['BTN']['pct'], 1)} with rake and {pct(NR['rfi']['BTN']['pct'], 1)} without ({btn_d:+.1f} points). "
              f"Rake cuts calling the most: the Big Blind calls a Button open {pct(bbv['call'], 1)} with rake and {pct(NR['vs']['BB_vs_BTN']['call'], 1)} without."),
      body=body, cta=[("Drill preflop free", "#train"), ("Open the interactive charts", "#charts")],
      faqs=[("Does rake change preflop strategy?", "Yes. Rake makes small-edge calls lose money, so solves with rake call less and fold more borderline hands, especially in the blinds."),
            ("How much rake does RangeLab use?", "The default solve uses 5% of the pot capped at 3bb, a common online level. A second solve without rake is available in the trainer's settings.")])


# ---------------------------------------------------------------- BB defense
def bb_page(D, P):
    S = [s for s in D["vs"] if s["hero"] == "BB"]
    rows = [[f'{SEAT_LONG[s["opener"]]} ({s["opener"]})', pct(s["three"], 1), pct(s["call"], 1), pct(s["defend"], 1), pct(100 - s["defend"], 1)] for s in S]
    body = "<h2>Big Blind defense by opener</h2>\n" + table(["Opener", "3-bet", "Call", "Defend", "Fold"], rows, "Share of all hands, Big Blind against an open to 2.5bb (6-max, 100bb)", (1, 2, 3, 4))
    body += "<h2>Why the Big Blind defends so wide</h2>\n<p>The Big Blind already has 1bb in and acts last before the flop. Against an open to 2.5bb the pot is 4bb after the Small Blind folds, and a call costs 1.5bb more, so the Big Blind needs to win only 1.5 ÷ 5.5 = 27% of the time. "
    body += 'Against a late open, most hands have that much equity. It still folds the weakest ones, because acting first after the flop it wins less than its raw equity. See the <a href="../pot-odds-chart/">pot odds chart</a>.</p>\n'
    for s in S:
        body += f'<h2 id="{s["id"].lower()}">Big Blind vs {SEAT_LONG[s["opener"]]} open</h2>\n' + vs_grid(D, s) + legend(LEG_VS)
        body += f'<p>3-bet about {pct(s["three"])}, call about {pct(s["call"])}, fold the rest.</p>\n'
    btn = next(s for s in S if s["opener"] == "BTN")
    utg = next(s for s in S if s["opener"] == "UTG")
    P(slug="bb-defense-chart", crumb="Big Blind defense", nav="BB defense chart",
      title="Big Blind Defense Chart: How Wide to Defend (6-Max)",
      desc=trim(f"Big Blind defense charts for 6-max 100bb: defend {pct(btn['defend'])} against a Button open and {pct(utg['defend'])} against UTG, with 3-bet and call grids from a solver."),
      h1="Big Blind defense chart (6-max, 100bb)",
      answer=(f"The Big Blind defends wider the later the open: about {pct(btn['defend'])} of hands against a Button open ({pct(btn['call'])} calls, {pct(btn['three'])} 3-bets) "
              f"but only about {pct(utg['defend'])} against an Under the Gun open. It needs only 27% equity to call a 2.5bb open, which is why it calls so often."),
      body=body, cta=[("Drill Big Blind defense free", "#train"), ("Open the interactive charts", "#charts")],
      faqs=[("How often should the Big Blind defend?", f"Against a Button open about {pct(btn['defend'])} of hands; against an Under the Gun open about {pct(utg['defend'])}, per a 6-max 100bb solve."),
            ("Should the Big Blind 3-bet or call?", f"Mostly call: against a Button open the solve calls {pct(btn['call'])} and 3-bets {pct(btn['three'])}. The 3-bets are strong hands plus some suited hands that play well as bluffs.")])


# ---------------------------------------------------------------- c-bet chart
def cbet_page(X, P):
    C = X["cbet"]
    body = "<h2>C-bet frequency by flop texture</h2>\n"
    labels = {"high": "Highest card on the flop", "suits": "Suits on the flop", "shape": "Pairs and straights"}
    order = {"high": ["Ace-high", "King-high", "Queen-high", "Jack-high", "Ten-high", "Nine-high or lower"]}
    for g in ["high", "suits", "shape"]:
        items = C["groups"][g]
        keys = order.get(g, sorted(items, key=lambda k: -items[k]["share"]))
        rows = [[k, pct(items[k]["bet"], 1), pct(items[k]["small"], 1), pct(items[k]["big"], 1), pct(items[k]["share"], 1)] for k in keys if k in items]
        body += table(["Flop", "C-bet", "Small (33% pot)", "Big (75% pot)", "Share of flops"], rows, labels[g] + ": Button c-bet after the Big Blind checks", (1, 2, 3, 4))
    body += "<h2>Example flops</h2>\n" + table(["Flop", "C-bet", "Small", "Big"], [[board(e["b"]), pct(e["bet"]), pct(e["small"]), pct(e["big"])] for e in C["pick"]], "Share of the Button's range that bets", (1, 2, 3))
    body += "<h2>Flops with the most and fewest c-bets</h2>\n" + table(["Most c-bets", "C-bet", "Fewest c-bets", "C-bet"],
                                                                      [[board(a["b"]), pct(a["bet"]), board(b["b"]), pct(b["bet"])] for a, b in zip(C["most"], C["least"])], "", (1, 3))
    body += ("<h2>How to use it</h2>\n<ul><li><b>Dry boards with one high card</b> (K-7-2): bet often and small. The raiser has many more big cards than the Big Blind.</li><li><b>Low paired boards</b> (6-2-2): bet almost every hand, small.</li>"
             "<li><b>Connected middle boards</b> (9-8-7): check more; when you bet, bet big with strong hands and good draws.</li>"
             "<li><b>Paired and one-suit boards</b>: small bets, and more checks on monotone flops.</li></ul>\n")
    body += "<p>How it was made: TexasSolver solved every one of the 1,755 strategically different flops for a Button open called by the Big Blind (100bb, two bet sizes), each to about 0.5% of the pot. Each flop is weighted by how many of the 22,100 possible flops it stands for. The numbers are the share of the Button's whole range that bets.</p>\n"
    body += '<p>Practise it: <a href="../learn/cbet/">the c-bet lesson</a> &middot; <a href="../learn/bet-size/">bet sizing</a>.</p>\n'
    a = C["all"]
    ms = C["groups"]["suits"]["One suit (monotone)"]
    hi = C["groups"]["high"]
    hi_top, hi_low = max(hi, key=lambda k: hi[k]["bet"]), min(hi, key=lambda k: hi[k]["bet"])
    P(slug="c-bet-chart", crumb="C-bet chart", nav="C-bet chart",
      title="C-Bet Chart: How Often to C-Bet by Flop (Solver)",
      desc=trim(f"How often to c-bet on every flop texture, from 1,755 solved flops: the Button c-bets {pct(a['bet'])} overall vs the Big Blind, with small and big sizes by board."),
      h1="C-bet chart: how often to c-bet on each flop",
      answer=(f"Across all 1,755 solved flops, the Button c-bets {pct(a['bet'])} of its range after the Big Blind checks: {pct(a['small'])} with a small bet (a third of the pot) and {pct(a['big'])} with a big one. "
              f"By high card it bets most on {hi_top.lower()} flops ({pct(C['groups']['high'][hi_top]['bet'])}) and least on {hi_low.lower()} flops ({pct(C['groups']['high'][hi_low]['bet'])}); monotone flops get only {pct(ms['bet'])}."),
      body=body, cta=[("Drill flop c-bets free", "#train"), ("Read the c-bet lesson", "learn/cbet/")],
      faqs=[("How often should you c-bet?", f"In this Button vs Big Blind solve, about {pct(a['bet'])} of the time on average, but it ranges from about {pct(C['least'][0]['bet'])} to {pct(C['most'][0]['bet'])} depending on the flop."),
            ("Should a c-bet be small or big?", f"Small more often: {pct(a['small'])} of the range bets a third of the pot and {pct(a['big'])} bets three quarters. Big bets come on connected boards where the range is polarized."),
            ("What is a c-bet?", "A continuation bet: the player who raised before the flop bets again on the flop.")])


# ---------------------------------------------------------------- odds chart
def odds_page(X, P):
    from math import comb
    F = X["flopOdds"]
    pre = [("Any pocket pair", 78 / 1326), ("Pocket aces (or any one pair)", 6 / 1326), ("Ace-King (suited or offsuit)", 16 / 1326), ("Two suited cards", 312 / 1326), ("Two cards ten or higher", (20 * 19 / 2) / 1326)]
    body = "<h2>Preflop all-in matchups</h2>\n" + table(["Matchup", "First hand", "Second hand"], [[m["name"], pct(m["ea"], 1), pct(m["eb"], 1)] for m in X["matchups"]],
                                                      "Exact equity with every possible board dealt (ties split)", (1, 2))
    body += "<p>Rules of thumb: a pair against two higher cards is a slight favourite (about 55%), an overpair against an underpair is about 80%, and a hand that shares a card with a better hand (AQ against AK) wins only about 25%.</p>\n"
    body += "<h2>Odds on the flop</h2>\n" + table(["What you hold", "What you flop", "Chance"], [
        ["A pocket pair", "A set or better", pct(F["setOrBetterWithPair"], 1)],
        ["Two different cards", "At least a pair with one of them", pct(F["pairOrBetterUnpaired"], 1)],
        ["Two suited cards", "A flush", pct(F["flushWithSuited"], 2)],
        ["Two suited cards", "A flush draw (two more of the suit)", pct(F["flushDrawWithSuited"], 1)],
        ["Two suited cards", "A backdoor flush draw (one more)", pct(F["backdoorWithSuited"], 1)]], "Exact, from your two cards (19,600 possible flops)", (2,))
    body += "<h2>Odds of being dealt</h2>\n" + table(["Starting hand", "Chance", "About 1 in"], [[n, pct(p * 100, 2), f"{1 / p:.0f}"] for n, p in pre], "Out of 1,326 two-card combinations", (1, 2))
    body += '<p>More: <a href="../poker-outs/">outs chart</a> &middot; <a href="../rule-of-2-and-4/">rule of 2 and 4</a> &middot; <a href="../pot-odds-chart/">pot odds chart</a> &middot; <a href="../hand-rankings/">hand rankings with odds</a>.</p>\n'
    m = {x["name"]: x for x in X["matchups"]}
    P(slug="poker-odds-chart", crumb="Poker odds chart", nav="Poker odds chart",
      title="Poker Odds Chart: Preflop Matchups and Flop Odds",
      desc=trim(f"Exact poker odds: AA vs KK {pct(m['AA vs KK']['ea'])}, QQ vs AK {pct(m['QQ vs AKo']['ea'])}, flopping a set {pct(F['setOrBetterWithPair'], 1)}, a flush draw {pct(F['flushDrawWithSuited'], 1)}, and more."),
      h1="Poker odds chart: matchups and flop odds",
      answer=(f"Exact odds: pocket aces beat kings {pct(m['AA vs KK']['ea'], 1)} of the time all-in preflop, queens beat Ace-King offsuit {pct(m['QQ vs AKo']['ea'], 1)}, and 22 beats AKo {pct(m['22 vs AKo']['ea'], 1)}. "
              f"A pocket pair flops a set or better {pct(F['setOrBetterWithPair'], 1)} of the time (about 1 in 8.5), and suited cards flop a flush draw {pct(F['flushDrawWithSuited'], 1)}."),
      body=body, cta=[("Practise who wins free", "#math"), ("Open the trainer", "#train")],
      faqs=[("What are the odds of flopping a set?", f"{pct(F['setOrBetterWithPair'], 1)} with a pocket pair, about 1 in 8.5 flops."),
            ("Is AK a favourite against QQ?", f"No. Queens win {pct(m['QQ vs AKo']['ea'], 1)} against Ace-King offsuit and {pct(m['QQ vs AKs']['ea'], 1)} against Ace-King suited."),
            ("How often do pocket aces beat kings?", f"About {pct(m['AA vs KK']['ea'], 1)} of the time when all the money goes in before the flop.")])


# ---------------------------------------------------------------- data downloads
def data_files(D):
    out = {}
    pre = {"source": "RangeLab, " + B.REPO, "license": "MIT", "meta": D["meta"],
           "open": {p: {k: v["f"] for k, v in D["rfi"][p]["hands"].items()} for p in POS},
           "facing_open": {s["id"]: {k: v["f"] for k, v in s["hands"].items()} for s in D["vs"]},
           "columns": {"open": ["raise", "limp", "fold"], "facing_open": ["3bet", "call", "fold"]}}
    out["data/rangelab-preflop-6max-100bb.json"] = json.dumps(pre, separators=(",", ":"))
    b = io.StringIO()
    w = csv.writer(b, lineterminator="\n")
    w.writerow(["spot", "hand", "raise_or_3bet_pct", "limp_or_call_pct", "fold_pct"])
    for p in POS:
        for k in [k for row in D["grid"] for k in row]:
            w.writerow([f"{p}_open", k] + D["rfi"][p]["hands"][k]["f"])
    for s in D["vs"]:
        for k in [k for row in D["grid"] for k in row]:
            w.writerow([s["id"], k] + s["hands"][k]["f"])
    out["data/rangelab-preflop-6max-100bb.csv"] = b.getvalue()
    b = io.StringIO()
    w = csv.writer(b, lineterminator="\n")
    w.writerow(["stack_bb", "hand", "sb_push_ev_bb", "bb_call_ev_bb"])
    for st in D["stacks"]:
        for k in [k for row in D["grid"] for k in row]:
            w.writerow([st, k, round(D["nash"][str(st)]["push"]["ev"][k], 4), round(D["nash"][str(st)]["call"]["ev"][k], 4)])
    out["data/rangelab-push-fold-nash.csv"] = b.getvalue()
    for path, text in out.items():
        B.write(os.path.join(here, *path.split("/")), text)
    return list(out)


def dataset_ld(files):
    return {"@type": "Dataset", "@id": SITE + "about/#data", "name": "RangeLab poker charts: 6-max preflop solve and push/fold Nash",
            "description": "Preflop opening and facing-an-open frequencies for every hand from a 6-max 100bb GTOpen solve with 5% rake, and heads-up push/fold Nash EVs for 5-20bb.",
            "license": "https://opensource.org/licenses/MIT", "creator": {"@id": SITE + "about/#raz"}, "isAccessibleForFree": True,
            "keywords": ["poker", "preflop ranges", "GTO", "push fold", "Nash equilibrium"],
            "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv" if f.endswith(".csv") else "application/json", "contentUrl": SITE + f} for f in files]}


def data_html(files):
    return "<h2 id=\"data\">Download the data</h2>\n<p>The charts are free to reuse under the MIT licence; please link to RangeLab.</p>\n<ul>" + "".join(
        f'<li><a href="../{f}">{f.split("/")[-1]}</a></li>' for f in files) + "</ul>\n"


def more_pages(D, P):
    X = extra()
    lessons = lesson_pages(P)
    hand_pages(D, X, P)
    rake_page(D, X, P)
    bb_page(D, P)
    cbet_page(X, P)
    odds_page(X, P)
    return lessons, data_files(D)
