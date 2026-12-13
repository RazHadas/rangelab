"""Static topic pages for search engines and answer engines (SEO / GEO / AEO), generated from the app's own data.

Called from build.py. Runs `node app/seo_data.js` (the app's core.js + preflop_data.js + nash_data.js, evaluated by Node so
every number is computed exactly the way the trainer computes it), then writes, into app/ (committed, like app/index.html):
  <slug>/index.html        one page per topic (answer box, real HTML tables, FAQ, JSON-LD, links into the trainer)
  robots.txt, llms.txt, llms-full.txt
and adds the topic pages to app/sitemap.xml (keeping the home and /videos/ entries that build_videos.py writes).

SITE_URL is the one place the site's address lives: canonicals, Open Graph, sitemap, robots, llms.txt, the video pages and
the app's own <head> (build.py fills {{SITE_URL}} in shell.html) all come from it. To move to a custom domain, change it
here (or set RANGELAB_SITE_URL) and rebuild; docs/seo/domain-switch.md has the full checklist.

  python app/build_seo.py           build the pages (build.py does this)
  python app/build_seo.py --list    print the files and folders the Pages workflow must copy into the site
"""
import datetime as dt
import hashlib
import html
import json
import math
import os
import re
import subprocess
import sys

SITE_URL = os.environ.get("RANGELAB_SITE_URL", "https://razhadas.github.io/rangelab").rstrip("/")
SITE = SITE_URL + "/"
OLD_BASES = ["https://razhadas.github.io/rangelab/"]  # earlier addresses, rewritten to SITE in committed video pages
CHANNEL = "https://www.youtube.com/@RangeLabPoker"
REPO = "https://github.com/RazHadas/rangelab"
AUTHOR = "Raz Hadas"
AUTHOR_URL = "https://github.com/RazHadas"
ORG_ID = SITE + "#org"
here = os.path.dirname(os.path.abspath(__file__))
E = lambda s: html.escape(str(s), quote=True)
POS = ["UTG", "HJ", "CO", "BTN", "SB"]
SEAT_LONG = {"UTG": "Under the Gun", "HJ": "Hijack", "CO": "Cutoff", "BTN": "Button", "SB": "Small Blind", "BB": "Big Blind"}
SEAT_WHERE = {"UTG": "Under the Gun (UTG)", "HJ": "in the Hijack (HJ)", "CO": "in the Cutoff (CO)", "BTN": "on the Button (BTN)", "SB": "in the Small Blind (SB)"}
THE = {p: ("" if p == "UTG" else "the ") + SEAT_LONG[p] for p in SEAT_LONG}
OPENER = {p: "the " + SEAT_LONG[p] + (" player" if p == "UTG" else "") for p in SEAT_LONG}
EXTRA_FILES = ["robots.txt", "llms.txt", "llms-full.txt", "data"]


def pct(x, d=0):
    return ("%." + str(d) + "f%%") % x


def load_data():
    out = subprocess.run(["node", os.path.join(here, "seo_data.js")], capture_output=True, text=True, encoding="utf-8")
    if out.returncode:
        sys.exit("seo_data.js failed:\n" + out.stderr)
    return json.loads(out.stdout)


# ---------------------------------------------------------------- exact odds
def turn_only(o):        # flop -> turn: one card from 47 unseen
    return o / 47 * 100


def river_only(o):       # turn -> river: one card from 46 unseen
    return o / 46 * 100


def flop_to_river(o):    # both cards (only when no more betting, e.g. an all-in)
    return (1 - (47 - o) * (46 - o) / (47 * 46)) * 100


def odds_against(p):     # percentage -> "x to 1"
    return (100 - p) / p


# ---------------------------------------------------------------- shared HTML
SHELL = open(os.path.join(here, "src", "shell.html"), encoding="utf-8").read()
FONT_CSS = SHELL[SHELL.index("/* Barlow and Barlow Condensed"):SHELL.index("*,*::before,*::after")]
ANALYTICS = open(os.path.join(here, "src", "analytics_head.html"), encoding="utf-8").read()
THEME_JS = '<script>try{var t=JSON.parse(localStorage.getItem("rangelab.v1")||"{}").theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>'
PAGE_CSS = """
:root{padding:0}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 "Barlow",system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
a{color:var(--ink);text-decoration-color:var(--accent);text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.bar{display:flex;align-items:center;gap:14px;padding:10px 16px;border-bottom:1px solid var(--line);background:var(--bg);position:sticky;top:0;z-index:5;flex-wrap:wrap}
.bar .brand{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:24px;text-decoration:none}
.bar .brand i{font-style:normal;color:var(--accent)}
.bar nav{margin-inline-start:auto;display:flex;gap:14px;font-weight:600;font-size:15px;flex-wrap:wrap}
.bar nav a{text-decoration:none}.bar nav a:hover{text-decoration:underline}
main{max-width:800px;margin:0 auto;padding:18px 16px 48px}
h1{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:clamp(30px,6vw,42px);line-height:1.1;margin:6px 0 14px}
h2{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:26px;line-height:1.15;margin:32px 0 10px}
h3{font-size:18px;margin:20px 0 6px}
.crumb{font-size:14.5px;color:var(--muted);margin:0}.crumb a{color:var(--muted)}
.answer{font-size:19px;line-height:1.45;background:color-mix(in srgb,var(--accent) 12%,var(--surface));border:1px solid color-mix(in srgb,var(--accent) 55%,var(--line));border-radius:14px;padding:14px 16px;margin:0 0 18px;box-shadow:var(--shadow)}
.meta{font-size:14.5px;color:var(--muted)}
.tw{overflow-x:auto;margin:10px 0 6px}
table.t{border-collapse:collapse;width:100%;background:var(--surface);border:1px solid var(--line);border-radius:12px;font-variant-numeric:tabular-nums;font-size:16px}
table.t th,table.t td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
table.t thead th{background:var(--surface2);font-weight:700;font-size:14.5px}
table.t caption{caption-side:top;text-align:start;font-weight:600;padding:0 0 6px;color:var(--muted);font-size:14.5px}
table.t td.n,table.t th.n{text-align:end;white-space:nowrap}
table.rg{border-collapse:separate;border-spacing:2px;width:100%;max-width:560px;table-layout:fixed;font:600 clamp(8.5px,2.3vw,12.5px)/1 "Barlow Condensed","Barlow",sans-serif;margin:8px 0}
table.rg caption{caption-side:top;text-align:start;font:600 14.5px "Barlow",sans-serif;color:var(--muted);padding:0 0 6px}
table.rg td{background:var(--fold-cell);color:var(--fold-cell-ink);text-align:center;padding:0;height:clamp(22px,6.3vw,38px);border-radius:3px;overflow:hidden}
table.rg td.r{background:var(--raise);color:var(--on-color)}
table.rg td.c{background:var(--call);color:var(--on-color)}
table.rg td.m{background:linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%);color:var(--ink)}
table.rg td.rc{background:linear-gradient(135deg,var(--raise) 50%,var(--call) 50%);color:var(--on-color)}
table.rg td.cf{background:linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%);color:var(--ink)}
.legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14.5px;color:var(--muted);margin:4px 0 10px;padding:0;list-style:none}
.legend li::before{content:"";display:inline-block;width:12px;height:12px;border-radius:3px;margin-inline-end:6px;vertical-align:-1px;background:var(--k)}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
.btn{display:inline-block;text-decoration:none;font-weight:700;font-size:17px;border-radius:14px;padding:12px 18px;background:var(--ink);color:var(--bg);border:1px solid var(--ink)}
.btn.alt{background:var(--surface);color:var(--ink);border-color:var(--line)}
.btn:hover{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
.faq h3{margin:16px 0 2px}.faq p{margin:0}
details{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:8px 14px;margin:8px 0}
details summary{cursor:pointer;font-weight:600}
.cards{display:grid;gap:10px;margin:10px 0;padding:0;list-style:none;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
.cards a{display:block;height:100%;text-decoration:none;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.cards a:hover{border-color:var(--ink)}
.cards b{display:block;font-size:17.5px}.cards span{display:block;color:var(--muted);font-size:15px;margin-top:3px}
.q{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:4px 16px 10px;margin:12px 0}
.q ol{margin:6px 0;padding-inline-start:22px}
dl.gl dt{font-weight:700;margin-top:14px;scroll-margin-top:70px}dl.gl dd{margin:2px 0 0}
dl.gl dt a{color:var(--muted);text-decoration:none;font-weight:400;margin-inline-start:6px}
.lesson .thumb{background:color-mix(in srgb,var(--accent) 16%,var(--surface));border-inline-start:4px solid var(--accent);border-radius:10px;padding:10px 12px}
.lesson .ex{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:4px 14px 10px;margin:14px 0}
ul.hl{display:flex;flex-wrap:wrap;gap:4px 14px;list-style:none;padding:0;margin:4px 0 10px}
.foot{max-width:800px;margin:0 auto;padding:0 16px 40px;color:var(--muted);font-size:14.5px}
.foot a{color:var(--muted)}
.foot ul{display:flex;flex-wrap:wrap;gap:4px 14px;padding:0;margin:8px 0;list-style:none}
"""

# (slug, nav label, short description) for the footer and the hub lists; filled as pages are defined
PAGES = []


def rel_of(slug):
    return "../" * (slug.count("/") + 1)


def ld_json(obj):
    return json.dumps(obj, ensure_ascii=False, indent=1).replace("</", "<\\/")


def org():
    return {"@type": "Organization", "@id": ORG_ID, "name": "RangeLab", "alternateName": "RangeLab Poker", "url": SITE,
            "logo": SITE + "icon-512.png", "sameAs": [CHANNEL, REPO]}


def person():
    return {"@type": "Person", "@id": SITE + "about/#raz", "name": AUTHOR, "url": SITE + "about/", "sameAs": [AUTHOR_URL]}


def crumbs_ld(trail):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(trail)]}


def faq_ld(faqs, url):
    return {"@type": "FAQPage", "@id": url + "#faq", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}


def words(s):
    return len(re.sub(r"<[^>]+>", " ", s).split())


def render(p, today):
    """p: dict(slug, title, desc, h1, answer, body, faqs, trail, cta, ld_extra, kind)."""
    slug, rel = p["slug"], rel_of(p["slug"])
    url = SITE + slug + "/"
    trail = [("RangeLab", SITE)] + p.get("trail", []) + [(p["crumb"], url)]
    page_type = p.get("kind", "WebPage")
    extra = p.get("ld_extra", [])
    graph = [org()] + ([] if any(x.get("@id") == SITE + "about/#raz" for x in extra) else [person()]) + [
             {"@type": page_type, "@id": url + "#page", "url": url, "name": p["title"], "description": p["desc"], "inLanguage": "en",
              "isPartOf": {"@type": "WebSite", "@id": SITE + "#site", "name": "RangeLab", "url": SITE},
              "publisher": {"@id": ORG_ID}, "author": {"@id": SITE + "about/#raz"}, "dateModified": today,
              "primaryImageOfPage": SITE + "og-image.jpg", **({"headline": p["h1"], "image": SITE + "og-image.jpg", "datePublished": "2026-12-13"} if page_type == "Article" else {})},
             crumbs_ld(trail)]
    if p.get("faqs"):
        graph.append(faq_ld(p["faqs"], url))
    graph += p.get("ld_extra", [])
    nav = (f'<a href="{rel}preflop-charts/">Charts</a><a href="{rel}pot-odds-chart/">Poker math</a>'
           f'<a href="{rel}learn-poker/">Learn</a><a href="{rel}#train">Trainer</a>')
    crumb_html = " &rsaquo; ".join(
        [f'<a href="{rel}">RangeLab</a>'] + [f'<a href="{rel}{u[len(SITE):]}">{E(n)}</a>' for n, u in p.get("trail", [])] + [E(p["crumb"])])
    faq_html = ""
    if p.get("faqs"):
        faq_html = '<section class="faq" id="faq"><h2>Frequently asked questions</h2>\n' + "".join(
            f"<h3>{E(q)}</h3>\n<p>{E(a)}</p>\n" for q, a in p["faqs"]) + "</section>\n"
    cta_html = '<div class="cta">' + "".join(
        f'<a class="btn{" alt" if i else ""}" href="{h if h.startswith("http") else rel + h}">{E(l)}</a>' for i, (l, h) in enumerate(p["cta"])) + "</div>\n"
    foot_links = "".join(f'<li><a href="{rel}{s}/">{E(lbl)}</a></li>' for s, lbl, _ in PAGES if "/" not in s)
    css = FONT_CSS.replace("url(fonts/", "url(" + rel + "fonts/")
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{E(p["title"])}</title>
<meta name="description" content="{E(p["desc"])}">
<link rel="canonical" href="{E(url)}">
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">
<meta name="author" content="{E(AUTHOR)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="RangeLab">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="{E(p["title"])}">
<meta property="og:description" content="{E(p["desc"])}">
<meta property="og:url" content="{E(url)}">
<meta property="og:image" content="{SITE}og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(p["title"])}">
<meta name="twitter:description" content="{E(p["desc"])}">
<meta name="twitter:image" content="{SITE}og-image.jpg">
<meta name="theme-color" content="#0f4a42">
<link rel="icon" href="{rel}icon-192.png">
<link rel="apple-touch-icon" href="{rel}icon-192.png">
<link rel="preload" href="{rel}fonts/barlow-400.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">
{ld_json({"@context": "https://schema.org", "@graph": graph})}
</script>
{THEME_JS}
{ANALYTICS}<style>
{css}{PAGE_CSS}</style>
</head>
<body>
<header class="bar"><a class="brand" href="{rel}">Range<i>Lab</i></a><nav aria-label="Site">{nav}</nav></header>
<main>
<p class="crumb">{crumb_html}</p>
<h1>{E(p["h1"])}</h1>
<p class="answer">{p["answer"]}</p>
{cta_html}{p["body"]}
{faq_html}<h2>Practice it in the free trainer</h2>
<p>RangeLab is a free poker trainer: no sign-up, no ads, works on your phone and offline. Every number on this page comes from the same data the trainer grades you with.</p>
{cta_html}<p class="meta">By <a href="{rel}about/">{E(AUTHOR)}</a> &middot; Updated {today} &middot; <a href="{rel}about/#method">How these numbers were made</a></p>
</main>
<footer class="foot"><nav aria-label="Topics"><ul>{foot_links}<li><a href="{rel}videos/">Video lessons</a></li></ul></nav>
<p>RangeLab is a free, open-source poker trainer for 6-max No-Limit Hold&rsquo;em. <a href="{rel}">Open the trainer</a> &middot; <a href="{E(CHANNEL)}">YouTube</a> &middot; <a href="{E(REPO)}">GitHub</a></p></footer>
</body>
</html>
"""


# ---------------------------------------------------------------- range grids
def legend(items):
    return '<ul class="legend">' + "".join(f'<li style="--k:{k}">{E(t)}</li>' for k, t in items) + "</ul>\n"


LEG_RFI = [("var(--raise)", "Raise"), ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "Mixed (raise or fold)"), ("var(--fold-cell)", "Fold")]
LEG_SB = [("var(--raise)", "Raise"), ("var(--call)", "Limp (call 0.5bb)"), ("linear-gradient(135deg,var(--raise) 50%,var(--call) 50%)", "Raise or limp"),
          ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "Limp or fold"), ("var(--fold-cell)", "Fold")]
LEG_VS = [("var(--raise)", "3-bet"), ("var(--call)", "Call"), ("linear-gradient(135deg,var(--raise) 50%,var(--call) 50%)", "3-bet or call"),
          ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "3-bet or fold"), ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "Call or fold"), ("var(--fold-cell)", "Fold")]


def cls_rfi(a):
    return {"R": "r", "L": "c", "F": ""}.get(a, {"RL": "rc", "RF": "m", "LF": "cf"}.get(a, "m"))


def cls_vs(a):
    return {"3": "r", "C": "c", "F": "", "3C": "rc", "3F": "m", "CF": "cf"}.get(a, "m")


def grid(D, cell, caption):
    """cell(key) -> (css class, tooltip)."""
    rows = []
    for row in D["grid"]:
        tds = []
        for k in row:
            c, tip = cell(k)
            tds.append(f'<td{" class=" + chr(34) + c + chr(34) if c else ""} title="{E(tip)}">{k}</td>')
        rows.append("<tr>" + "".join(tds) + "</tr>")
    return f'<table class="rg"><caption>{E(caption)}</caption><tbody>' + "\n".join(rows) + "</tbody></table>\n"


def rfi_grid(D, p):
    H = D["rfi"][p]["hands"]
    def cell(k):
        r, l, f = H[k]["f"]
        tip = f"{k}: raise {r}%" + (f", limp {l}%" if l else "") + f", fold {f}%"
        return cls_rfi(H[k]["a"]), tip
    return grid(D, cell, f"{SEAT_LONG[p]} ({p}) opening range, 6-max 100bb, everyone folded to you")


def vs_grid(D, s):
    H = s["hands"]
    def cell(k):
        t, c, f = H[k]["f"]
        return cls_vs(H[k]["a"]), f"{k}: 3-bet {t}%, call {c}%, fold {f}%"
    return grid(D, cell, f"{SEAT_LONG[s['hero']]} facing a {SEAT_LONG[s['opener']]} open: 3-bet, call or fold")


def hand_list(keys):
    return ", ".join(keys) if keys else "none"


def order_keys(D, keys):
    flat = [k for row in D["grid"] for k in row]
    return sorted(keys, key=flat.index)


def table(head, rows, caption="", num_cols=()):
    h = "".join(f'<th scope="col"{" class=n" if i in num_cols else ""}>{c}</th>' for i, c in enumerate(head))
    b = "".join("<tr>" + "".join(
        (f'<th scope="row">{c}</th>' if i == 0 else f'<td{" class=n" if i in num_cols else ""}>{c}</td>') for i, c in enumerate(r)) + "</tr>\n" for r in rows)
    cap = f"<caption>{caption}</caption>" if caption else ""
    return f'<div class="tw"><table class="t">{cap}<thead><tr>{h}</tr></thead><tbody>\n{b}</tbody></table></div>\n'


def cards(items, rel):
    return '<ul class="cards">' + "".join(f'<li><a href="{rel}{h}"><b>{E(t)}</b><span>{E(d)}</span></a></li>' for h, t, d in items) + "</ul>\n"


# ---------------------------------------------------------------- the pages
def build_pages(D):
    M = D["meta"]
    rake = f'{M["rake_pct"]}% rake capped at {M["rake_cap"]}bb'
    src_line = (f'Source: a {M["players"]}-max, {M["stack"]}bb GTOpen preflop solve run by RangeLab (opens to {M["open"][0]}bb, limps allowed, {rake}). '
                f'A play the solver uses at least {D["preMix"]}% of the time counts as part of the mix.')
    R = D["rfi"]
    op = {p: R[p]["pct"] for p in POS}
    sb_total = R["SB"]["pct"] + R["SB"]["limpPct"]
    pages = []

    def P(**kw):
        pages.append(kw)

    # ---- preflop charts hub
    rows = [[f'<a href="{p.lower()}/">{SEAT_LONG[p]} ({p})</a>', pct(op[p], 1), pct(R[p]["limpPct"], 1) if R[p]["limpPct"] else "0%",
             E(D["seatTip"][p])] for p in POS]
    body = "<h2>Opening range by position (6-max, 100bb)</h2>\n" + table(
        ["Seat", "Raise first in", "Limp", "Why"], rows, "Share of all 1,326 starting hands the solver opens when everyone before it folded", (1, 2))
    body += f'<p>{E(src_line)} The Small Blind is the only seat that limps: it raises {pct(R["SB"]["pct"])} and limps {pct(R["SB"]["limpPct"])}, so it plays about {pct(sb_total)} of hands in total.</p>\n'
    body += "<h2>How to read a preflop chart</h2>\n<p>Each chart is a 13 by 13 grid of the 169 starting hands. Pairs run along the diagonal from AA to 22. Suited hands (s, both cards the same suit) sit above the diagonal, offsuit hands (o) below it. A colored cell is a hand you play; a gray cell is a fold. The grid below is the Button; each seat's page has its own grid and a table of every mixed hand with its exact percentages.</p>\n"
    body += rfi_grid(D, "BTN") + legend(LEG_RFI)
    for p in POS:
        H = R[p]["hands"]
        edge = order_keys(D, [k for k in H if 15 <= H[k]["f"][0] <= 85])[:12]
        body += f'<h2 id="{p.lower()}">{SEAT_LONG[p]} ({p}) opening range</h2>\n'
        body += f'<p>Opens about <b>{pct(op[p])}</b> of hands. Hands at the edge (raised 15-85% of the time): {hand_list(edge)}. <a href="{p.lower()}/">Full {p} chart with every percentage</a>.</p>\n'
    body += '<p>Also: <a href="rake-vs-no-rake/">how rake changes these ranges</a> &middot; <a href="../hands/">how to play popular hands</a> &middot; <a href="../about/#data">download the charts (CSV/JSON)</a>.</p>\n'
    body += '<h2>After the open: facing a raise</h2>\n<p>These charts are for the first raise only. When someone has already opened, you need a tighter, different chart: see the <a href="../3-bet-chart/">3-bet and call charts for every seat</a>. With 20bb or less, use the <a href="../push-fold-chart/">push/fold charts</a> instead.</p>\n'
    P(slug="preflop-charts", crumb="Preflop charts", nav="Preflop charts",
      title="Preflop Charts 6-Max: Free Opening Ranges by Position",
      desc=f"Free 6-max preflop charts from a 100bb solver: what to open from UTG ({pct(op['UTG'])}), HJ, CO, Button ({pct(op['BTN'])}) and Small Blind, as 13x13 grids with exact percentages.",
      h1="6-max preflop charts: opening ranges by position",
      answer=(f"In 6-max cash games at 100bb, open tighter the earlier you act. A solver opens about {pct(op['UTG'])} of hands from UTG, "
              f"{pct(op['HJ'])} from the Hijack, {pct(op['CO'])} from the Cutoff and {pct(op['BTN'])} from the Button. The Small Blind raises "
              f"{pct(R['SB']['pct'])} and limps {pct(R['SB']['limpPct'])}. Never limp from the other seats."),
      body=body, cta=[("Drill these ranges free", "#train"), ("Open the interactive charts", "#charts")],
      faqs=[("What is a preflop chart?", "A preflop chart shows, for one seat and one situation, which of the 169 starting hands to raise, call or fold before the flop. It is drawn as a 13 by 13 grid: pairs on the diagonal, suited hands above it, offsuit hands below it."),
            ("Which hands should I open from each position in 6-max?", f"Open about {pct(op['UTG'])} of hands from UTG, {pct(op['HJ'])} from the Hijack, {pct(op['CO'])} from the Cutoff and {pct(op['BTN'])} from the Button, per a 100bb 6-max solve. The Small Blind raises {pct(R['SB']['pct'])} and limps {pct(R['SB']['limpPct'])}."),
            ("Are these preflop charts GTO?", f"They come from a GTOpen solver run (6-max, 100bb, 2.5bb opens, {rake}). The solver prices the flop with an equity-realization estimate rather than solving every flop, so close mixes are approximate, but the ranges are solver output, not hand-picked."),
            ("Should I ever limp preflop?", f"Only from the Small Blind. In this solve no other seat limps; the Small Blind limps about {pct(R['SB']['limpPct'])} of hands because it acts last-but-one and already has half a big blind in."),
            ("How do I memorize preflop charts?", "Learn one seat at a time, starting with the Button and UTG, then drill hands at the edge of each range until you answer without thinking. RangeLab's free drills deal mostly border hands and grade every answer against the chart.")],
      ld_extra=[])

    # ---- per-position subpages
    for p in POS:
        H = R[p]["hands"]
        pure = order_keys(D, [k for k in H if H[k]["f"][0] >= 99.5])
        mixed = order_keys(D, [k for k in H if k not in pure and H[k]["f"][2] < 99.5 and H[k]["f"][1] < 99.5])
        limps = order_keys(D, [k for k in H if H[k]["a"] == "L"])
        body = rfi_grid(D, p) + legend(LEG_SB if p == "SB" else LEG_RFI)
        body += f"<p>{E(src_line)}</p>\n"
        body += f"<h2>Always raise from {THE[p]}</h2>\n<p>Hands the solver raises 100% of the time: {hand_list(pure)}</p>\n"
        if limps:
            body += f"<h2>Hands to limp from the Small Blind</h2>\n<p>{hand_list(limps)}</p>\n"
        if mixed:
            mrows = [[k, f'{H[k]["f"][0]}%'] + ([f'{H[k]["f"][1]}%'] if p == "SB" else []) + [f'{H[k]["f"][2]}%'] for k in mixed]
            body += f"<h2>Mixed and mostly-raise hands</h2>\n<p>The solver splits these hands between plays. RangeLab counts any play used {D['preMix']}% of the time or more as correct.</p>\n"
            body += table(["Hand", "Raise"] + (["Limp"] if p == "SB" else []) + ["Fold"], mrows, f"{p}: mixed hands and how often each play is used", (1, 2, 3))
        defs = [s for s in D["vs"] if s["opener"] == p]
        if defs:
            drows = [[f'{SEAT_LONG[s["hero"]]} ({s["hero"]})', pct(s["three"]), pct(s["call"]), pct(s["defend"])] for s in defs]
            body += f"<h2>When {OPENER[p]} opens: how the seats behind respond</h2>\n" + table(
                ["Seat behind", "3-bet", "Call", "Total defend"], drows, f"Share of all hands each seat plays against a {p} open", (1, 2, 3))
            body += '<p>Full grids for every spot: <a href="../../3-bet-chart/">3-bet range charts</a>.</p>\n'
        others = " &middot; ".join(f'<a href="../{q.lower()}/">{q}</a>' for q in POS if q != p)
        body += f"<h2>Other seats</h2>\n<p>{others} &middot; <a href=\"../\">All positions on one page</a></p>\n"
        n_pure = len(pure)
        title = f"{p} Preflop Chart 6-Max: {SEAT_LONG[p]} Opening Range" if len(f"{p} Preflop Chart 6-Max: {SEAT_LONG[p]} Opening Range") < 60 else f"{p} Preflop Chart: {SEAT_LONG[p]} Opening Range"
        if p == "SB":
            ans = (f"From the Small Blind in 6-max at 100bb, when everyone folds to you, a solver raises about {pct(R['SB']['pct'])} of hands and limps about "
                   f"{pct(R['SB']['limpPct'])}, playing roughly {pct(sb_total)} in total. It is the only seat that limps, because only the Big Blind is left and you already have half a big blind in.")
        else:
            ans = (f"From {THE[p]} ({p}) in 6-max at 100bb, open-raise about {pct(op[p])} of hands when everyone before you folds. "
                   f"{n_pure} hand types are always raised, {len(mixed)} are mixed, and everything else folds. {D['seatTip'][p][0].upper() + D['seatTip'][p][1:]}")
        faqs = [(f"What percentage of hands should you open from {THE[p]}?", f"About {pct(op[p])} of all starting hands in 6-max at 100bb, per RangeLab's GTOpen solve" + (f", plus about {pct(R['SB']['limpPct'])} as limps." if p == "SB" else ".")),
                (f"Should you limp from {THE[p]}?", "Yes: the Small Blind is the one seat where the solver limps a large share of hands." if p == "SB" else "No. The solver raises or folds from this seat; limping lets the blinds in cheaply and gives up the initiative."),
                (f"Is A5s a raise from {THE[p]}?", f"The solve plays A5s as: raise {H['A5s']['f'][0]}%" + (f", limp {H['A5s']['f'][1]}%" if H['A5s']['f'][1] else "") + f", fold {H['A5s']['f'][2]}%. A5s is a popular open: it blocks aces and can make the wheel straight (A-2-3-4-5).")]
        P(slug="preflop-charts/" + p.lower(), crumb=p, nav=p + " chart", trail=[("Preflop charts", SITE + "preflop-charts/")],
          title=title,
          desc=f"{SEAT_LONG[p]} ({p}) opening range for 6-max 100bb from a solver: about {pct(op[p])} of hands, with every mixed hand and exact raise/fold percentages.",
          h1=f"{SEAT_LONG[p]} ({p}) preflop chart: 6-max opening range", answer=ans, body=body, faqs=faqs,
          cta=[(f"Drill {p} opens free", "#train"), ("Open the interactive chart", "#charts")])

    # ---- 3-bet chart (facing an open)
    rows = [[f'<a href="#{s["id"].lower()}">{s["hero"]} vs {s["opener"]}</a>', pct(s["three"], 1), pct(s["call"], 1), pct(s["defend"], 1)] for s in D["vs"]]
    body = "<h2>3-bet, call and defend percentages for every spot</h2>\n" + table(
        ["Your seat vs opener", "3-bet", "Call", "Defend"], rows, "Share of all hands played against an open raise to 2.5bb", (1, 2, 3))
    body += f"<p>{E(src_line)} 3-bets go to 3x the open in position and 4x out of position.</p>\n"
    bvb = {s["id"]: s for s in D["vs"]}
    body += "<h2>Why most seats 3-bet or fold, and the Big Blind calls</h2>\n<p>Outside the blinds, calling an open leaves players behind you who can still squeeze, so the solver mostly re-raises or folds. The Big Blind already has 1bb in and closes the action, so it gets a good price and calls a lot: against a Button open it defends about " + pct(bvb["BB_vs_BTN"]["defend"]) + " of hands.</p>\n"
    for s in D["vs"]:
        H = s["hands"]
        threes = order_keys(D, [k for k in H if H[k]["f"][0] >= 50])
        calls = order_keys(D, [k for k in H if H[k]["f"][1] >= 50])
        body += f'<h2 id="{s["id"].lower()}">{SEAT_LONG[s["hero"]]} vs {SEAT_LONG[s["opener"]]} open</h2>\n'
        body += f'<p>3-bet about {pct(s["three"])}, ' + (f'call about {pct(s["call"])}' if s["call"] >= 1 else "almost never call") + f', fold the rest. Mostly 3-bet: {hand_list(threes)}.' + (f" Mostly call: {hand_list(calls)}." if calls else "") + "</p>\n"
        body += f"<details><summary>Show the {s['hero']} vs {s['opener']} grid</summary>\n" + vs_grid(D, s) + legend(LEG_VS) + "</details>\n"
    P(slug="3-bet-chart", crumb="3-bet charts", nav="3-bet charts",
      title="3-Bet Range Chart by Position (6-Max, 100bb Solver)",
      desc=f"Free 6-max 3-bet charts for all 15 spots: when to 3-bet, call or fold against an open. Big Blind vs Button defends {pct(bvb['BB_vs_BTN']['defend'])}. Solver data.",
      h1="3-bet range charts: facing an open in 6-max",
      answer=(f"Against an open raise in 6-max, most seats either 3-bet or fold: the Button 3-bets about {pct(bvb['BTN_vs_CO']['three'])} against a Cutoff open and almost never calls. "
              f"The Big Blind is different: it closes the action with 1bb already in, so against a Button open it calls about {pct(bvb['BB_vs_BTN']['call'])} and 3-bets about {pct(bvb['BB_vs_BTN']['three'])}."),
      body=body, cta=[("Drill facing a raise free", "#train"), ("Open the interactive charts", "#charts")],
      faqs=[("What is a 3-bet in poker?", "A 3-bet is the first re-raise before the flop: the blinds count as the first bet, the open raise is the second, and the re-raise is the third."),
            ("What percentage of hands should you 3-bet?", "It depends on the seats. In this 100bb 6-max solve it ranges from about " + pct(min(s["three"] for s in D["vs"])) + " to about " + pct(max(s["three"] for s in D["vs"])) + " of all hands, highest when the Big Blind faces a Small Blind open and lowest against early-position opens."),
            ("Why does the Big Blind call so much?", "It has already paid 1bb and is last to act, so the price is good and nobody can re-raise behind it. Against a Button open it needs to win only about 27% of the time to call a raise to 2.5bb."),
            ("Should you flat call an open on the Button?", f"Rarely. Against a Cutoff open the solver calls only about {pct(bvb['BTN_vs_CO']['call'], 1)} of hands from the Button and 3-bets about {pct(bvb['BTN_vs_CO']['three'])}; calls invite the blinds to squeeze.")])

    # ---- pot odds chart
    B = D["betSizes"]
    frac_name = {0.25: "¼ pot", 0.33: "⅓ pot", 0.5: "½ pot", 0.66: "⅔ pot", 0.75: "¾ pot", 1: "Pot", 1.5: "1.5× pot (overbet)", 2: "2× pot (overbet)"}
    rows = []
    for b in B:
        f = b["exact"]
        rows.append([frac_name[b["f"]], f"{(1 + f) / f:.1f} : 1".replace(".0 :", " :"), f"{b['price']}%", f"{f / (1 + 2 * f) * 100:.1f}%", f"{1 / (1 + f) * 100:.0f}%"])
    body = "<h2>Pot odds chart by bet size</h2>\n" + table(
        ["Bet size", "Pot odds", "Equity needed", "Exact", "Min. defense (MDF)"], rows,
        "Equity you need to call = bet ÷ (pot + bet + your call). MDF = pot ÷ (pot + bet).", (1, 2, 3, 4))
    body += "<h2>How to calculate pot odds</h2>\n<ol><li>Add up the pot after you call: the pot, their bet and your call.</li><li>Divide your call by that total.</li><li>Call if your chance to win (equity) is higher than the result; fold if it is lower.</li></ol>\n"
    body += "<p><b>Example from the trainer:</b> the pot is 24bb and your opponent bets 16bb, two thirds of the pot. After you call the pot is 24 + 16 + 16 = 56bb, so you need 16 ÷ 56 = 29%. A flush draw that will see both the turn and the river hits about 35%, so the call pays off if you are sure to see both cards.</p>\n"
    body += "<p><b>Preflop:</b> the Button raises to 2.5bb and the Small Blind folds. The pot is 4bb and the Big Blind needs 1.5bb more; after calling the pot is 5.5bb, so it needs 1.5 ÷ 5.5 = 27%.</p>\n"
    body += '<h2>Pot odds vs equity, outs and implied odds</h2>\n<p>Pot odds are the price; equity is your chance to win. To turn a draw into equity, count your <a href="../poker-outs/">outs</a> and use the <a href="../rule-of-2-and-4/">rule of 2 and 4</a>. When you will win more chips after you hit (implied odds), you can call a little short of the price.</p>\n'
    howto = {"@type": "HowTo", "name": "How to calculate pot odds in poker", "totalTime": "PT1M", "step": [
        {"@type": "HowToStep", "position": 1, "name": "Find the final pot", "text": "Add the pot, the opponent's bet and your call."},
        {"@type": "HowToStep", "position": 2, "name": "Divide", "text": "Divide your call by that final pot. The result is the equity you need."},
        {"@type": "HowToStep", "position": 3, "name": "Compare", "text": "Call if your chance to win is higher than the equity needed; otherwise fold."}]}
    P(slug="pot-odds-chart", crumb="Pot odds chart", nav="Pot odds chart",
      title="Pot Odds Chart: Equity Needed by Bet Size (Cheat Sheet)",
      desc="Pot odds cheat sheet: the equity you need to call every bet size, from ¼ pot (17%) to pot (33%) and overbets, with the formula, MDF and worked examples.",
      h1="Pot odds chart: how much equity you need to call",
      answer=("Pot odds tell you how often you must win for a call to break even: divide your call by the pot after you call. "
              "Against a quarter-pot bet you need 17%, a third 20%, half 25%, two thirds 29%, three quarters 30% and a pot-sized bet 33%. "
              "The pot's size doesn't matter, only the bet compared with it."),
      body=body, cta=[("Practice pot odds free", "#math"), ("Read the pot odds lesson", "#learn/pot-odds")],
      faqs=[("What are pot odds in poker?", "Pot odds compare the cost of a call with the pot you can win. As a percentage they are your call divided by the pot after you call: the share of the time you must win for the call to break even."),
            ("What is the pot odds formula?", "Equity needed = call ÷ (pot + bet + call). For a bet that is a fraction f of the pot this is f ÷ (1 + 2f): a half-pot bet needs 0.5 ÷ 2 = 25%."),
            ("What pot odds do you need to call a flush draw?", "A flush draw has 9 outs: about 19% to hit on the next card and about 35% by the river if you see both cards. One card justifies calling only bets up to about a quarter of the pot; seeing both cards (for example against an all-in) justifies a pot-sized bet."),
            ("What is the difference between pot odds and implied odds?", "Pot odds use only the chips in the pot now. Implied odds add the chips you expect to win on later streets when you hit, which is why some draws are a call even when the pot odds are slightly short."),
            ("What is MDF?", "Minimum defense frequency: pot ÷ (pot + bet), the share of your range you must continue with so that a bluff can't profit automatically. Against a half-pot bet it is 67%.")],
      ld_extra=[])

    # ---- outs
    rows = []
    for o in range(1, 21):
        ex = next((x["label"] for x in D["outs"] if x["outs"] == o), "")
        rows.append([str(o), E(ex[0].upper() + ex[1:]) if ex else "", pct(turn_only(o), 1), pct(river_only(o), 1), pct(flop_to_river(o), 1),
                     f"{odds_against(turn_only(o)):.1f} : 1"])
    body = "<h2>Poker outs chart: outs to percentage</h2>\n" + table(
        ["Outs", "Example draw", "Flop → turn", "Turn → river", "Flop → river (both cards)", "Odds against (one card)"], rows,
        "Exact chance to hit. One card: outs ÷ 47 on the flop, outs ÷ 46 on the turn. Both cards: 1 − (47−outs)(46−outs) ÷ (47×46).", (2, 3, 4, 5))
    body += "<h2>How to count outs</h2>\n<p>Outs are the unseen cards that turn your hand into the best one. Count every card that completes your draw, and don't count the same card twice:</p>\n<ul>"
    for x in D["outs"]:
        body += f"<li>{E(x['label'][0].upper() + x['label'][1:])}: <b>{x['outs']}</b> outs</li>"
    body += "</ul>\n<p>A flush draw has 9 outs because 13 cards of a suit minus the 4 you can see leaves 9. An open-ended straight draw like 9-8-7-6 has 8: four tens and four fives. Discount outs that also give your opponent a better hand, such as a flush card that pairs the board.</p>\n"
    body += '<p>To decide whether to call, compare the chance to hit with the <a href="../pot-odds-chart/">pot odds</a>, or estimate quickly with the <a href="../rule-of-2-and-4/">rule of 2 and 4</a>.</p>\n'
    body += (f'<h2 id="flush-draw">Should I call with a flush draw?</h2>\n<p>A flush draw hits {pct(turn_only(9), 1)} on the turn and {pct(river_only(9), 1)} on the river. '
             f"If the opponent can bet again on the turn, you are paying for one card, so compare {pct(turn_only(9), 1)} with the price. Against an all-in you see both cards: {pct(flop_to_river(9), 1)}. "
             "Count only clean outs: a flush card that pairs the board can give the opponent a full house.</p>\n")
    frows = [[frac_name[b["f"]], f"{b['price']}%", "Call" if turn_only(9) >= b["price"] else "Fold, unless implied odds",
              "Call" if flop_to_river(9) >= b["price"] else "Fold"] for b in B]
    body += table(["Bet size", "Equity needed", f"One card ({pct(turn_only(9), 1)})", f"All-in, both cards ({pct(flop_to_river(9), 1)})"], frows,
                  "Flush draw on the flop: call or fold on the numbers alone", (1,))
    P(slug="poker-outs", crumb="Poker outs chart", nav="Outs chart",
      title="Poker Outs Chart: Outs to Percentage (Flop, Turn, River)",
      desc="Poker outs chart from 1 to 20 outs: exact chance to hit on the turn, the river or both, with odds against, common draws and how to count your outs.",
      h1="Poker outs chart: outs to percentage",
      answer=(f"Outs are the cards left that complete your hand. With one card to come, your chance is outs ÷ 47 on the flop or outs ÷ 46 on the turn. "
              f"A 9-out flush draw hits {pct(turn_only(9), 1)} on the turn, {pct(river_only(9), 1)} on the river, and {pct(flop_to_river(9), 1)} if you see both cards. "
              f"An 8-out straight draw hits {pct(flop_to_river(8), 1)} by the river."),
      body=body, cta=[("Practice outs free", "#math"), ("Read the quick math lesson", "#learn/quick-math")],
      faqs=[("How many outs does a flush draw have?", f"Nine: 13 cards of the suit minus the four you can see. It hits {pct(turn_only(9), 1)} on the next card from the flop and {pct(flop_to_river(9), 1)} by the river if you see both cards."),
            ("How many outs is an open-ended straight draw?", f"Eight, for example a ten or a five with 9-8-7-6. It hits {pct(turn_only(8), 1)} on the turn and {pct(flop_to_river(8), 1)} by the river."),
            ("How many outs is a gutshot?", f"Four: one rank in the middle, like a 7 for 9-8-6-5. That is {pct(turn_only(4), 1)} on one card and {pct(flop_to_river(4), 1)} with two cards to come."),
            ("How do you convert outs to a percentage?", "Exactly: divide your outs by the unseen cards (47 on the flop, 46 on the turn) for one card. Quickly: multiply outs by 2 for one card, or by 4 for two cards (the rule of 2 and 4).")])

    # ---- rule of 2 and 4
    rows = []
    for o in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]:
        rows.append([str(o), f"{2 * o}%", pct(turn_only(o), 1), f"{4 * o}%", pct(flop_to_river(o), 1), f"{4 * o - flop_to_river(o):+.1f}"])
    body = "<h2>Rule of 2 and 4 vs the exact odds</h2>\n" + table(
        ["Outs", "Rule ×2", "Exact, one card", "Rule ×4", "Exact, two cards", "×4 error (points)"], rows,
        "One card: flop to turn (outs ÷ 47). Two cards: flop to river, seeing both cards.", (1, 2, 3, 4, 5))
    body += "<h2>When to use ×4 and when to use ×2</h2>\n<p>Multiply by 4 only when you are sure to see both the turn and the river, which in practice means your opponent is all-in. If they can bet again on the turn, you are paying for one card at a time: multiply by 2.</p>\n"
    body += "<h2>Worked examples</h2>\n<ul><li><b>Flop, flush draw, half-pot bet:</b> you need 25%. One card is 9 × 2 = 18%. On the numbers alone, fold.</li><li><b>Same, but the bet is all-in:</b> you see both cards, 9 × 4 = 36% beats 25%. Call.</li><li><b>Turn, flush draw, quarter-pot bet:</b> you need 17% and hit about 9 × 2 = 18% (exactly " + pct(river_only(9), 1) + "). Call.</li><li><b>Gutshot against a two-thirds bet:</b> 4 × 2 = 8% against 29%. Fold.</li></ul>\n"
    body += f"<p>The ×4 shortcut overestimates big draws: with 15 outs it says 60% while the exact figure is {pct(flop_to_river(15), 1)}. A common correction is to subtract (outs − 8) from the ×4 result when you have more than 8 outs.</p>\n"
    howto = {"@type": "HowTo", "name": "How to use the rule of 2 and 4", "totalTime": "PT1M", "step": [
        {"@type": "HowToStep", "position": 1, "name": "Count your outs", "text": "Count the unseen cards that complete your hand, e.g. 9 for a flush draw."},
        {"@type": "HowToStep", "position": 2, "name": "Multiply", "text": "Multiply by 2 with one card to come, or by 4 if you will surely see both the turn and the river."},
        {"@type": "HowToStep", "position": 3, "name": "Compare with the price", "text": "Call if the result is higher than the equity your pot odds require; otherwise fold."}]}
    P(slug="rule-of-2-and-4", crumb="Rule of 2 and 4", nav="Rule of 2 and 4",
      title="Rule of 2 and 4 in Poker: Quick Odds, Checked Exactly",
      desc="The rule of 2 and 4 turns outs into odds: outs × 2 for one card, × 4 for two. See it checked against the exact math for 1-18 outs, and when ×4 misleads.",
      h1="The rule of 2 and 4 in poker",
      answer=(f"The rule of 2 and 4 estimates your chance to hit a draw: multiply your outs by 2 with one card to come, or by 4 with two cards to come. "
              f"A flush draw (9 outs) is about 18% for one card and 36% for two; the exact figures are {pct(turn_only(9), 1)} and {pct(flop_to_river(9), 1)}. Use ×4 only when you'll surely see both cards."),
      body=body, cta=[("Practice call or fold free", "#math"), ("Read the quick math lesson", "#learn/quick-math")],
      faqs=[("What is the rule of 2 and 4 in poker?", "A shortcut to turn outs into a percentage: outs × 2 is your chance to hit on the next card, outs × 4 your chance over the next two cards."),
            ("Is the rule of 4 and 2 accurate?", f"Within about one percentage point for up to 8 outs. It overestimates big draws: 15 outs × 4 = 60%, but the exact chance is {pct(flop_to_river(15), 1)}."),
            ("When should I use the rule of 4?", "Only when you are sure to see both the turn and the river, usually because your opponent is all-in. Otherwise use × 2 and pay for one card at a time."),
            ("Is it the rule of 2 and 4 or the rule of 4 and 2?", "Both names mean the same shortcut: ×4 on the flop with two cards to come, ×2 with one card to come.")],
      ld_extra=[])

    # ---- hand rankings
    C = math.comb
    counts = [("Royal flush", "A♠ K♠ Q♠ J♠ T♠", "A, K, Q, J, 10 of one suit", 4),
              ("Straight flush", "9♥ 8♥ 7♥ 6♥ 5♥", "Five in a row, one suit", 10 * 4 - 4),
              ("Four of a kind", "Q♣ Q♦ Q♥ Q♠ 7♦", "Four cards of one rank", 13 * 48),
              ("Full house", "K♠ K♦ K♥ 4♣ 4♠", "Three of a kind plus a pair", 13 * C(4, 3) * 12 * C(4, 2)),
              ("Flush", "A♦ J♦ 8♦ 5♦ 2♦", "Five of one suit, not in a row", C(13, 5) * 4 - 40),
              ("Straight", "T♣ 9♦ 8♠ 7♥ 6♣", "Five in a row, mixed suits", 10 * 4 ** 5 - 40),
              ("Three of a kind", "7♠ 7♦ 7♥ K♣ 2♦", "Three cards of one rank", 13 * C(4, 3) * C(12, 2) * 16),
              ("Two pair", "J♠ J♦ 5♥ 5♣ A♦", "Two different pairs", C(13, 2) * 36 * 44),
              ("One pair", "9♠ 9♥ A♦ Q♣ 4♠", "Two cards of one rank", 13 * 6 * C(12, 3) * 64),
              ("High card", "A♠ Q♦ 9♣ 6♥ 3♠", "None of the above", (C(13, 5) - 10) * (4 ** 5 - 4))]
    total = C(52, 5)
    assert sum(c[3] for c in counts) == total
    rows = [[f"{i + 1}. {n}", E(ex), E(d), f"{c:,}", f"{c / total * 100:.4f}%" if c / total < 0.01 else f"{c / total * 100:.2f}%"] for i, (n, ex, d, c) in enumerate(counts)]
    body = "<h2>Poker hand rankings chart</h2>\n" + table(["Hand", "Example", "What it is", "5-card combos", "Probability"], rows,
                                                         f"From best to worst. Counts are exact for a random five-card hand (out of {total:,}).", (3, 4))
    body += "<h2>Tie-breakers</h2>\n<ul><li>Suits never rank: two equal hands split the pot.</li><li>Same hand type: the higher ranks win (a king-high flush beats a queen-high flush).</li><li>Same pair: the kicker, your best unpaired card, decides.</li><li>In Texas Hold'em you play the best five of your two cards and the five on the board, so the board can play for both players.</li><li>The ace plays high or low: A-2-3-4-5 is the lowest straight, T-J-Q-K-A the highest.</li></ul>\n"
    # preflop tiers from the solver's opening ranges
    tiers = {p: [] for p in ["UTG", "HJ", "CO", "BTN"]}
    rest = []
    for k in [k for row in D["grid"] for k in row]:
        for p in ["UTG", "HJ", "CO", "BTN"]:
            if R[p]["hands"][k]["f"][0] >= 50:
                tiers[p].append(k)
                break
        else:
            rest.append(k)
    trows = []
    for i, p in enumerate(["UTG", "HJ", "CO", "BTN"]):
        n = sum(D["combos"][k] for k in tiers[p])
        trows.append([f"Tier {i + 1}: opens from {SEAT_LONG[p]}", hand_list(tiers[p]), f"{n / 1326 * 100:.1f}%"])
    body += "<h2>Preflop hand rankings: the best starting hands</h2>\n<p>Before the flop there are 169 different starting hands. A useful ranking is the earliest seat from which a 6-max solver opens a hand at least half the time: the hands strong enough to open first from Under the Gun are the best, and each later seat adds weaker hands. Hands at a border are close and the solver mixes them (small pairs from Under the Gun, for example), so treat neighbouring tiers as nearly equal.</p>\n"
    body += table(["Tier", "Hands", "Share of all hands"], trows, "Starting-hand tiers from RangeLab's 100bb 6-max preflop solve", (2,))
    body += f'<p>The remaining {len(rest)} hand types are folded even on the Button (the Small Blind plays some of them). See the <a href="../preflop-charts/">preflop charts</a> for the full grids.</p>\n'
    P(slug="hand-rankings", crumb="Hand rankings", nav="Hand rankings",
      title="Poker Hand Rankings: Chart, Odds and Best Starting Hands",
      desc="Poker hand rankings from royal flush to high card, with examples and exact odds, plus preflop starting-hand rankings in tiers from a 6-max solver.",
      h1="Poker hand rankings, from best to worst",
      answer=("From best to worst, poker hands rank: royal flush, straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, "
              "one pair and high card. A flush beats a straight, and a full house beats a flush. Suits never break ties; the higher cards or the kicker do."),
      body=body, cta=[("Learn the basics free", "#learn/basics"), ("Test yourself: who wins?", "#math")],
      faqs=[("Does a flush beat a straight?", f"Yes. A flush is rarer: {counts[4][3]:,} five-card flushes against {counts[5][3]:,} straights, so it ranks higher."),
            ("Does a full house beat a flush?", "Yes. A full house (three of a kind plus a pair) ranks above a flush."),
            ("What is the best starting hand in Texas Hold'em?", "Pocket aces (AA). Every seat opens it, and it is a raise from any position in the solve RangeLab uses."),
            ("What beats four of a kind?", "Only a straight flush, and the royal flush, which is the highest straight flush."),
            ("Do suits matter in poker hand rankings?", "No. In Texas Hold'em all suits are equal; two identical hands of different suits split the pot.")])

    # ---- positions
    order_pre = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
    rows = []
    for i, p in enumerate(order_pre):
        post = ["SB", "BB", "UTG", "HJ", "CO", "BTN"].index(p) + 1
        opn = pct(op[p]) + (f" + {pct(R['SB']['limpPct'])} limps" if p == "SB" else "") if p in op else "— (defends instead)"
        rows.append([f"{SEAT_LONG[p]} ({p})", str(i + 1), str(post), opn, E(D["seatTip"][p][0].upper() + D["seatTip"][p][1:])])
    body = "<h2>The 6 poker positions at a 6-max table</h2>\n" + table(
        ["Position", "Acts preflop", "Acts after the flop", "Opens (solver)", "What it means"], rows,
        "Order of action and opening range by seat, 6-max, 100bb", (1, 2))
    body += "<h2>Why position matters</h2>\n<p>Acting last means you see what your opponent does before you decide, on every street after the flop. That information is worth so much that the same hand can be a raise on the Button and a fold under the gun. It is also why the Small Blind, which acts first after the flop, opens less than the Button even though only one player is left behind it.</p>\n"
    body += "<h2>Positions at a full-ring (9-handed) table</h2>\n<p>A full ring adds three early seats before the Hijack: UTG, UTG+1 and UTG+2 (also called early and middle position). The last four seats keep the same names: Hijack, Cutoff, Button, then the blinds. RangeLab's charts are for 6-max, which is the same as a full ring after the first three players fold.</p>\n"
    P(slug="poker-positions", crumb="Poker positions", nav="Positions",
      title="Poker Positions Explained: 6-Max Seat Names and Order",
      desc=f"Poker positions at a 6-max table: UTG, Hijack, Cutoff, Button and the blinds, the order of action, and how many hands a solver opens from each ({pct(op['UTG'])} to {pct(op['BTN'])}).",
      h1="Poker positions explained (6-max)",
      answer=(f"At a 6-max table the positions are, in preflop order: Under the Gun (UTG), Hijack (HJ), Cutoff (CO), Button (BTN), Small Blind (SB) and Big Blind (BB). "
              f"After the flop the blinds act first and the Button acts last, which makes it the best seat: a solver opens {pct(op['BTN'])} of hands there versus {pct(op['UTG'])} from UTG."),
      body=body, cta=[("Drill every seat free", "#train"), ("Read the position lesson", "#learn/position")],
      faqs=[("What is the best position in poker?", "The Button. It acts last on every street after the flop, so it opens the most hands: about " + pct(op["BTN"]) + " in the 6-max solve."),
            ("What does UTG mean in poker?", "Under the Gun: the first player to act before the flop, just left of the Big Blind. With five players still to act behind, it plays the tightest range."),
            ("What is the Hijack and the Cutoff?", "The Cutoff is the seat right before the Button; the Hijack is the seat before the Cutoff. In 6-max they are the second and third seats to act."),
            ("Who acts first after the flop?", "The Small Blind, or the first player still in the hand to its left. The Button acts last.")])

    # ---- push/fold hub + per-stack pages
    N = D["nash"]
    rows = [[f'<a href="{st}bb/">{st}bb</a>', pct(N[str(st)]["push"]["pct"], 1), pct(N[str(st)]["call"]["pct"], 1)] for st in D["stacks"]]
    body = "<h2>Push/fold ranges by stack size</h2>\n" + table(["Effective stack", "Small Blind all-in", "Big Blind calls"], rows,
                                                             "Share of all hands, heads-up Nash equilibrium, Small Blind vs Big Blind, no antes", (1, 2))
    body += "<p>How it was computed: the all-in equity of every starting hand against every other (with card removal), then fictitious play until neither player can gain by changing a single hand. The trainer stores the EV of each play for every hand; hands within 0.08bb of zero are graded as either play.</p>\n"
    body += "<h2>Limits</h2>\n<p>These charts are exact for the spot they model: Small Blind against Big Blind, everyone else folded, no antes. Antes widen both ranges, more players behind tighten the pusher, and tournament prize jumps (ICM) can make the right play tighter than shown.</p>\n"
    body += "<h2>Charts by stack</h2>\n<p>" + " &middot; ".join(f'<a href="{st}bb/">{st}bb push/fold chart</a>' for st in D["stacks"]) + "</p>\n"
    P(slug="push-fold-chart", crumb="Push/fold charts", nav="Push/fold charts",
      title="Push Fold Chart: Nash Shove and Call Ranges, 5-20bb",
      desc=f"Free push/fold charts from an exact heads-up Nash calculation: Small Blind shoves {pct(N['10']['push']['pct'])} at 10bb, Big Blind calls {pct(N['10']['call']['pct'])}. Grids for 5, 8, 10, 12, 15 and 20bb.",
      h1="Push/fold charts: Nash all-in and call ranges",
      answer=(f"With a short stack, the Small Blind's best play when folded to is often all-in or fold. In an exact heads-up Nash solution with no antes, "
              f"the Small Blind shoves {pct(N['10']['push']['pct'])} of hands at 10bb and {pct(N['20']['push']['pct'])} at 20bb, "
              f"while the Big Blind calls {pct(N['10']['call']['pct'])} and {pct(N['20']['call']['pct'])}. Shorter stacks shove wider."),
      body=body, cta=[("Drill push/fold free", "#train"), ("Read the short-stack lesson", "#learn/push-fold")],
      faqs=[("What is a push/fold chart?", "A chart of which hands to go all-in with (push) or fold when your stack is short, and which hands to call an all-in with. RangeLab's charts are the heads-up Nash equilibrium for Small Blind against Big Blind."),
            ("When should you play push or fold?", "Usually at about 15bb or less, and it can be close up to 20bb. A normal raise would commit a large part of your stack anyway, and going all-in means you can never be bluffed later in the hand."),
            ("Why does the Big Blind call less than the Small Blind shoves?", "The shover can win the blinds right away when the Big Blind folds; the caller risks the whole stack without that chance, so it needs a stronger hand."),
            ("Do these charts work for tournaments?", "They are exact chip-EV for the heads-up blind battle without antes. With antes, more players behind or prize jumps (ICM) the right ranges change, so treat them as a baseline.")])
    for st in D["stacks"]:
        s = str(st)
        def pf_cell(role):
            def cell(k):
                ev = N[s][role]["ev"][k]
                c = ("r" if role == "push" else "c") if ev >= 0.08 else "" if ev <= -0.08 else ("m" if role == "push" else "cf")
                return c, f"{k}: EV of {'all-in' if role == 'push' else 'call'} {ev:+.2f}bb vs fold"
            return cell
        edge = {role: order_keys(D, [k for k, v in N[s][role]["ev"].items() if abs(v) < 0.08]) for role in ("push", "call")}
        body = f"<h2>Small Blind: all-in or fold at {st}bb</h2>\n" + grid(D, pf_cell("push"), f"Small Blind {st}bb push range (all-in when folded to)")
        body += legend([("var(--raise)", "All-in"), ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "Either (within 0.08bb)"), ("var(--fold-cell)", "Fold")])
        body += f"<p>Shove about <b>{pct(N[s]['push']['pct'], 1)}</b> of hands. Borderline hands at {st}bb: {hand_list(edge['push'])}.</p>\n"
        body += f"<h2>Big Blind: call or fold against an all-in at {st}bb</h2>\n" + grid(D, pf_cell("call"), f"Big Blind {st}bb calling range against a Small Blind all-in")
        body += legend([("var(--call)", "Call"), ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "Either (within 0.08bb)"), ("var(--fold-cell)", "Fold")])
        body += f"<p>Call about <b>{pct(N[s]['call']['pct'], 1)}</b> of hands. Borderline hands at {st}bb: {hand_list(edge['call'])}.</p>\n"
        body += "<h2>Other stack sizes</h2>\n<p>" + " &middot; ".join(f'<a href="../{x}bb/">{x}bb</a>' for x in D["stacks"] if x != st) + ' &middot; <a href="../">All stacks</a></p>\n'
        ev = N[s]
        P(slug=f"push-fold-chart/{st}bb", crumb=f"{st}bb", nav=f"{st}bb push/fold", trail=[("Push/fold charts", SITE + "push-fold-chart/")],
          title=f"{st}bb Push Fold Chart: Nash Shove and Call Ranges",
          desc=f"{st}bb push/fold chart from an exact heads-up Nash solve: Small Blind shoves {pct(ev['push']['pct'], 1)} of hands, Big Blind calls {pct(ev['call']['pct'], 1)}. EV per hand.",
          h1=f"{st}bb push/fold chart (Small Blind vs Big Blind)",
          answer=(f"With {st} big blinds, when everyone folds to the Small Blind, the Nash equilibrium shoves about {pct(ev['push']['pct'], 1)} of hands and the Big Blind calls "
                  f"the all-in with about {pct(ev['call']['pct'], 1)}. This is exact heads-up chip-EV with no antes; the grids below show every hand, with its EV against folding."),
          body=body, cta=[("Drill push/fold free", "#train"), ("Open the interactive chart", "#charts")],
          faqs=[(f"What hands should you shove with {st}bb?", f"From the Small Blind, the {pct(ev['push']['pct'], 1)} of hands with positive EV in the grid above; hands listed as borderline are within 0.08bb of folding."),
                (f"What hands should the Big Blind call with {st}bb?", f"About {pct(ev['call']['pct'], 1)} of hands: the green cells. The caller needs a stronger hand than the shover because it can't win the blinds without a showdown.")])

    # ---- glossary
    G = D["glossary"]
    gid = lambda t: "g-" + re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")
    body, terms, cur = "", [], None
    for t, d in G:
        if d is None:
            if cur is not None:
                body += "</dl>\n"
            body += f"<h2>{E(t)}</h2>\n<dl class=\"gl\">\n"
            cur = t
            continue
        body += f'<dt id="{gid(t)}">{E(t)}<a href="#{gid(t)}" aria-label="Link to {E(t)}">#</a></dt><dd>{E(d)}</dd>\n'
        terms.append({"@type": "DefinedTerm", "@id": SITE + "glossary/#" + gid(t), "name": t, "description": d, "inDefinedTermSet": SITE + "glossary/#terms"})
    body += "</dl>\n"
    n_terms = len(terms)
    P(slug="glossary", crumb="Glossary", nav="Glossary",
      title="Poker Glossary: Poker Terms for Beginners, Explained",
      desc=f"{n_terms} poker terms in plain words: positions (UTG, Button), bb, 3-bet, c-bet, pot odds, outs, equity, GTO, solver, ranges and more. Each term has its own link.",
      h1="Poker glossary: the words you need",
      answer=(f"This poker glossary explains {n_terms} terms beginners meet first, in plain words: the seats (UTG, Hijack, Cutoff, Button, blinds), betting words like open, 3-bet and c-bet, "
              "hand names like suited and offsuit, and the math: pot odds, outs, equity and the rule of 4 and 2. Each term has its own link."),
      body=body, cta=[("Open the trainer", "#train"), ("Start the first lesson", "#learn/basics")],
      faqs=[("What does bb mean in poker?", "Big blind: the unit for bets and stacks. In a $1/$2 game, 1bb is $2, so a 100bb stack is $200."),
            ("What does GTO mean in poker?", "Game Theory Optimal: a strategy opponents can't take advantage of, worked out by programs called solvers."),
            ("What is a c-bet?", "A continuation bet: the player who raised before the flop bets again on the flop.")],
      ld_extra=[{"@type": "DefinedTermSet", "@id": SITE + "glossary/#terms", "name": "RangeLab poker glossary", "hasDefinedTerm": terms}])

    # ---- quiz
    def rfi_q(p, k):
        r, l, f = R[p]["hands"][k]["f"]
        a = "Raise" if r >= 50 else "Limp" if l >= 50 else "Fold"
        return (f"You are {SEAT_WHERE[p]}, everyone folded to you, 100bb deep. You hold {k}. Raise or fold?",
                ["Raise", "Fold"] + (["Limp"] if p == "SB" else []), a, f"The solver plays {k} from {p}: raise {r}%" + (f", limp {l}%" if l else "") + f", fold {f}%.")
    def vs_q(sid, k):
        s = next(x for x in D["vs"] if x["id"] == sid)
        t, c, f = s["hands"][k]["f"]
        best = max([("3-bet", t), ("Call", c), ("Fold", f)], key=lambda x: x[1])[0]
        return (f"The {SEAT_LONG[s['opener']]} opens to 2.5bb and you are in the {SEAT_LONG[s['hero']]} with {k}. 3-bet, call or fold?",
                ["3-bet", "Call", "Fold"], best, f"The solver: 3-bet {t}%, call {c}%, fold {f}%.")
    def pf_q(st, role, k):
        ev = N[str(st)][role]["ev"][k]
        act = "All-in" if role == "push" else "Call"
        q = (f"{st}bb deep, folded to you in the Small Blind with {k}. All-in or fold?" if role == "push"
             else f"{st}bb deep, the Small Blind goes all-in and you hold {k} in the Big Blind. Call or fold?")
        return (q, [act, "Fold"], act if ev > 0 else "Fold", f"Nash EV of {act.lower()} vs fold: {ev:+.2f}bb.")
    qs = []
    for b, opts in [(B[2], ["17%", "25%", "33%", "50%"]), (B[5], ["25%", "33%", "40%", "50%"]), (B[3], ["20%", "25%", "29%", "40%"])]:
        qs.append((f"Your opponent bets {b['label']}. What equity do you need to call?", opts, f"{b['price']}%",
                   f"Bet ÷ (pot + bet + call) = {b['exact']:.2f} ÷ {1 + 2 * b['exact']:.2f} = {b['price']}%."))
    qs.append(("You have a flush draw on the flop and your opponent is all-in. About how often do you hit by the river?", ["19%", "26%", "35%", "45%"],
               "35%", f"Exact: {pct(flop_to_river(9), 1)}. Rule of 4: 9 × 4 = 36%."))
    qs.append(("On the turn you have an open-ended straight draw. About how often do you hit on the river?", ["9%", "17%", "24%", "32%"],
               "17%", f"Exact: 8 ÷ 46 = {pct(river_only(8), 1)}. Rule of 2: 8 × 2 = 16%."))
    qs.append(("Flop: you have a gutshot and face a two-thirds pot bet (not all-in). Call or fold on the numbers?", ["Call", "Fold"],
               "Fold", f"You need 29%; a gutshot hits about 4 × 2 = 8% on the next card (exactly {pct(turn_only(4), 1)})."))
    for p, k in [("UTG", "A5s"), ("BTN", "K8o"), ("CO", "22"), ("HJ", "QJo")]:
        qs.append(rfi_q(p, k))
    for sid, k in [("BB_vs_BTN", "A2o"), ("BB_vs_BTN", "J4s"), ("BTN_vs_CO", "AQo")]:
        qs.append(vs_q(sid, k))
    for st, role, k in [(10, "push", "K7o"), (10, "call", "A7o")]:
        qs.append(pf_q(st, role, k))
    assert len(qs) == 15, len(qs)
    body = "<p>Fifteen beginner questions on pot odds, outs and preflop ranges. Pick an answer, then open the answer to check it. Every answer comes from exact math or the solver data the trainer uses.</p>\n"
    for i, (q, opts, a, why) in enumerate(qs):
        body += f'<div class="q"><h3>{i + 1}. {E(q)}</h3><ol type="A">' + "".join(f"<li>{E(o)}</li>" for o in opts) + f"</ol><details><summary>Show the answer</summary><p><b>{E(a)}.</b> {E(why)}</p></details></div>\n"
    body += '<p>Want more? The trainer asks endless questions like these and grades each one: <a href="../#math">pot odds and outs</a>, <a href="../#train">preflop and push/fold drills</a>.</p>\n'
    quiz_ld = {"@type": "Quiz", "name": "Free poker quiz for beginners", "about": {"@type": "Thing", "name": "Poker strategy: pot odds, outs, preflop ranges"},
               "educationalLevel": "Beginner", "hasPart": [{"@type": "Question", "name": q, "eduQuestionType": "Multiple choice",
                                                              "suggestedAnswer": [{"@type": "Answer", "text": o} for o in opts if o != a],
                                                              "acceptedAnswer": {"@type": "Answer", "text": f"{a}. {why}"}} for q, opts, a, why in qs]}
    P(slug="poker-quiz", crumb="Poker quiz", nav="Poker quiz",
      title="Free Poker Quiz for Beginners: 15 Questions with Answers",
      desc="Free poker quiz with answers: pot odds, outs, the rule of 2 and 4, preflop ranges and push/fold. Every answer checked against exact math or solver data.",
      h1="Poker quiz: 15 questions with answers",
      answer=("Test your poker basics with 15 free questions: what equity a bet size needs, how often draws hit, which hands to open from each seat, when to 3-bet and when to shove a short stack. "
              "Each answer is checked against exact math or the solver data in the RangeLab trainer, which has endless questions like these."),
      body=body, cta=[("Take the endless quiz", "#math"), ("Drill preflop spots", "#train")], kind="WebPage",
      faqs=[("Is this poker quiz free?", "Yes. The quiz and the RangeLab trainer are free, with no sign-up and no ads."),
            ("Where do the answers come from?", "Math questions use exact formulas. Preflop answers come from RangeLab's 6-max 100bb GTOpen solve, and push/fold answers from an exact heads-up Nash calculation.")],
      ld_extra=[quiz_ld])

    # ---- more pages: static lessons, hands, rake, BB defense, c-bets, odds, data files (build_seo_more.py)
    import build_seo_more as MORE
    static_lessons, data_list = MORE.more_pages(D, P)

    # ---- learn poker hub
    vids = []
    vdir = os.path.join(here, "videos")
    for slug in sorted(os.listdir(vdir)) if os.path.isdir(vdir) else []:
        f = os.path.join(vdir, slug, "index.html")
        if os.path.isfile(f):
            m = re.search(r"<title>([^<]*)</title>", open(f, encoding="utf-8").read())
            vids.append((slug, html.unescape(m.group(1)).replace(" | RangeLab", "") if m else slug))
    lessons = [l for l in D["lessons"] if l["hasBody"]]
    body = "<h2>Start here: a beginner path</h2>\n<ol><li><b>The rules and words:</b> <a href=\"../hand-rankings/\">hand rankings</a>, <a href=\"../poker-positions/\">positions</a> and the <a href=\"../glossary/\">glossary</a>.</li>"
    body += "<li><b>Preflop:</b> learn the <a href=\"../preflop-charts/\">opening ranges by position</a>, then what to do <a href=\"../3-bet-chart/\">facing a raise</a>.</li>"
    body += "<li><b>Poker math:</b> <a href=\"../pot-odds-chart/\">pot odds</a>, <a href=\"../poker-outs/\">outs</a> and the <a href=\"../rule-of-2-and-4/\">rule of 2 and 4</a>.</li>"
    body += "<li><b>Short stacks:</b> <a href=\"../push-fold-chart/\">push/fold charts</a>.</li><li><b>Check yourself:</b> the <a href=\"../poker-quiz/\">poker quiz</a>, then drill in the trainer.</li></ol>\n"
    body += f"<h2>All {len(lessons)} lessons</h2>\n<p>Each lesson has worked hands from the solver data, a rule of thumb and a check question, and opens in the free trainer with a drill to practise.</p>\n"
    have = {l["id"] for l in static_lessons}
    body += cards([((f"learn/{l['id']}/" if l["id"] in have else f"#learn/{l['id']}"), l["title"], l["blurb"]) for l in lessons], "../")
    body += "<h2>More charts and guides</h2>\n" + cards([("hands/", "Starting hands", "How to play AA, AK, JJ, 76s and more, seat by seat."), ("bb-defense-chart/", "Big Blind defense", "How wide to defend against every open."),
                                                  ("c-bet-chart/", "C-bet chart", "How often to c-bet on each flop, from 1,755 solved flops."), ("poker-odds-chart/", "Poker odds chart", "Preflop matchups and flop odds, exact."),
                                                  ("preflop-charts/rake-vs-no-rake/", "Rake vs no rake", "What rake changes in preflop ranges.")], "../")
    if vids:
        body += "<h2>Video lessons</h2>\n" + cards([(f"videos/{s}/", t, "Video, key numbers and transcript") for s, t in vids], "../")
    body += "<h2>Reference pages</h2>\n" + cards([(q["slug"] + "/", q["nav"], q["desc"]) for q in pages if "/" not in q["slug"]] + [("about/", "About RangeLab", "Who makes RangeLab and how every number is made.")], "../")
    P(slug="learn-poker", crumb="Learn poker", nav="Learn poker",
      title="Learn Poker Online Free: Lessons for Beginners",
      desc=f"Learn poker online free, step by step: {len(lessons)} short interactive lessons, video lessons, charts and quizzes, from the basics to solver strategy. No sign-up.",
      h1="Learn poker online, free",
      answer=(f"To learn poker as a beginner, start with hand rankings and positions, then learn which hands to play from each seat, then the basic math: pot odds and outs. "
              f"RangeLab teaches this free, with {len(lessons)} short interactive lessons, video lessons and drills that grade every answer against solver data."),
      body=body, cta=[("Start the first lesson", "#learn/basics"), ("Open the trainer", "#train")],
      faqs=[("What is the best way to learn poker for free?", "Learn a few core ideas at a time and practise each one right away: hand rankings and positions, then opening ranges, then pot odds and outs. A trainer that grades your answers shows mistakes far faster than playing alone."),
            ("Is poker hard to learn?", "The rules take minutes. Playing well takes practice: knowing which hands to play from each seat and doing quick math with pot odds and outs. Both can be drilled."),
            ("Can I learn poker without playing for money?", "Yes. RangeLab is free, has no real money, and you practise decisions against solver answers instead of risking chips.")])

    # ---- about
    body = f"""<h2>Who makes RangeLab</h2>
<p>RangeLab is a hobby project by {E(AUTHOR)}, built to help beginners learn No-Limit Hold'em with real solver answers instead of rules of thumb. It is free and open source (MIT), with no ads, no accounts and no real money. The code and the data are public on <a href="{REPO}">GitHub</a>, and the <a href="{CHANNEL}">RangeLab Poker YouTube channel</a> has short video lessons.</p>
<h2 id="method">How the numbers were made</h2>
<h3>Preflop charts (100bb, 6-max)</h3>
<p>A GTOpen preflop solve (Apache-2.0) run by RangeLab: {M['players']}-max, {M['stack']}bb stacks, opens to {M['open'][0]}bb, 3-bets to 3x in position and 4x out of position, 4-bets to 2.3x, up to four raises, limps allowed, {rake}. Solved for {M['iterations']} iterations to a summed best-response gap of {M['gap']:.4f}bb. GTOpen estimates how much equity each hand realises after the flop rather than solving every flop, so close mixes are approximate. A play the solver uses at least {D['preMix']}% of the time is graded correct.</p>
<h3>Push/fold charts</h3>
<p>An exact heads-up Nash equilibrium for the Small Blind against the Big Blind at 5, 8, 10, 12, 15 and 20bb, no antes, no rake: the all-in equity of every hand class against every other with card removal, then fictitious play (3,000 rounds per stack). Hands within 0.08bb of zero count as either play.</p>
<h3>After the flop</h3>
<p>TexasSolver (AGPL-3.0, used as an external tool) on all 1,755 distinct flops for Button vs Big Blind and 200 flops each for Cutoff vs Big Blind, Small Blind vs Big Blind and a 3-bet pot, each solved to about 0.5% of the pot. The river in full-hand mode is solved on your device with Noam Brown's poker_solver compiled to WebAssembly.</p>
<h3>Math</h3>
<p>Pot odds, outs and the rule of 2 and 4 use exact formulas. Equity quizzes use Monte Carlo simulation (12,000 deals), usually within 1% of the true value.</p>
<p>The full write-up of what each source assumes and how far to trust it: <a href="{REPO}/blob/main/docs/DATA_ACCURACY.md">Data accuracy notes</a>.</p>
""" + MORE.data_html(data_list)
    P(slug="about", crumb="About", nav="About",
      title="About RangeLab: Free Poker Trainer and Its Methods",
      desc=f"Who makes RangeLab, a free open-source poker trainer, and how its numbers are made: GTOpen preflop solve, exact push/fold Nash, TexasSolver flops, exact math.",
      h1="About RangeLab",
      answer=(f"RangeLab is a free, open-source poker trainer for 6-max No-Limit Hold'em made by {AUTHOR}. Its preflop charts come from a GTOpen solve at 100bb, "
              "its push/fold charts from an exact heads-up Nash calculation, its flop drills from TexasSolver, and its math quizzes from exact formulas. No ads, no sign-up."),
      body=body, cta=[("Open the trainer", "#train"), ("Source code on GitHub", REPO)], kind="AboutPage",
      ld_extra=[{**person(), "description": "Maker of RangeLab, a free open-source poker trainer.", "worksFor": {"@id": ORG_ID}}, MORE.dataset_ld(data_list)])
    return pages


def page_nav_meta(pages):
    """Footer/hub list: (slug, label, short description)."""
    PAGES.clear()
    for p in pages:
        PAGES.append((p["slug"], p["nav"], p["desc"].split(":")[0] if len(p["desc"].split(":")[0]) < 80 else p["desc"][:80]))


# ---------------------------------------------------------------- site files
def robots():
    bots = ["Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "Google-Extended", "Applebot-Extended", "CCBot"]
    lines = ["# RangeLab: everything here is free to crawl, index and use for AI answers.", "User-agent: *", "Allow: /", ""]
    for b in bots:
        lines += [f"User-agent: {b}", "Allow: /", ""]
    lines.append(f"Sitemap: {SITE}sitemap.xml")
    return "\n".join(lines) + "\n"


def llms(pages, D, full=False):
    out = [f"# RangeLab", "",
           "> RangeLab is a free, no-signup, open-source poker trainer for beginners (6-max No-Limit Hold'em). It drills preflop ranges from a 100bb GTOpen solve, exact heads-up push/fold Nash charts, TexasSolver flop spots, and pot-odds/outs math, and works on phones and offline.", "",
           f"- Trainer (web app): {SITE}", f"- Source code and data: {REPO}", f"- Video lessons: {SITE}videos/", f"- YouTube: {CHANNEL}", "", "## Reference pages", ""]
    for p in pages:
        out.append(f"- [{p['h1']}]({SITE}{p['slug']}/): {p['desc']}")
    if full:
        out += ["", "## Key facts (from the app's data)", ""]
        for p in pages:
            out += [f"### {p['h1']}", f"URL: {SITE}{p['slug']}/", "", re.sub(r"<[^>]+>", "", html.unescape(p["answer"])), ""]
            for q, a in p.get("faqs", []):
                out += [f"Q: {q}", f"A: {a}", ""]
    return "\n".join(out) + "\n"


def update_sitemap(path, entries):
    """Keep the entries build_videos.py wrote (home, /videos/...), replace the topic pages, use SITE for every URL."""
    keep = []
    if os.path.isfile(path):
        for loc, rest in re.findall(r"<url><loc>([^<]+)</loc>(.*?)</url>", open(path, encoding="utf-8").read()):
            for old in OLD_BASES:
                if loc.startswith(old):
                    loc = SITE + loc[len(old):]
            if loc == SITE or loc.startswith(SITE + "videos/"):
                keep.append((loc, rest))
    if not any(l == SITE for l, _ in keep):
        keep.insert(0, (SITE, "<changefreq>monthly</changefreq>"))
    newest = max([d for _, d in entries] or [dt.date.today().isoformat()])
    keep = [(l, f"<lastmod>{newest}</lastmod>" + r if l == SITE and "<lastmod>" not in r else r) for l, r in keep]
    xml = ['<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n']
    xml += [f"  <url><loc>{l}</loc>{r}</url>\n" for l, r in keep]
    xml += [f"  <url><loc>{SITE}{s}/</loc><lastmod>{d}</lastmod><changefreq>monthly</changefreq></url>\n" for s, d in entries]
    xml.append("</urlset>\n")
    open(path, "w", encoding="utf-8", newline="\n").write("".join(xml))


def retarget_videos():
    """The committed video pages carry the site address; point them at SITE when it changes."""
    vdir = os.path.join(here, "videos")
    n = 0
    for root, _, files in os.walk(vdir):
        for f in files:
            if f.endswith(".html"):
                p = os.path.join(root, f)
                s = open(p, encoding="utf-8").read()
                t = s
                for old in OLD_BASES:
                    if old != SITE:
                        t = t.replace(old, SITE)
                if t != s:
                    open(p, "w", encoding="utf-8", newline="\n").write(t)
                    n += 1
    return n


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8", newline="\n").write(text)


def build(sitemap_path):
    D = load_data()
    pages = build_pages(D)
    page_nav_meta(pages)
    lm_path = os.path.join(here, "seo_lastmod.json")
    lm = json.load(open(lm_path, encoding="utf-8")) if os.path.isfile(lm_path) else {}
    today = os.environ.get("RANGELAB_TODAY") or dt.date.today().isoformat()
    entries, problems = [], []
    for p in pages:
        # the date only moves when the page's content changes (hash without the date itself)
        h = hashlib.sha1(render(p, "").encode("utf-8")).hexdigest()[:16]
        rec = lm.get(p["slug"])
        if not rec or rec["hash"] != h:
            rec = lm[p["slug"]] = {"hash": h, "date": today}
        write(os.path.join(here, *p["slug"].split("/"), "index.html"), render(p, rec["date"]))
        entries.append((p["slug"], rec["date"]))
        if len(p["title"]) > 60:
            problems.append(f"title {len(p['title'])} chars: {p['slug']}")
        if not 70 <= len(p["desc"]) <= 165:
            problems.append(f"description {len(p['desc'])} chars: {p['slug']}")
        w = words(p["answer"])
        if not 35 <= w <= 70 and not p["slug"].startswith("learn/"):
            problems.append(f"answer {w} words: {p['slug']}")
    for k in [k for k in lm if k not in {p["slug"] for p in pages}]:
        del lm[k]
    open(lm_path, "w", encoding="utf-8", newline="\n").write(json.dumps(lm, indent=1, sort_keys=True) + "\n")
    write(os.path.join(here, "robots.txt"), robots())
    write(os.path.join(here, "llms.txt"), llms(pages, D))
    write(os.path.join(here, "llms-full.txt"), llms(pages, D, full=True))
    update_sitemap(sitemap_path, entries)
    n = retarget_videos()
    print(f"Built {len(pages)} topic pages for {SITE}" + (f", re-pointed {n} video pages" if n else ""))
    for x in problems:
        print("  SEO warning:", x)
    return pages


def top_level():
    """Folders and files the Pages workflow copies into the site."""
    lm_path = os.path.join(here, "seo_lastmod.json")
    slugs = json.load(open(lm_path, encoding="utf-8")) if os.path.isfile(lm_path) else {}
    return sorted({s.split("/")[0] for s in slugs}) + EXTRA_FILES


if __name__ == "__main__":
    if "--list" in sys.argv:
        print(" ".join(top_level()))
    else:
        build(os.path.join(here, "sitemap.xml"))
