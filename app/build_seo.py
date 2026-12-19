"""Static topic pages for search engines and answer engines (SEO / GEO / AEO), generated from the app's own data.

Called from build.py. Runs `node app/seo_data.js` (the app's core.js + preflop_data.js + nash_data.js, evaluated by Node so
every number is computed exactly the way the trainer computes it), then writes, into app/ (committed, like app/index.html):
  <slug>/index.html        one page per topic (answer box, real HTML tables, FAQ, JSON-LD, links into the trainer)
  robots.txt, llms.txt, llms-full.txt
and adds the topic pages to app/sitemap.xml (keeping the home and /videos/ entries that build_videos.py writes).

SITE_URL is the one place the site's address lives: canonicals, Open Graph, sitemap, robots, llms.txt, the video pages and
the app's own <head> (build.py fills {{SITE_URL}} in shell.html) all come from it. To move to a custom domain, change it
here (or set RANGELAB_SITE_URL) and rebuild; docs/seo/domain-switch.md has the full checklist.

The site is in Hebrew (html lang="he" dir="rtl"); URLs and slugs stay English so search rankings carry over.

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

SITE_URL = os.environ.get("RANGELAB_SITE_URL", "https://rlpoker.org").rstrip("/")
SITE = SITE_URL + "/"
OLD_BASES = ["https://razhadas.github.io/rangelab/"]  # earlier addresses, rewritten to SITE in committed video pages
CHANNEL = "https://www.youtube.com/@RangeLabPoker"
REPO = "https://github.com/RazHadas/rangelab"
AUTHOR = "Raz Hadas"
AUTHOR_HE = "רז הדס"
AUTHOR_URL = "https://github.com/RazHadas"
ORG_ID = SITE + "#org"
here = os.path.dirname(os.path.abspath(__file__))
E = lambda s: html.escape(str(s), quote=True)
POS = ["UTG", "HJ", "CO", "BTN", "SB"]
# Seat names in Hebrew, bare (no article). In a sentence prefix them: "מ" + name = from, "ב" + name = at/in.
SEAT_LONG = {"UTG": "אנדר דה גאן", "HJ": "הייג'ק", "CO": "קאטאוף", "BTN": "באטן", "SB": "סמול בליינד", "BB": "ביג בליינד"}
SEAT_WHERE = {"UTG": "באנדר דה גאן (UTG)", "HJ": "בהייג'ק (HJ)", "CO": "בקאטאוף (CO)", "BTN": "על הבאטן (BTN)", "SB": "בסמול בליינד (SB)"}
THE = {p: SEAT_LONG[p] for p in SEAT_LONG}
OPENER = {p: "השחקן ב" + SEAT_LONG[p] for p in SEAT_LONG}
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
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 "Barlow",system-ui,-apple-system,"Segoe UI","Arial Hebrew",Arial,sans-serif}
a{color:var(--ink);text-decoration-color:var(--accent);text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.bar{display:flex;align-items:center;gap:14px;padding:10px 16px;border-bottom:1px solid var(--line);background:var(--bg);position:sticky;top:0;z-index:5;flex-wrap:wrap}
.bar .brand{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:24px;text-decoration:none;direction:ltr;unicode-bidi:isolate}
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
table.t td.n{direction:ltr}
table.rg{direction:ltr;border-collapse:separate;border-spacing:2px;width:100%;max-width:560px;table-layout:fixed;font:600 clamp(8.5px,2.3vw,12.5px)/1 "Barlow Condensed","Barlow",sans-serif;margin:8px 0}
table.rg caption{direction:rtl;caption-side:top;text-align:start;font:600 14.5px "Barlow","Arial Hebrew",Arial,sans-serif;color:var(--muted);padding:0 0 6px}
table.rg td{background:var(--fold-cell);color:var(--fold-cell-ink);text-align:center;padding:0;height:clamp(22px,6.3vw,38px);border-radius:3px;overflow:hidden}
table.rg td.r{background:var(--raise);color:var(--on-color)}
table.rg td.c{background:var(--call);color:var(--on-color)}
table.rg td.m{background:linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%);color:var(--ink)}
table.rg td.rc{background:linear-gradient(135deg,var(--raise) 50%,var(--call) 50%);color:var(--on-color)}
table.rg td.cf{background:linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%);color:var(--ink)}
bdi[dir=ltr],.ltr{direction:ltr;unicode-bidi:isolate}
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
dl.gl dt{font-weight:700;margin-top:14px;scroll-margin-top:70px}dl.gl dd{margin:2px 0 0;margin-inline-start:0}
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


SITE_DESC = ("RangeLab הוא מאמן פוקר חינמי בעברית ובקוד פתוח לטקסס הולדם נו-לימיט בשולחן 6: טבלאות פריפלופ מסולבר, אול-אין או פולד, "
             "סיכויי קופה ואאוטים, ושיעורים קצרים למתחילים. בלי הרשמה ובלי פרסומות, ועובד בטלפון.")
KEYWORDS = "פוקר, טקסס הולדם, פוקר למתחילים, איך לשחק פוקר, חוקי פוקר, אימון פוקר, פוקר חינם בעברית"


def org():
    return {"@type": "Organization", "@id": ORG_ID, "name": "RangeLab", "alternateName": "RangeLab Poker", "url": SITE,
            "description": SITE_DESC, "logo": SITE + "icon-512.png", "sameAs": [CHANNEL, REPO]}


def website():
    return {"@type": "WebSite", "@id": SITE + "#site", "name": "RangeLab", "alternateName": "RangeLab אימון פוקר", "url": SITE, "inLanguage": "he",
            "description": SITE_DESC, "publisher": {"@id": ORG_ID}}


def person():
    return {"@type": "Person", "@id": SITE + "about/#raz", "name": AUTHOR_HE, "alternateName": AUTHOR, "url": SITE + "about/", "sameAs": [AUTHOR_URL]}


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
    graph = [org(), website()] + ([] if any(x.get("@id") == SITE + "about/#raz" for x in extra) else [person()]) + [
             {"@type": page_type, "@id": url + "#page", "url": url, "name": p["title"], "description": p["desc"], "inLanguage": "he",
              "keywords": p.get("kw", KEYWORDS), "about": [{"@type": "Thing", "name": n} for n in ["פוקר", "טקסס הולדם"] + p.get("about", [])],
              **({"abstract": p["define"]} if p.get("define") else {}),
              "speakable": {"@type": "SpeakableSpecification", "cssSelector": [".answer"]},
              "isPartOf": {"@id": SITE + "#site"},
              "publisher": {"@id": ORG_ID}, "author": {"@id": SITE + "about/#raz"}, "dateModified": today,
              "primaryImageOfPage": SITE + "og-image.jpg", **({"headline": p["h1"], "image": SITE + "og-image.jpg", "datePublished": "2026-12-13"} if page_type == "Article" else {})},
             crumbs_ld(trail)]
    if p.get("faqs"):
        graph.append(faq_ld(p["faqs"], url))
    graph += p.get("ld_extra", [])
    nav = (f'<a href="{rel}texas-holdem-rules/">חוקי פוקר</a><a href="{rel}preflop-charts/">טבלאות</a><a href="{rel}pot-odds-chart/">מתמטיקת פוקר</a>'
           f'<a href="{rel}learn-poker/">ללמוד</a><a href="{rel}#train">המאמן</a>')
    crumb_html = " &rsaquo; ".join(
        [f'<a href="{rel}">RangeLab</a>'] + [f'<a href="{rel}{u[len(SITE):]}">{E(n)}</a>' for n, u in p.get("trail", [])] + [E(p["crumb"])])
    faq_html = ""
    if p.get("faqs"):
        faq_html = '<section class="faq" id="faq"><h2>שאלות נפוצות</h2>\n' + "".join(
            f"<h3>{E(q)}</h3>\n<p>{E(a)}</p>\n" for q, a in p["faqs"]) + "</section>\n"
    define_html = f'<strong>{p["define"]}</strong> ' if p.get("define") else ""
    cta_html = '<div class="cta">' + "".join(
        f'<a class="btn{" alt" if i else ""}" href="{h if h.startswith("http") else rel + h}">{E(l)}</a>' for i, (l, h) in enumerate(p["cta"])) + "</div>\n"
    foot_links = "".join(f'<li><a href="{rel}{s}/">{E(lbl)}</a></li>' for s, lbl, _ in PAGES if "/" not in s)
    css = FONT_CSS.replace("url(fonts/", "url(" + rel + "fonts/")
    return f"""<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{E(p["title"])}</title>
<meta name="description" content="{E(p["desc"])}">
<link rel="canonical" href="{E(url)}">
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">
<meta name="author" content="{E(AUTHOR_HE)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="RangeLab">
<meta property="og:locale" content="he_IL">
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
<header class="bar"><a class="brand" href="{rel}">Range<i>Lab</i></a><nav aria-label="אתר">{nav}</nav></header>
<main>
<p class="crumb">{crumb_html}</p>
<h1>{E(p["h1"])}</h1>
<p class="answer">{define_html}{p["answer"]}</p>
{cta_html}{p["body"]}
{faq_html}<h2>לתרגל במאמן החינמי</h2>
<p>RangeLab הוא מאמן פוקר חינמי: בלי הרשמה, בלי פרסומות, עובד בטלפון וגם בלי חיבור לאינטרנט. כל מספר בעמוד הזה בא מאותם נתונים שלפיהם המאמן בודק את התשובות שלך.</p>
{cta_html}<p class="meta">מאת <a href="{rel}about/">{E(AUTHOR_HE)}</a> &middot; עודכן <bdi dir="ltr">{today}</bdi> &middot; <a href="{rel}about/#method">איך המספרים האלה נוצרו</a></p>
</main>
<footer class="foot"><nav aria-label="נושאים"><ul>{foot_links}<li><a href="{rel}videos/">שיעורי וידאו</a></li></ul></nav>
<p>RangeLab הוא מאמן פוקר חינמי בקוד פתוח לטקסס הולדם נו-לימיט בשולחן 6 (6-max). <a href="{rel}">לפתוח את המאמן</a> &middot; <a href="{E(CHANNEL)}">YouTube</a> &middot; <a href="{E(REPO)}">GitHub</a></p></footer>
</body>
</html>
"""


# ---------------------------------------------------------------- range grids
def legend(items):
    return '<ul class="legend">' + "".join(f'<li style="--k:{k}">{E(t)}</li>' for k, t in items) + "</ul>\n"


LEG_RFI = [("var(--raise)", "רייז"), ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "מעורב (רייז או פולד)"), ("var(--fold-cell)", "פולד")]
LEG_SB = [("var(--raise)", "רייז"), ("var(--call)", "לימפ (קול 0.5bb)"), ("linear-gradient(135deg,var(--raise) 50%,var(--call) 50%)", "רייז או לימפ"),
          ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "לימפ או פולד"), ("var(--fold-cell)", "פולד")]
LEG_VS = [("var(--raise)", "3-בט"), ("var(--call)", "קול"), ("linear-gradient(135deg,var(--raise) 50%,var(--call) 50%)", "3-בט או קול"),
          ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "3-בט או פולד"), ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "קול או פולד"), ("var(--fold-cell)", "פולד")]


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
        tip = f"{k}: רייז {r}%" + (f", לימפ {l}%" if l else "") + f", פולד {f}%"
        return cls_rfi(H[k]["a"]), tip
    return grid(D, cell, f"ריינג' פתיחה מ{SEAT_LONG[p]} ({p}), שולחן 6, 100bb, כולם עשו פולד לפניך")


def vs_grid(D, s):
    H = s["hands"]
    def cell(k):
        t, c, f = H[k]["f"]
        return cls_vs(H[k]["a"]), f"{k}: 3-בט {t}%, קול {c}%, פולד {f}%"
    return grid(D, cell, f"{SEAT_LONG[s['hero']]} מול פתיחה של {SEAT_LONG[s['opener']]}: 3-בט, קול או פולד")


def hand_list(keys):
    """Hand notation always reads left to right, also inside a Hebrew sentence."""
    return '<bdi dir="ltr">' + ", ".join(keys) + "</bdi>" if keys else "אין"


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
    rake = f'{M["rake_pct"]}% רייק עם תקרה של {M["rake_cap"]}bb'
    src_line = (f'מקור: פתרון פריפלופ של GTOpen לשולחן {M["players"]}, {M["stack"]}bb, שהריץ RangeLab (פתיחה ל-{M["open"][0]}bb, לימפ מותר, {rake}). '
                f'מהלך שהסולבר משחק לפחות {D["preMix"]}% מהזמן נחשב חלק מהמיקס.')
    R = D["rfi"]
    op = {p: R[p]["pct"] for p in POS}
    sb_total = R["SB"]["pct"] + R["SB"]["limpPct"]
    pages = []

    def P(**kw):
        pages.append(kw)

    # ---- preflop charts hub
    rows = [[f'<a href="{p.lower()}/">{SEAT_LONG[p]} ({p})</a>', pct(op[p], 1), pct(R[p]["limpPct"], 1) if R[p]["limpPct"] else "0%",
             E(D["seatTip"][p])] for p in POS]
    body = "<h2>ריינג' פתיחה לפי פוזישן (שולחן 6, 100bb)</h2>\n" + table(
        ["מושב", "רייז ראשון", "לימפ", "למה"], rows, "איזה חלק מכל 1,326 צירופי הקלפים ההתחלתיים הסולבר פותח כשכולם לפניו עשו פולד", (1, 2))
    body += f'<p>{E(src_line)} סמול בליינד הוא המושב היחיד שעושה לימפ: הוא עושה רייז ב-{pct(R["SB"]["pct"])} ולימפ ב-{pct(R["SB"]["limpPct"])}, כך שהוא משחק בסך הכול בערך {pct(sb_total)} מהידיים.</p>\n'
    body += "<h2>איך קוראים טבלת פריפלופ</h2>\n<p>כל טבלה היא רשת של 13 על 13 עם 169 הידיים ההתחלתיות. זוגות ביד (פוקט פייר) יושבים על האלכסון, מ-AA עד 22. ידיים סוטד (s, שני הקלפים מאותה צורה) נמצאות מעל האלכסון, וידיים אופסוט (o) מתחתיו. תא צבעוני הוא יד שמשחקים; תא אפור הוא פולד. הרשת למטה היא של הבאטן. בעמוד של כל מושב יש רשת משלו וטבלה עם כל יד מעורבת ועם האחוזים המדויקים שלה.</p>\n"
    body += rfi_grid(D, "BTN") + legend(LEG_RFI)
    for p in POS:
        H = R[p]["hands"]
        edge = order_keys(D, [k for k in H if 15 <= H[k]["f"][0] <= 85])[:12]
        body += f'<h2 id="{p.lower()}">ריינג\' פתיחה מ{SEAT_LONG[p]} ({p})</h2>\n'
        body += f'<p>פותחים בערך <b>{pct(op[p])}</b> מהידיים. ידיים בקצה (רייז ב-15-85% מהזמן): {hand_list(edge)}. <a href="{p.lower()}/">טבלת {p} המלאה עם כל האחוזים</a>.</p>\n'
    body += '<p>עוד: <a href="rake-vs-no-rake/">איך רייק משנה את הריינג\'ים האלה</a> &middot; <a href="../hands/">איך לשחק ידיים פופולריות</a> &middot; <a href="../about/#data">להוריד את הטבלאות (CSV/JSON)</a>.</p>\n'
    body += '<h2>אחרי הפתיחה: מול רייז</h2>\n<p>הטבלאות האלה הן לרייז הראשון בלבד. כשמישהו כבר פתח, צריך ריינג\' הדוק יותר ושונה: ראו את <a href="../3-bet-chart/">טבלאות 3-בט וקול לכל מושב</a>. עם 20bb או פחות, השתמשו ב<a href="../push-fold-chart/">טבלאות אול-אין או פולד (push/fold)</a>.</p>\n'
    P(slug="preflop-charts", crumb="טבלאות פריפלופ", nav="טבלאות פריפלופ",
      title="טבלאות פריפלופ בפוקר: אילו ידיים לפתוח מכל מושב",
      desc=f"טבלאות פריפלופ חינמיות לשולחן 6 מסולבר ב-100bb: מה לפתוח מ-UTG ({pct(op['UTG'])}), HJ, CO, באטן ({pct(op['BTN'])}) וסמול בליינד, ברשתות 13x13 עם אחוזים מדויקים.",
      h1="טבלאות פריפלופ בפוקר: אילו ידיים לפתוח בכל פוזישן",
      define="טבלת פריפלופ היא רשת של 169 ידיים התחלתיות שמראה אילו מהן לפתוח ברייז מכל פוזישן.",
      about=["פריפלופ", "ריינג' פתיחה"], kw="טבלת פריפלופ, טבלת ידיים בפוקר, אילו ידיים לשחק בפוקר, ריינג' פתיחה, פוזישנים",
      answer=(f"במשחקי קאש בשולחן 6 עם 100bb, ככל שמוקדם יותר תורך לפעול, כך פותחים פחות ידיים. סולבר פותח בערך {pct(op['UTG'])} מהידיים מ-UTG, "
              f"{pct(op['HJ'])} מהייג'ק, {pct(op['CO'])} מקאטאוף ו-{pct(op['BTN'])} מהבאטן. סמול בליינד עושה רייז ב-{pct(R['SB']['pct'])} "
              f"ולימפ ב-{pct(R['SB']['limpPct'])}. משאר המושבים לא עושים לימפ."),
      body=body, cta=[("לתרגל את הריינג'ים בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")],
      faqs=[("מה זה טבלת פריפלופ בפוקר?", "טבלת פריפלופ מראה, למושב אחד ולמצב אחד, אילו מ-169 הידיים ההתחלתיות לעשות להן רייז, קול או פולד לפני הפלופ. היא מצוירת כרשת של 13 על 13: זוגות על האלכסון, ידיים סוטד מעליו, ידיים אופסוט מתחתיו."),
            ("אילו ידיים כדאי לפתוח בפוקר מכל פוזישן בשולחן 6?", f"לפתוח בערך {pct(op['UTG'])} מהידיים מ-UTG, {pct(op['HJ'])} מהייג'ק, {pct(op['CO'])} מקאטאוף ו-{pct(op['BTN'])} מהבאטן, לפי פתרון של שולחן 6 עם 100bb. סמול בליינד עושה רייז ב-{pct(R['SB']['pct'])} ולימפ ב-{pct(R['SB']['limpPct'])}."),
            ("האם טבלאות הפריפלופ האלה הן GTO?", f"הן מגיעות מהרצה של סולבר GTOpen (שולחן 6, 100bb, פתיחה ל-2.5bb, {rake}). הסולבר מעריך את הפלופ לפי אומדן של מימוש האקוויטי ולא פותר כל פלופ, ולכן מיקסים קרובים הם בקירוב. עם זאת, הריינג'ים הם פלט של סולבר ולא נבחרו ביד."),
            ("האם כדאי לעשות לימפ בפריפלופ?", f"רק מסמול בליינד. בפתרון הזה אף מושב אחר לא עושה לימפ. סמול בליינד עושה לימפ בערך ב-{pct(R['SB']['limpPct'])} מהידיים כי הוא פועל כמעט אחרון וכבר שם חצי ביג בליינד."),
            ("איך לשנן טבלאות פריפלופ?", "ללמוד מושב אחד בכל פעם, מתחילים מהבאטן ומ-UTG, ואז לתרגל ידיים בקצה של כל ריינג' עד שעונים בלי לחשוב. התרגילים החינמיים של RangeLab נותנים בעיקר ידיים גבוליות ובודקים כל תשובה מול הטבלה.")],
      ld_extra=[])

    # ---- per-position subpages
    for p in POS:
        H = R[p]["hands"]
        pure = order_keys(D, [k for k in H if H[k]["f"][0] >= 99.5])
        mixed = order_keys(D, [k for k in H if k not in pure and H[k]["f"][2] < 99.5 and H[k]["f"][1] < 99.5])
        limps = order_keys(D, [k for k in H if H[k]["a"] == "L"])
        body = rfi_grid(D, p) + legend(LEG_SB if p == "SB" else LEG_RFI)
        body += f"<p>{E(src_line)}</p>\n"
        body += f"<h2>תמיד רייז מ{THE[p]}</h2>\n<p>ידיים שהסולבר עושה איתן רייז ב-100% מהזמן: {hand_list(pure)}</p>\n"
        if limps:
            body += f"<h2>ידיים לעשות איתן לימפ מסמול בליינד</h2>\n<p>{hand_list(limps)}</p>\n"
        if mixed:
            mrows = [[k, f'{H[k]["f"][0]}%'] + ([f'{H[k]["f"][1]}%'] if p == "SB" else []) + [f'{H[k]["f"][2]}%'] for k in mixed]
            body += f"<h2>ידיים מעורבות וידיים שברובן רייז</h2>\n<p>הסולבר מחלק את הידיים האלה בין כמה מהלכים. RangeLab סופר כנכון כל מהלך שמשחקים אותו {D['preMix']}% מהזמן או יותר.</p>\n"
            body += table(["יד", "רייז"] + (["לימפ"] if p == "SB" else []) + ["פולד"], mrows, f"{p}: ידיים מעורבות וכמה פעמים משתמשים בכל מהלך", (1, 2, 3))
        defs = [s for s in D["vs"] if s["opener"] == p]
        if defs:
            drows = [[f'{SEAT_LONG[s["hero"]]} ({s["hero"]})', pct(s["three"]), pct(s["call"]), pct(s["defend"])] for s in defs]
            body += f"<h2>כש{OPENER[p]} פותח: איך המושבים שאחריו מגיבים</h2>\n" + table(
                ["מושב אחריו", "3-בט", "קול", "סך ההגנה"], drows, f"איזה חלק מכל הידיים כל מושב משחק מול פתיחה מ-{p}", (1, 2, 3))
            body += '<p>רשתות מלאות לכל מצב: <a href="../../3-bet-chart/">טבלאות ריינג\' 3-בט</a>.</p>\n'
        others = " &middot; ".join(f'<a href="../{q.lower()}/">{q}</a>' for q in POS if q != p)
        body += f"<h2>מושבים אחרים</h2>\n<p>{others} &middot; <a href=\"../\">כל הפוזישנים בעמוד אחד</a></p>\n"
        n_pure = len(pure)
        title = f"אילו ידיים לפתוח מ{SEAT_LONG[p]}? טבלת פריפלופ {p}"
        if p == "SB":
            ans = (f"מסמול בליינד בשולחן 6 עם 100bb, כשכולם עושים פולד לפניך, סולבר עושה רייז בערך ב-{pct(R['SB']['pct'])} מהידיים ולימפ בערך ב-"
                   f"{pct(R['SB']['limpPct'])}, כלומר משחק בסך הכול בערך {pct(sb_total)}. זה המושב היחיד שעושה לימפ, כי נשאר רק ביג בליינד וכבר יש לך חצי ביג בליינד בקופה.")
        else:
            ans = (f"מ{THE[p]} ({p}) בשולחן 6 עם 100bb, פותחים ברייז בערך {pct(op[p])} מהידיים כשכולם לפניך עושים פולד. "
                   f"{n_pure} סוגי ידיים תמיד ברייז, {len(mixed)} מעורבות, וכל השאר פולד. {D['seatTip'][p][0].upper() + D['seatTip'][p][1:]} כך נראה הריינג' (range) הרגיל לפתיחה מהמושב הזה.")
        faqs = [(f"כמה אחוזים מהידיים צריך לפתוח מ{THE[p]}?", f"בערך {pct(op[p])} מכל הידיים ההתחלתיות בשולחן 6 עם 100bb, לפי הפתרון של GTOpen ב-RangeLab" + (f", ועוד בערך {pct(R['SB']['limpPct'])} כלימפ." if p == "SB" else ".")),
                (f"האם לעשות לימפ מ{THE[p]}?", "כן: סמול בליינד הוא המושב היחיד שבו הסולבר עושה לימפ עם חלק גדול מהידיים." if p == "SB" else "לא. הסולבר עושה מהמושב הזה רייז או פולד. לימפ מכניס את הבליינדים בזול וגם מוותר על היוזמה."),
                (f"האם A5s היא רייז מ{THE[p]}?", f"בפתרון משחקים את A5s כך: רייז {H['A5s']['f'][0]}%" + (f", לימפ {H['A5s']['f'][1]}%" if H['A5s']['f'][1] else "") + f", פולד {H['A5s']['f'][2]}%. A5s היא פתיחה פופולרית: היא חוסמת אסים ויכולה להשלים סטרייט נמוך (A-2-3-4-5).")]
        P(slug="preflop-charts/" + p.lower(), crumb=p, nav="טבלת " + p, trail=[("טבלאות פריפלופ", SITE + "preflop-charts/")],
          title=title,
          desc=f"ריינג' פתיחה מ{SEAT_LONG[p]} ({p}) בשולחן 6 עם 100bb, מסולבר: בערך {pct(op[p])} מהידיים, עם כל יד מעורבת ואחוזי רייז/פולד מדויקים.",
          h1=f"טבלת פריפלופ {SEAT_LONG[p]} ({p}): אילו ידיים לפתוח בשולחן 6", answer=ans, body=body, faqs=faqs,
          cta=[(f"לתרגל פתיחות מ-{p} בחינם", "#train"), ("לפתוח את הטבלה האינטראקטיבית", "#charts")])

    # ---- 3-bet chart (facing an open)
    rows = [[f'<a href="#{s["id"].lower()}">{s["hero"]} מול {s["opener"]}</a>', pct(s["three"], 1), pct(s["call"], 1), pct(s["defend"], 1)] for s in D["vs"]]
    body = "<h2>אחוזי 3-בט, קול והגנה לכל מצב</h2>\n" + table(
        ["המושב שלך מול הפותח", "3-בט", "קול", "הגנה"], rows, "איזה חלק מכל הידיים משחקים מול רייז פתיחה ל-2.5bb", (1, 2, 3))
    body += f"<p>{E(src_line)} 3-בטים הולכים ל-3 פעמים הפתיחה בפוזישן ול-4 פעמים בלי פוזישן.</p>\n"
    bvb = {s["id"]: s for s in D["vs"]}
    body += "<h2>למה רוב המושבים עושים 3-בט או פולד, וביג בליינד עושה קול</h2>\n<p>מחוץ לבליינדים, קול על פתיחה משאיר מאחוריך שחקנים שעדיין יכולים לעשות סקוויז, ולכן הסולבר ברוב המקרים עושה רי-רייז או פולד. לביג בליינד כבר יש 1bb בקופה והוא סוגר את הפעולה, ולכן המחיר טוב והוא עושה הרבה קולים: מול פתיחה מהבאטן הוא מגן בערך על " + pct(bvb["BB_vs_BTN"]["defend"]) + " מהידיים.</p>\n"
    for s in D["vs"]:
        H = s["hands"]
        threes = order_keys(D, [k for k in H if H[k]["f"][0] >= 50])
        calls = order_keys(D, [k for k in H if H[k]["f"][1] >= 50])
        body += f'<h2 id="{s["id"].lower()}">{SEAT_LONG[s["hero"]]} מול פתיחה מ{SEAT_LONG[s["opener"]]}</h2>\n'
        body += f'<p>3-בט בערך ב-{pct(s["three"])}, ' + (f'קול בערך ב-{pct(s["call"])}' if s["call"] >= 1 else "כמעט אף פעם לא קול") + f', ופולד בכל השאר. ברובן 3-בט: {hand_list(threes)}.' + (f" ברובן קול: {hand_list(calls)}." if calls else "") + "</p>\n"
        body += f"<details><summary>להציג את הרשת של {s['hero']} מול {s['opener']}</summary>\n" + vs_grid(D, s) + legend(LEG_VS) + "</details>\n"
    P(slug="3-bet-chart", crumb="טבלאות 3-בט", nav="טבלאות 3-בט",
      title="טבלת 3-בט בפוקר: מה לעשות מול רייז, לפי מושב",
      desc=f"טבלאות 3-בט חינמיות לשולחן 6, לכל 15 המצבים: מתי 3-בט, קול או פולד מול פתיחה. ביג בליינד מול באטן מגן על {pct(bvb['BB_vs_BTN']['defend'])}. נתוני סולבר.",
      h1="טבלת 3-בט בפוקר: מתי לעשות 3-בט, קול או פולד מול רייז",
      define="3-בט הוא רי-רייז לפני הפלופ, אחרי שמישהו כבר עשה רייז; טבלת 3-בט מראה מה לעשות מול פתיחה.",
      about=["3-בט"], kw="3-בט, טבלת 3-בט, מה זה 3-בט בפוקר, מול רייז, רי-רייז",
      answer=(f"מול רייז פתיחה בשולחן 6, רוב המושבים עושים 3-בט או פולד: הבאטן עושה 3-בט בערך ב-{pct(bvb['BTN_vs_CO']['three'])} מול פתיחה מקאטאוף וכמעט אף פעם לא קול. "
              f"ביג בליינד שונה: הוא סוגר את הפעולה כשכבר יש לו 1bb בקופה, ולכן מול פתיחה מהבאטן הוא עושה קול בערך ב-{pct(bvb['BB_vs_BTN']['call'])} ו-3-בט בערך ב-{pct(bvb['BB_vs_BTN']['three'])}."),
      body=body, cta=[("לתרגל מול רייז בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")],
      faqs=[("מה זה 3-בט בפוקר?", "3-בט הוא הרי-רייז הראשון לפני הפלופ: הבליינדים נחשבים ההימור הראשון, רייז הפתיחה הוא השני, והרי-רייז הוא השלישי."),
            ("כמה אחוזים מהידיים צריך לעשות איתם 3-בט?", "זה תלוי במושבים. בפתרון הזה של שולחן 6 עם 100bb זה נע מבערך " + pct(min(s["three"] for s in D["vs"])) + " עד בערך " + pct(max(s["three"] for s in D["vs"])) + " מכל הידיים: הכי הרבה כשביג בליינד מול פתיחה מסמול בליינד, והכי מעט מול פתיחות ממושבים מוקדמים."),
            ("למה ביג בליינד עושה כל כך הרבה קולים?", "הוא כבר שילם 1bb והוא האחרון לפעול, ולכן המחיר טוב ואף אחד לא יכול לעשות רי-רייז מאחוריו. מול פתיחה מהבאטן הוא צריך לנצח רק בערך ב-27% מהזמן כדי לעשות קול על רייז ל-2.5bb."),
            ("האם כדאי לעשות קול על פתיחה מהבאטן?", f"לעיתים רחוקות. מול פתיחה מקאטאוף הסולבר עושה קול מהבאטן רק בערך ב-{pct(bvb['BTN_vs_CO']['call'], 1)} מהידיים ו-3-בט בערך ב-{pct(bvb['BTN_vs_CO']['three'])}. קולים מזמינים את הבליינדים לעשות סקוויז.")])

    # ---- pot odds chart
    B = D["betSizes"]
    frac_name = {0.25: "¼ קופה", 0.33: "⅓ קופה", 0.5: "½ קופה", 0.66: "⅔ קופה", 0.75: "¾ קופה", 1: "קופה", 1.5: "1.5× קופה (הימור גדול)", 2: "2× קופה (הימור גדול)"}
    rows = []
    for b in B:
        f = b["exact"]
        rows.append([frac_name[b["f"]], f"{(1 + f) / f:.1f} : 1".replace(".0 :", " :"), f"{b['price']}%", f"{f / (1 + 2 * f) * 100:.1f}%", f"{1 / (1 + f) * 100:.0f}%"])
    body = "<h2>טבלת סיכויי קופה (pot odds) לפי גודל הימור</h2>\n" + table(
        ["גודל ההימור", "סיכויי קופה", "אקוויטי נדרש", "מדויק", "הגנה מינימלית (MDF)"], rows,
        "האקוויטי שצריך כדי לעשות קול = ההימור ÷ (הקופה + ההימור + הקול שלך). MDF = הקופה ÷ (הקופה + ההימור).", (1, 2, 3, 4))
    body += "<h2>איך מחשבים סיכויי קופה</h2>\n<ol><li>מחברים את הקופה אחרי שעשית קול: הקופה, ההימור שלהם והקול שלך.</li><li>מחלקים את הקול שלך בסכום הזה.</li><li>עושים קול אם הסיכוי שלך לנצח (אקוויטי) גבוה מהתוצאה, ופולד אם הוא נמוך ממנה.</li></ol>\n"
    body += "<p><b>דוגמה מהמאמן:</b> הקופה היא 24bb והיריב מהמר 16bb, שני שלישים מהקופה. אחרי הקול הקופה היא 24 + 16 + 16 = 56bb, ולכן צריך 16 ÷ 56 = 29%. פלאש דרו שיראה גם את הטרן וגם את הריבר פוגע בערך ב-35%, כך שהקול משתלם אם בטוח רואים את שני הקלפים.</p>\n"
    body += "<p><b>בפריפלופ:</b> הבאטן עושה רייז ל-2.5bb וסמול בליינד עושה פולד. הקופה היא 4bb וביג בליינד צריך לשים עוד 1.5bb. אחרי הקול הקופה היא 5.5bb, ולכן הוא צריך 1.5 ÷ 5.5 = 27%.</p>\n"
    body += '<h2>סיכויי קופה מול אקוויטי, אאוטים וסיכויים עתידיים</h2>\n<p>סיכויי קופה הם המחיר; אקוויטי הוא הסיכוי שלך לנצח. כדי להפוך דרו לאקוויטי, סופרים <a href="../poker-outs/">אאוטים</a> ומשתמשים ב<a href="../rule-of-2-and-4/">כלל 4 ו-2</a>. כשתנצח ביותר צ\'יפים אחרי שתפגע (סיכויים עתידיים, implied odds), אפשר לעשות קול גם קצת מתחת למחיר.</p>\n'
    howto = {"@type": "HowTo", "name": "איך מחשבים סיכויי קופה בפוקר", "totalTime": "PT1M", "step": [
        {"@type": "HowToStep", "position": 1, "name": "למצוא את הקופה הסופית", "text": "מחברים את הקופה, ההימור של היריב והקול שלך."},
        {"@type": "HowToStep", "position": 2, "name": "לחלק", "text": "מחלקים את הקול שלך בקופה הסופית. התוצאה היא האקוויטי הנדרש."},
        {"@type": "HowToStep", "position": 3, "name": "להשוות", "text": "עושים קול אם הסיכוי שלך לנצח גבוה מהאקוויטי הנדרש, אחרת פולד."}]}
    P(slug="pot-odds-chart", crumb="טבלת סיכויי קופה", nav="סיכויי קופה",
      title="חישוב סיכויים בפוקר: טבלת סיכויי קופה לפי הימור",
      desc="איך מחשבים סיכויים בפוקר: טבלת סיכויי קופה (pot odds) עם האקוויטי הנדרש לכל גודל הימור, מ-¼ קופה (17%) עד קופה (33%), נוסחה ודוגמאות.",
      h1="חישוב סיכויים בפוקר: טבלת סיכויי קופה וכמה אקוויטי צריך לקול",
      define="סיכויי קופה (pot odds) הם היחס בין מחיר הקול לגודל הקופה, והם קובעים באיזה אחוז מהמקרים צריך לנצח כדי שהקול ישתלם.",
      about=["סיכויי קופה", "הסתברות"], kw="סיכויים בפוקר, חישוב סיכויים בפוקר, טבלת סיכויים בפוקר, סיכויי קופה, pot odds, אקוויטי",
      answer=("סיכויי קופה אומרים באיזה אחוז מהמקרים צריך לנצח כדי שהקול לא יפסיד: מחלקים את הקול שלך בקופה אחרי שעשית קול. "
              "מול הימור של רבע קופה צריך 17%, שליש 20%, חצי 25%, שני שלישים 29%, שלושה רבעים 30% והימור בגודל הקופה 33%. "
              "גודל הקופה לא משנה, רק ההימור ביחס אליה."),
      body=body, cta=[("לתרגל סיכויי קופה בחינם", "#math"), ("לקרוא את השיעור על סיכויי קופה", "#learn/pot-odds")],
      faqs=[("איך מחשבים סיכויים בפוקר?", "מחשבים סיכויים בפוקר בשני שלבים. קודם סיכויי קופה: הקול שלך חלקי הקופה אחרי הקול, וזה האקוויטי שצריך. אחר כך הסיכוי לפגוע בדרו: אאוטים כפול 2 לקלף אחד, או כפול 4 לשני קלפים. אם הסיכוי לפגוע גדול מהאקוויטי הנדרש, הקול משתלם."),
            ("מה זה סיכויי קופה (pot odds) בפוקר?", "סיכויי קופה משווים את העלות של קול לקופה שאפשר לזכות בה. באחוזים הם הקול שלך חלקי הקופה אחרי שעשית קול: החלק מהזמן שצריך לנצח כדי שהקול לא יפסיד."),
            ("מהי נוסחת סיכויי הקופה?", "אקוויטי נדרש = קול ÷ (קופה + הימור + קול). להימור שהוא שבר f מהקופה זה f ÷ (1 + 2f): הימור של חצי קופה דורש 0.5 ÷ 2 = 25%."),
            ("אילו סיכויי קופה צריך כדי לעשות קול על פלאש דרו?", "לפלאש דרו יש 9 אאוטים: בערך 19% לפגוע בקלף הבא ובערך 35% עד הריבר אם רואים את שני הקלפים. קלף אחד מצדיק קול רק על הימורים של עד בערך רבע קופה. כשרואים את שני הקלפים (למשל מול אול-אין) אפשר לעשות קול גם על הימור בגודל הקופה."),
            ("מה ההבדל בין סיכויי קופה לסיכויים עתידיים?", "סיכויי קופה משתמשים רק בצ'יפים שיש עכשיו בקופה. סיכויים עתידיים (implied odds) מוסיפים את הצ'יפים שמצפים לזכות בהם בסבבים הבאים כשפוגעים, ולכן יש דרואים שהם קול גם כשסיכויי הקופה קצת קצרים."),
            ("מהו MDF?", "הגנה מינימלית (minimum defense frequency): קופה ÷ (קופה + הימור), החלק מהריינג' שצריך להמשיך איתו כדי שבלוף לא ירוויח אוטומטית. מול הימור של חצי קופה זה 67%.")],
      ld_extra=[])

    # ---- outs
    rows = []
    for o in range(1, 21):
        ex = next((x["label"] for x in D["outs"] if x["outs"] == o), "")
        rows.append([str(o), E(ex[0].upper() + ex[1:]) if ex else "", pct(turn_only(o), 1), pct(river_only(o), 1), pct(flop_to_river(o), 1),
                     f"{odds_against(turn_only(o)):.1f} : 1"])
    body = "<h2>טבלת אאוטים: מאאוטים לאחוזים</h2>\n" + table(
        ["אאוטים", "דרו לדוגמה", "פלופ ← טרן", "טרן ← ריבר", "פלופ ← ריבר (שני קלפים)", "סיכויים נגד (קלף אחד)"], rows,
        "הסיכוי המדויק לפגוע. קלף אחד: אאוטים ÷ 47 בפלופ, אאוטים ÷ 46 בטרן. שני קלפים: 1 − (47−אאוטים)(46−אאוטים) ÷ (47×46).", (2, 3, 4, 5))
    body += "<h2>איך סופרים אאוטים</h2>\n<p>אאוטים הם הקלפים שעוד לא נראו והופכים את היד שלך לטובה ביותר. סופרים כל קלף שמשלים את הדרו, ולא סופרים אותו קלף פעמיים:</p>\n<ul>"
    for x in D["outs"]:
        body += f"<li>{E(x['label'][0].upper() + x['label'][1:])}: <b>{x['outs']}</b> אאוטים</li>"
    body += "</ul>\n<p>לפלאש דרו יש 9 אאוטים כי 13 קלפים מהצורה פחות ה-4 שרואים נשארים 9. לסטרייט דרו אופן-אנדד כמו 9-8-7-6 יש 8: ארבע עשירות וארבע חמישיות. מורידים אאוטים שגם נותנים ליריב יד טובה יותר, כמו קלף פלאש שמזווג את הבורד.</p>\n"
    body += '<p>כדי להחליט אם לעשות קול, משווים את הסיכוי לפגוע ל<a href="../pot-odds-chart/">סיכויי הקופה</a>, או מעריכים מהר עם <a href="../rule-of-2-and-4/">כלל 4 ו-2</a>.</p>\n'
    body += (f'<h2 id="flush-draw">האם לעשות קול עם פלאש דרו?</h2>\n<p>פלאש דרו פוגע ב-{pct(turn_only(9), 1)} בטרן וב-{pct(river_only(9), 1)} בריבר. '
             f"אם היריב יכול להמר שוב בטרן, אתה משלם על קלף אחד, ולכן משווים את {pct(turn_only(9), 1)} למחיר. מול אול-אין רואים את שני הקלפים: {pct(flop_to_river(9), 1)}. "
             "סופרים רק אאוטים נקיים: קלף פלאש שמזווג את הבורד יכול לתת ליריב פול האוס.</p>\n")
    frows = [[frac_name[b["f"]], f"{b['price']}%", "קול" if turn_only(9) >= b["price"] else "פולד, אלא אם יש סיכויים עתידיים",
              "קול" if flop_to_river(9) >= b["price"] else "פולד"] for b in B]
    body += table(["גודל ההימור", "אקוויטי נדרש", f"קלף אחד ({pct(turn_only(9), 1)})", f"אול-אין, שני קלפים ({pct(flop_to_river(9), 1)})"], frows,
                  "פלאש דרו בפלופ: קול או פולד לפי המספרים בלבד", (1,))
    P(slug="poker-outs", crumb="טבלת אאוטים", nav="טבלת אאוטים",
      title="טבלת אאוטים בפוקר: חישוב סיכויים בפלופ, טרן וריבר",
      desc="טבלת אאוטים מ-1 עד 20: הסיכוי המדויק לפגוע בטרן, בריבר או בשניהם, עם סיכויים נגד, דרואים נפוצים ואיך סופרים אאוטים.",
      h1="טבלת אאוטים בפוקר: חישוב סיכויים מאאוטים לאחוזים",
      define="אאוטים הם הקלפים שנשארו בחפיסה ויהפכו את היד שלך לטובה ביותר; טבלת האאוטים הופכת אותם לאחוזי סיכוי.",
      about=["אאוטים"], kw="אאוטים בפוקר, טבלת אאוטים, מה זה אאוטים, חישוב סיכויים בפוקר, פלאש דרו, סטרייט דרו",
      answer=(f"אאוטים הם הקלפים שנשארו וישלימו לך יד. כשנשאר קלף אחד לבוא, הסיכוי שלך הוא אאוטים ÷ 47 בפלופ או אאוטים ÷ 46 בטרן. "
              f"פלאש דרו עם 9 אאוטים פוגע ב-{pct(turn_only(9), 1)} בטרן, ב-{pct(river_only(9), 1)} בריבר, וב-{pct(flop_to_river(9), 1)} אם רואים את שני הקלפים. "
              f"סטרייט דרו עם 8 אאוטים פוגע ב-{pct(flop_to_river(8), 1)} עד הריבר."),
      body=body, cta=[("לתרגל אאוטים בחינם", "#math"), ("לקרוא את שיעור המתמטיקה המהירה", "#learn/quick-math")],
      faqs=[("מה זה אאוטים בפוקר?", "אאוטים הם הקלפים שנשארו בחפיסה ויהפכו את היד שלך לטובה ביותר. סופרים כל קלף שמשלים את הדרו פעם אחת: 9 אאוטים לפלאש דרו (צבע), 8 לסטרייט דרו אופן-אנדד (רצף) ו-4 לגאטשוט."),
            ("כמה אאוטים יש לפלאש דרו?", f"תשעה: 13 קלפים מהצורה פחות ארבעת הקלפים שרואים. הוא פוגע ב-{pct(turn_only(9), 1)} בקלף הבא מהפלופ וב-{pct(flop_to_river(9), 1)} עד הריבר אם רואים את שני הקלפים."),
            ("כמה אאוטים יש לסטרייט דרו אופן-אנדד?", f"שמונה, למשל עשר או חמש עם 9-8-7-6. הוא פוגע ב-{pct(turn_only(8), 1)} בטרן וב-{pct(flop_to_river(8), 1)} עד הריבר."),
            ("כמה אאוטים יש לגאטשוט?", f"ארבעה: דרגה אחת באמצע, כמו 7 עבור 9-8-6-5. זה {pct(turn_only(4), 1)} לקלף אחד ו-{pct(flop_to_river(4), 1)} כשנשארים שני קלפים."),
            ("איך הופכים אאוטים לאחוזים?", "במדויק: מחלקים את האאוטים בקלפים שלא נראו (47 בפלופ, 46 בטרן) לקלף אחד. במהירות: מכפילים את האאוטים ב-2 לקלף אחד, או ב-4 לשני קלפים (כלל 4 ו-2).")])

    # ---- rule of 2 and 4
    rows = []
    for o in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]:
        rows.append([str(o), f"{2 * o}%", pct(turn_only(o), 1), f"{4 * o}%", pct(flop_to_river(o), 1), f"{4 * o - flop_to_river(o):+.1f}"])
    body = "<h2>כלל 4 ו-2 מול הסיכויים המדויקים</h2>\n" + table(
        ["אאוטים", "כלל ×2", "מדויק, קלף אחד", "כלל ×4", "מדויק, שני קלפים", "טעות של ×4 (נקודות אחוז)"], rows,
        "קלף אחד: מהפלופ לטרן (אאוטים ÷ 47). שני קלפים: מהפלופ לריבר, כשרואים את שניהם.", (1, 2, 3, 4, 5))
    body += "<h2>מתי להשתמש ב-×4 ומתי ב-×2</h2>\n<p>מכפילים ב-4 רק כשבטוח רואים גם את הטרן וגם את הריבר, ובפועל זה אומר שהיריב באול-אין. אם הוא יכול להמר שוב בטרן, משלמים על קלף אחד בכל פעם: מכפילים ב-2.</p>\n"
    body += "<h2>דוגמאות</h2>\n<ul><li><b>פלופ, פלאש דרו, הימור של חצי קופה:</b> צריך 25%. קלף אחד הוא 9 × 2 = 18%. לפי המספרים בלבד, פולד.</li><li><b>אותו מצב, אבל ההימור הוא אול-אין:</b> רואים את שני הקלפים, 9 × 4 = 36% גבוה מ-25%. קול.</li><li><b>טרן, פלאש דרו, הימור של רבע קופה:</b> צריך 17% ופוגעים בערך ב-9 × 2 = 18% (במדויק " + pct(river_only(9), 1) + "). קול.</li><li><b>גאטשוט מול הימור של שני שלישים:</b> 4 × 2 = 8% מול 29%. פולד.</li></ul>\n"
    body += f"<p>הקיצור ×4 מעריך יתר על המידה דרואים גדולים: עם 15 אאוטים הוא נותן 60% בעוד שהמספר המדויק הוא {pct(flop_to_river(15), 1)}. תיקון נפוץ הוא להפחית (אאוטים − 8) מתוצאת ה-×4 כשיש יותר מ-8 אאוטים.</p>\n"
    howto = {"@type": "HowTo", "name": "איך משתמשים בכלל 4 ו-2", "totalTime": "PT1M", "step": [
        {"@type": "HowToStep", "position": 1, "name": "לספור אאוטים", "text": "סופרים את הקלפים שלא נראו ומשלימים את היד, למשל 9 לפלאש דרו."},
        {"@type": "HowToStep", "position": 2, "name": "להכפיל", "text": "מכפילים ב-2 כשנשאר קלף אחד לבוא, או ב-4 אם בטוח רואים גם את הטרן וגם את הריבר."},
        {"@type": "HowToStep", "position": 3, "name": "להשוות למחיר", "text": "עושים קול אם התוצאה גבוהה מהאקוויטי שסיכויי הקופה דורשים, אחרת פולד."}]}
    P(slug="rule-of-2-and-4", crumb="כלל 4 ו-2", nav="כלל 4 ו-2",
      title="כלל 4 ו-2 בפוקר: חישוב סיכויים מהיר, נבדק במדויק",
      desc="כלל 4 ו-2 הופך אאוטים לסיכויים: אאוטים × 2 לקלף אחד, × 4 לשניים. מושווה למתמטיקה המדויקת ל-1 עד 18 אאוטים, עם מתי ×4 מטעה.",
      h1="כלל 4 ו-2 בפוקר: איך מחשבים סיכויים מהר",
      define="כלל 4 ו-2 הוא קיצור דרך לחישוב סיכויים בפוקר: מכפילים את מספר האאוטים ב-2 (קלף אחד) או ב-4 (שני קלפים).",
      about=["כלל 4 ו-2", "אאוטים"], kw="כלל 4 ו-2, חישוב סיכויים בפוקר, כלל 2 ו-4, אאוטים, איך לחשב סיכויים",
      answer=(f"כלל 4 ו-2 מעריך את הסיכוי לפגוע בדרו: מכפילים את האאוטים ב-2 כשנשאר קלף אחד לבוא, או ב-4 כשנשארים שני קלפים. "
              f"פלאש דרו (9 אאוטים) הוא בערך 18% לקלף אחד ו-36% לשניים. המספרים המדויקים הם {pct(turn_only(9), 1)} ו-{pct(flop_to_river(9), 1)}. משתמשים ב-×4 רק כשבטוח רואים את שני הקלפים."),
      body=body, cta=[("לתרגל קול או פולד בחינם", "#math"), ("לקרוא את שיעור המתמטיקה המהירה", "#learn/quick-math")],
      faqs=[("מה זה כלל 4 ו-2 בפוקר?", "קיצור שהופך אאוטים לאחוזים: אאוטים × 2 הוא הסיכוי לפגוע בקלף הבא, ואאוטים × 4 הוא הסיכוי בשני הקלפים הבאים."),
            ("האם כלל 4 ו-2 מדויק?", f"הוא מדויק בטווח של בערך נקודת אחוז אחת עד 8 אאוטים. הוא מעריך יתר על המידה דרואים גדולים: 15 אאוטים × 4 = 60%, אבל הסיכוי המדויק הוא {pct(flop_to_river(15), 1)}."),
            ("מתי להשתמש בכלל ×4?", "רק כשבטוח רואים גם את הטרן וגם את הריבר, בדרך כלל כי היריב באול-אין. אחרת משתמשים ב-×2 ומשלמים על קלף אחד בכל פעם."),
            ("האם זה כלל 2 ו-4 או כלל 4 ו-2?", "שני השמות מתארים את אותו קיצור: ×4 בפלופ כשנשארים שני קלפים, ×2 כשנשאר קלף אחד.")],
      ld_extra=[])

    # ---- hand rankings
    C = math.comb
    counts = [("רויאל פלאש", "A♠ K♠ Q♠ J♠ T♠", "A, K, Q, J, 10 מאותה צורה", 4),
              ("סטרייט פלאש (רצף צבע)", "9♥ 8♥ 7♥ 6♥ 5♥", "חמישה ברצף, צורה אחת", 10 * 4 - 4),
              ("פור אוף א קיינד (קארה, רביעייה)", "Q♣ Q♦ Q♥ Q♠ 7♦", "ארבעה קלפים מדרגה אחת", 13 * 48),
              ("פול האוס", "K♠ K♦ K♥ 4♣ 4♠", "שלישייה ועוד זוג", 13 * C(4, 3) * 12 * C(4, 2)),
              ("פלאש (צבע)", "A♦ J♦ 8♦ 5♦ 2♦", "חמישה מאותה צורה, לא ברצף", C(13, 5) * 4 - 40),
              ("סטרייט (רצף)", "T♣ 9♦ 8♠ 7♥ 6♣", "חמישה ברצף, צורות מעורבות", 10 * 4 ** 5 - 40),
              ("שלישייה (טריפס)", "7♠ 7♦ 7♥ K♣ 2♦", "שלושה קלפים מדרגה אחת", 13 * C(4, 3) * C(12, 2) * 16),
              ("שני זוגות (זוגיים)", "J♠ J♦ 5♥ 5♣ A♦", "שני זוגות שונים", C(13, 2) * 36 * 44),
              ("זוג", "9♠ 9♥ A♦ Q♣ 4♠", "שני קלפים מדרגה אחת", 13 * 6 * C(12, 3) * 64),
              ("קלף גבוה", "A♠ Q♦ 9♣ 6♥ 3♠", "אף אחד מהנ\"ל", (C(13, 5) - 10) * (4 ** 5 - 4))]
    total = C(52, 5)
    assert sum(c[3] for c in counts) == total
    rows = [[f"{i + 1}. {n}", f'<bdi dir="ltr">{E(ex)}</bdi>', E(d), f"{c:,}", f"{c / total * 100:.4f}%" if c / total < 0.01 else f"{c / total * 100:.2f}%"] for i, (n, ex, d, c) in enumerate(counts)]
    body = "<h2>טבלת דירוג הידיים בפוקר</h2>\n" + table(["יד", "דוגמה", "מה זה", "צירופים של 5 קלפים", "הסתברות"], rows,
                                                         f"מהטובה ביותר לגרועה ביותר. הספירות מדויקות ליד אקראית של חמישה קלפים (מתוך {total:,}).", (3, 4))
    body += "<p>שמות נפוצים בעברית: פלאש נקרא גם <b>צבע</b>, סטרייט נקרא גם <b>רצף</b>, פור אוף א קיינד נקרא <b>קארה</b> (או רביעייה), ושני זוגות נקראים גם <b>זוגיים</b>.</p>\n"
    body += "<h2>שוברי שוויון</h2>\n<ul><li>לצורות אין דירוג: שתי ידיים שוות מתחלקות בקופה.</li><li>אותו סוג יד: הדרגות הגבוהות מנצחות (פלאש עם מלך גבוה מנצח פלאש עם מלכה גבוהה).</li><li>אותו זוג: הקיקר, הקלף הגבוה ביותר שלך שלא בזוג, מכריע.</li><li>בטקסס הולדם משחקים את חמשת הקלפים הטובים ביותר מבין שני הקלפים שלך וחמשת קלפי הבורד, ולכן הבורד יכול לשחק לשני השחקנים.</li><li>האס משחק גבוה או נמוך: A-2-3-4-5 הוא הסטרייט הנמוך ביותר, T-J-Q-K-A הגבוה ביותר.</li></ul>\n"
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
        trows.append([f"דרג {i + 1}: נפתחות מ{SEAT_LONG[p]}", hand_list(tiers[p]), f"{n / 1326 * 100:.1f}%"])
    body += "<h2>דירוג ידיים בפריפלופ: ידי הפתיחה הטובות ביותר</h2>\n<p>לפני הפלופ יש 169 ידיים התחלתיות שונות. דירוג שימושי הוא המושב המוקדם ביותר שממנו סולבר של שולחן 6 פותח יד לפחות חצי מהזמן: הידיים שמספיק חזקות לפתיחה ראשונה מאנדר דה גאן הן הטובות ביותר, וכל מושב מאוחר יותר מוסיף ידיים חלשות יותר. ידיים בגבול קרובות זו לזו והסולבר מערבב אותן (למשל זוגות קטנים מאנדר דה גאן), ולכן דרגים שכנים כמעט שווים.</p>\n"
    body += table(["דרג", "ידיים", "חלק מכל הידיים"], trows, "דרגי ידיים התחלתיות מפתרון הפריפלופ של RangeLab לשולחן 6 עם 100bb", (2,))
    body += f'<p>{len(rest)} סוגי הידיים הנותרים הם פולד גם מהבאטן (סמול בליינד משחק חלק מהן). ראו את <a href="../preflop-charts/">טבלאות הפריפלופ</a> לרשתות המלאות. לחוקי המשחק המלאים: <a href="../texas-holdem-rules/">חוקי פוקר טקסס הולדם</a>.</p>\n'
    P(slug="hand-rankings", crumb="דירוג ידיים", nav="דירוג ידיים",
      title="דירוג ידיים בפוקר: סדר הידיים המנצחות, טבלה וסיכויים",
      desc="דירוג ידיים בפוקר, מרויאל פלאש עד קלף גבוה, עם השמות בעברית (צבע, רצף, קארה, זוגיים), דוגמאות וסיכויים מדויקים. מה מנצח בפוקר?",
      h1="דירוג ידיים בפוקר: סדר הידיים מהחזקה לחלשה",
      define="דירוג ידיים בפוקר הוא הסדר שקובע מי מנצח בשואודאון, מרויאל פלאש (החזקה ביותר) ועד קלף גבוה (החלשה ביותר).",
      about=["דירוג ידיים", "סדר ידיים מנצחות"], kw="דירוג ידיים בפוקר, סדר ידיים בפוקר, סדר ידיים מנצחות בפוקר, חוזק ידיים בפוקר, טבלת פוקר ידיים, מה מנצח בפוקר, צבע, רצף, קארה",
      answer=("מהחזקה לחלשה: רויאל פלאש, סטרייט פלאש, פור אוף א קיינד (קארה), פול האוס, פלאש (צבע), סטרייט (רצף), שלישייה, שני זוגות (זוגיים), "
              "זוג וקלף גבוה. פלאש מנצח סטרייט, ופול האוס מנצח פלאש. צורות אף פעם לא שוברות שוויון; הקלפים הגבוהים או הקיקר שוברים."),
      body=body, cta=[("ללמוד את היסודות בחינם", "#learn/basics"), ("לבחון את עצמך: מי מנצח?", "#math")],
      faqs=[("מה סדר הידיים בפוקר?", "סדר הידיים בפוקר, מהחזקה לחלשה: רויאל פלאש, סטרייט פלאש, פור אוף א קיינד (קארה), פול האוס, פלאש (צבע), סטרייט (רצף), שלישייה, שני זוגות (זוגיים), זוג וקלף גבוה. היד שגבוהה יותר ברשימה מנצחת בשואודאון."),
            ("מה מנצח בפוקר: צבע או רצף?", f"צבע (פלאש) מנצח רצף (סטרייט). פלאש נדיר יותר: {counts[4][3]:,} פלאשים של חמישה קלפים מול {counts[5][3]:,} סטרייטים, ולכן הוא מדורג גבוה יותר."),
            ("מה מנצח בפוקר: פול האוס או צבע?", "פול האוס (שלישייה ועוד זוג) מנצח צבע (פלאש), כי הוא מדורג מעליו."),
            ("מה מנצח בפוקר: זוגיים או שלישייה?", "שלישייה מנצחת שני זוגות (זוגיים). שלישייה היא שלושה קלפים מאותה דרגה, והיא מדורגת מעל שני זוגות."),
            ("מהי היד ההתחלתית הטובה ביותר בטקסס הולדם?", "זוג אסים (AA). כל מושב פותח אותה, והיא רייז מכל פוזישן בפתרון ש-RangeLab משתמש בו."),
            ("מה מנצח קארה (פור אוף א קיינד)?", "רק סטרייט פלאש, ורויאל פלאש שהוא הסטרייט פלאש הגבוה ביותר."),
            ("האם צורות חשובות בדירוג ידיים בפוקר?", "לא. בטקסס הולדם כל הצורות שוות; שתי ידיים זהות בצורות שונות מתחלקות בקופה.")])

    # ---- positions
    order_pre = ["UTG", "HJ", "CO", "BTN", "SB", "BB"]
    rows = []
    for i, p in enumerate(order_pre):
        post = ["SB", "BB", "UTG", "HJ", "CO", "BTN"].index(p) + 1
        opn = pct(op[p]) + (f" + {pct(R['SB']['limpPct'])} לימפ" if p == "SB" else "") if p in op else "— (מגן במקום)"
        rows.append([f"{SEAT_LONG[p]} ({p})", str(i + 1), str(post), opn, E(D["seatTip"][p][0].upper() + D["seatTip"][p][1:])])
    body = "<h2>6 הפוזישנים בשולחן של 6 שחקנים</h2>\n" + table(
        ["פוזישן", "פועל בפריפלופ", "פועל אחרי הפלופ", "פותח (סולבר)", "מה זה אומר"], rows,
        "סדר הפעולה וריינג' הפתיחה לפי מושב, שולחן 6, 100bb", (1, 2))
    body += "<h2>למה פוזישן חשוב</h2>\n<p>לפעול אחרון אומר שרואים מה היריב עושה לפני שמחליטים, בכל סבב אחרי הפלופ. המידע הזה שווה כל כך הרבה שאותה יד יכולה להיות רייז מהבאטן ופולד מאנדר דה גאן. בגלל זה גם סמול בליינד, שפועל ראשון אחרי הפלופ, פותח פחות מהבאטן למרות שנשאר מאחוריו רק שחקן אחד.</p>\n"
    body += "<h2>פוזישנים בשולחן מלא (9 שחקנים)</h2>\n<p>בשולחן מלא יש שלושה מושבים מוקדמים לפני הייג'ק: UTG, UTG+1 ו-UTG+2 (נקראים גם פוזישן מוקדם ואמצעי). ארבעת המושבים האחרונים נשארים עם אותם שמות: הייג'ק, קאטאוף, באטן ואחריהם הבליינדים. הטבלאות של RangeLab הן לשולחן 6, וזה זהה לשולחן מלא אחרי ששלושת השחקנים הראשונים עשו פולד.</p>\n"
    P(slug="poker-positions", crumb="פוזישנים בפוקר", nav="פוזישנים",
      title="פוזישנים בפוקר: באטן, קאטאוף, בליינד ועוד (שולחן 6)",
      desc=f"פוזישנים בפוקר בשולחן 6: מה זה באטן, UTG, הייג'ק, קאטאוף ובליינדים, סדר הפעולה, וכמה ידיים סולבר פותח מכל אחד ({pct(op['UTG'])} עד {pct(op['BTN'])}).",
      h1="פוזישנים בפוקר מוסברים: באטן, קאטאוף, UTG והבליינדים",
      define="פוזישן בפוקר הוא המושב שלך ביחס לבאטן (הדילר), והוא קובע מתי אתה פועל בכל סבב: ככל שמאוחר יותר, יש לך יותר מידע.",
      about=["פוזישן", "באטן"], kw="פוזישנים בפוקר, מה זה באטן בפוקר, מה זה בליינד, UTG, קאטאוף, הייג'ק, מושבים בפוקר",
      answer=(f"בשולחן 6 הפוזישנים, לפי סדר הפעולה בפריפלופ, הם: אנדר דה גאן (UTG), הייג'ק (HJ), קאטאוף (CO), באטן (BTN), סמול בליינד (SB) וביג בליינד (BB). "
              f"אחרי הפלופ הבליינדים פועלים ראשונים והבאטן אחרון, ולכן הוא המושב הטוב ביותר: סולבר פותח שם {pct(op['BTN'])} מהידיים לעומת {pct(op['UTG'])} מ-UTG."),
      body=body, cta=[("לתרגל כל מושב בחינם", "#train"), ("לקרוא את שיעור הפוזישן", "#learn/position")],
      faqs=[("מה זה באטן בפוקר?", "באטן (BTN) הוא מושב הדילר, שמסומן בכפתור שעובר שחקן אחד שמאלה בכל יד. הוא פועל אחרון בכל סבב אחרי הפלופ ולכן הוא המושב הטוב ביותר בשולחן."),
            ("מה זה סמול בליינד וביג בליינד?", "הבליינדים הם הימורי חובה שמניחים לפני שהקלפים מחולקים: סמול בליינד (SB) מניח 0.5bb וביג בליינד (BB) מניח 1bb. הם המושבים משמאל לבאטן, והם פועלים ראשונים אחרי הפלופ."),
            ("מהו הפוזישן הטוב ביותר בפוקר?", "הבאטן. הוא פועל אחרון בכל סבב אחרי הפלופ, ולכן הוא פותח הכי הרבה ידיים: בערך " + pct(op["BTN"]) + " בפתרון של שולחן 6."),
            ("מה זה UTG בפוקר?", "אנדר דה גאן (Under the Gun): השחקן הראשון שפועל לפני הפלופ, מיד משמאל לביג בליינד. כשחמישה שחקנים עוד פועלים אחריו, הוא משחק את הריינג' ההדוק ביותר."),
            ("מהם הייג'ק וקאטאוף?", "קאטאוף הוא המושב ממש לפני הבאטן; הייג'ק הוא המושב שלפני הקאטאוף. בשולחן 6 הם המושב השני והשלישי לפעול."),
            ("מי פועל ראשון אחרי הפלופ?", "סמול בליינד, או השחקן הראשון שעדיין ביד משמאלו. הבאטן פועל אחרון.")])

    # ---- Texas Hold'em rules
    rank_rows = [[f"{i + 1}. {n}", f'<bdi dir="ltr">{E(ex)}</bdi>', E(d)] for i, (n, ex, d, _) in enumerate(counts)]
    body = "<h2>מה צריך כדי לשחק</h2>\n<p>משחקים עם חפיסה רגילה של 52 קלפים, בלי ג'וקרים, ועם צ'יפים. סביב שולחן יושבים בין שניים לעשרה שחקנים: בשולחן 6 (6-max) עד שישה, ובשולחן מלא עד תשעה או עשרה. בגרסה הנפוצה, <b>נו-לימיט</b>, אפשר להמר בכל סכום עד כל הצ'יפים שלך (אול-אין). כל מי שנשאר ביד מתחרה על <b>הקופה</b>, כל הצ'יפים שהימרו עד עכשיו.</p>\n"
    body += "<h2>הבאטן והבליינדים</h2>\n<p>לפני כל יד מסמנים מי הדילר עם <b>באטן</b> (BTN), כפתור שעובר בכל יד מקום אחד שמאלה. שני השחקנים שמשמאל לבאטן מניחים <b>בליינדים</b>, הימורי חובה שיוצרים קופה לפני שמישהו קיבל קלפים.</p>\n"
    body += table(["מושב", "מה עושה לפני החלוקה", "מתי פועל"], [
        ["באטן (BTN)", "לא מניח כלום, הוא הדילר", "אחרון אחרי הפלופ"],
        ["סמול בליינד (SB)", "מניח 0.5bb (חצי ביג בליינד)", "ראשון אחרי הפלופ"],
        ["ביג בליינד (BB)", "מניח 1bb (ביג בליינד אחד)", "אחרון לפני הפלופ"]], "הבאטן והבליינדים בכל יד")
    body += '<p>סדר הישיבה משפיע על הכול: <a href="../poker-positions/">פוזישנים בפוקר</a> מסביר למה הבאטן המושב הטוב ביותר.</p>\n'
    body += "<h2>איך מחלקים</h2>\n<p>הדילר מחלק לכל שחקן שני קלפים סגורים, <b>קלפי יד</b> (hole cards), אחד אחד, החל מהסמול בליינד. רק אתה רואה את הקלפים שלך. אחר כך נחשפים על השולחן חמישה <b>קלפים משותפים</b> (הבורד), שכולם משתמשים בהם.</p>\n"
    body += "<h2>ארבעת סבבי ההימורים</h2>\n" + table(["סבב", "מה נחשף", "מי פועל ראשון"], [
        ["1. פריפלופ", "אין עדיין קלפים משותפים", "אנדר דה גאן (UTG), השחקן משמאל לביג בליינד. הביג בליינד פועל אחרון"],
        ["2. פלופ", "שלושה קלפים משותפים", "השחקן הראשון משמאל לבאטן שעדיין ביד"],
        ["3. טרן", "קלף משותף רביעי", "אותו סדר"],
        ["4. ריבר", "קלף משותף חמישי ואחרון", "אותו סדר"]], "בכל סבב מתחיל סבב הימורים חדש")
    body += "<p>לפני הפלופ, הטרן והריבר מחלקים קלף שרוף (מושלך בלי להסתכל). סבב ההימורים נגמר כשכל השחקנים שנשארו שמו אותו סכום בקופה, או כשכולם עושים פולד חוץ מאחד: הוא לוקח את הקופה בלי להראות קלפים.</p>\n"
    body += "<h2>מה אפשר לעשות כשמגיע התור שלך</h2>\n" + table(["פעולה", "מה זה", "מתי אפשר"], [
        ["פולד (fold)", "לוותר על היד ולהפסיד את מה ששמת", "תמיד"],
        ["צ'ק (check)", "לעבור את התור בלי להמר", "רק אם אף אחד לא הימר בסבב"],
        ["בט (bet)", "להמר צ'יפים", "רק אם אף אחד לא הימר בסבב"],
        ["קול (call)", "לשלם את ההימור הקיים", "כשיש הימור לפניך"],
        ["רייז (raise)", "להעלות את ההימור הקיים", "כשיש הימור לפניך; ברוב המשחקים לפחות בגודל ההימור האחרון"],
        ["אול-אין (all-in)", "להמר את כל הצ'יפים", "תמיד"]], "ששת המהלכים בטקסס הולדם")
    body += "<h2>שואודאון: מי מנצח</h2>\n<p>אם יותר משחקן אחד נשאר אחרי הריבר, יש <b>שואודאון</b> והשחקנים מראים קלפים. השחקן שעשה את ההימור או הרייז האחרון מראה ראשון. כל שחקן בונה את <b>חמשת הקלפים הטובים ביותר</b> מתוך שבעה: שני קלפי היד שלו וחמשת הקלפים המשותפים, בכל שילוב. אפשר להשתמש בשני קלפי יד, באחד או באף אחד (אז הבורד כולו משחק). היד החזקה ביותר לוקחת את הקופה, ואם שתי ידיים שוות הקופה מתחלקת.</p>\n"
    body += "<h2>סדר הידיים בפוקר, מהחזקה לחלשה</h2>\n" + table(["יד", "דוגמה", "מה זה"], rank_rows, "בעברית נפוצים גם: צבע (פלאש), רצף (סטרייט), קארה (פור אוף א קיינד), זוגיים (שני זוגות)")
    body += '<p>הסדר המלא, ההסתברויות ושוברי השוויון נמצאים בעמוד <a href="../hand-rankings/">דירוג ידיים בפוקר</a>.</p>\n'
    body += "<h2>מה לומדים אחרי החוקים</h2>\n<p>החוקים לוקחים כמה דקות; ההחלטות הן החלק הקשה. מתחילים לומדים קודם אילו ידיים לשחק מכל מושב, ואז סיכויי קופה ואאוטים.</p>\n"
    body += '<ul><li><a href="../learn-poker/">פוקר למתחילים: מסלול הלימוד המלא</a></li><li><a href="../poker-positions/">פוזישנים בפוקר</a></li><li><a href="../hand-rankings/">דירוג ידיים בפוקר</a></li><li><a href="../glossary/">מילון פוקר בעברית</a></li><li><a href="../preflop-charts/">טבלאות פריפלופ: אילו ידיים לפתוח</a></li></ul>\n'
    steps = [("מניחים בליינדים", "הסמול בליינד (0.5bb) והביג בליינד (1bb) מניחים הימורי חובה, והבאטן מסמן את הדילר."),
             ("מחלקים שני קלפים לכל שחקן", "כל שחקן מקבל שני קלפים סגורים, ומתחיל סבב הימורים ראשון (פריפלופ)."),
             ("הפלופ", "נחשפים שלושה קלפים משותפים ומתחיל סבב הימורים."),
             ("הטרן", "נחשף קלף משותף רביעי ומתחיל סבב הימורים."),
             ("הריבר", "נחשף קלף משותף חמישי ואחרון ומתחיל סבב הימורים אחרון."),
             ("שואודאון", "השחקנים שנשארו מראים קלפים, והיד הטובה ביותר מחמישה קלפים לוקחת את הקופה.")]
    howto = {"@type": "HowTo", "name": "איך משחקים יד של פוקר טקסס הולדם", "inLanguage": "he", "step": [
        {"@type": "HowToStep", "position": i + 1, "name": n, "text": t} for i, (n, t) in enumerate(steps)]}
    P(slug="texas-holdem-rules", crumb="חוקי פוקר טקסס הולדם", nav="חוקי פוקר", trail=[("ללמוד פוקר", SITE + "learn-poker/")],
      title="חוקי פוקר טקסס הולדם: מדריך מלא למתחילים",
      desc="חוקי פוקר טקסס הולדם בעברית: בליינדים, חלוקת קלפים, ארבעה סבבי הימורים, פולד, קול ורייז, שואודאון וסדר הידיים. איך לשחק פוקר, צעד אחר צעד.",
      h1="חוקי פוקר טקסס הולדם בעברית: איך משחקים צעד אחר צעד",
      define="טקסס הולדם הוא סוג הפוקר הנפוץ ביותר: כל שחקן מקבל שני קלפים סגורים, חמישה קלפים משותפים נחשפים על השולחן, ומנצח מי שמרכיב את חמשת הקלפים הטובים ביותר.",
      about=["חוקי פוקר", "איך לשחק פוקר"], kw="חוקי פוקר, חוקי פוקר טקסס הולדם, טקסס הולדם חוקים, חוקי פוקר בעברית, איך לשחק פוקר, פוקר למתחילים",
      answer=("משחקים בארבעה סבבי הימורים: פריפלופ, פלופ (שלושה קלפים משותפים), טרן וריבר (קלף נוסף בכל אחד). בתחילת היד שני שחקנים מניחים בליינדים, וכל שחקן מקבל שני קלפים סגורים. "
              "בכל תור אפשר לעשות פולד, צ'ק, קול, בט או רייז. מי שנשאר לשואודאון מרכיב את חמשת הקלפים הטובים ביותר משבעה, והיד הגבוהה ביותר לוקחת את הקופה."),
      body=body, cta=[("לתרגל טקסס הולדם בחינם", "#train"), ("ללמוד את היסודות בשיעור", "#learn/basics")], ld_extra=[howto],
      faqs=[("איך משחקים טקסס הולדם?", "כל שחקן מקבל שני קלפים סגורים, ונחשפים חמישה קלפים משותפים: שלושה בפלופ, אחד בטרן ואחד בריבר. אחרי כל שלב יש סבב הימורים. מי שנשאר בסוף מרכיב את חמשת הקלפים הטובים ביותר משבעה, והיד הגבוהה ביותר מנצחת ולוקחת את הקופה."),
            ("כמה קלפים מקבל כל שחקן בטקסס הולדם?", "שניים, סגורים, שרק הוא רואה. חמשת הקלפים האחרים משותפים וחשופים על השולחן. בשואודאון כל שחקן משחק את חמשת הקלפים הטובים ביותר מתוך שבעת הקלפים האלה."),
            ("מה זה בליינד בפוקר?", "בליינד הוא הימור חובה שמניחים לפני שהקלפים מחולקים. שני השחקנים משמאל לבאטן מניחים אותו: סמול בליינד מניח חצי ביג בליינד (0.5bb) וביג בליינד מניח אחד (1bb). הוא יוצר קופה שיש על מה להילחם עליה."),
            ("מה ההבדל בין קול לרייז בפוקר?", "קול הוא לשלם את אותו סכום כמו ההימור הקיים, בלי להעלות. רייז הוא להעלות את ההימור: משלמים אותו ומוסיפים עוד, וכל השחקנים שנשארו צריכים להחליט שוב."),
            ("מה מנצח בפוקר?", "היד עם הדירוג הגבוה ביותר: רויאל פלאש, סטרייט פלאש, פור אוף א קיינד (קארה), פול האוס, פלאש (צבע), סטרייט (רצף), שלישייה, שני זוגות (זוגיים), זוג וקלף גבוה. אם הדירוג זהה, הקלפים הגבוהים או הקיקר מכריעים."),
            ("מה זה נו-לימיט בפוקר?", "נו-לימיט (no-limit) אומר שאפשר להמר כל סכום עד כל הצ'יפים שיש לך, גם בלי תקרה. ההימור הגדול ביותר נקרא אול-אין. זו הגרסה הנפוצה ביותר של טקסס הולדם, והיא מה ש-RangeLab מלמד.")])

    # ---- push/fold hub + per-stack pages
    N = D["nash"]
    rows = [[f'<a href="{st}bb/">{st}bb</a>', pct(N[str(st)]["push"]["pct"], 1), pct(N[str(st)]["call"]["pct"], 1)] for st in D["stacks"]]
    body = "<h2>ריינג'ים של אול-אין או פולד לפי גודל סטאק</h2>\n" + table(["סטאק אפקטיבי", "אול-אין של סמול בליינד", "קול של ביג בליינד"], rows,
                                                             "איזה חלק מכל הידיים, שיווי משקל נאש ראש בראש, סמול בליינד מול ביג בליינד, בלי אנטים", (1, 2))
    body += "<p>איך חישבנו: האקוויטי באול-אין של כל יד התחלתית מול כל יד אחרת (עם הסרת קלפים), ואז fictitious play עד ששום שחקן לא יכול להרוויח משינוי של יד אחת. המאמן שומר את ה-EV של כל מהלך לכל יד; ידיים שנמצאות עד 0.08bb מאפס נבדקות כנכונות עם כל אחד משני המהלכים.</p>\n"
    body += "<h2>מגבלות</h2>\n<p>הטבלאות האלה מדויקות למצב שהן מתארות: סמול בליינד מול ביג בליינד, כולם האחרים עשו פולד, בלי אנטים. אנטים מרחיבים את שני הריינג'ים, יותר שחקנים מאחור מצמצמים את הדוחף, וקפיצות פרסים בטורניר (ICM) יכולות להפוך את המהלך הנכון להדוק יותר ממה שמוצג.</p>\n"
    body += "<h2>טבלאות לפי סטאק</h2>\n<p>" + " &middot; ".join(f'<a href="{st}bb/">טבלת אול-אין או פולד ל-{st}bb</a>' for st in D["stacks"]) + "</p>\n"
    P(slug="push-fold-chart", crumb="טבלאות אול-אין או פולד", nav="אול-אין או פולד",
      title="טבלת אול-אין או פולד בפוקר: ריינג'ים של נאש, 5-20bb",
      desc=f"טבלאות אול-אין או פולד (push/fold) מחישוב נאש ראש בראש: סמול בליינד דוחף {pct(N['10']['push']['pct'])} ב-10bb, ביג בליינד עושה קול {pct(N['10']['call']['pct'])}. רשתות ל-5, 8, 10, 12, 15 ו-20bb.",
      h1="טבלאות אול-אין או פולד בפוקר: ריינג'ים של נאש לאול-אין ולקול",
      define="אול-אין או פולד (push/fold) היא אסטרטגיה לסטאק קצר, בערך 20bb או פחות, שבה כל מהלך הוא אול-אין או פולד.",
      about=["אול-אין", "סטאק קצר"], kw="אול אין בפוקר, push fold, טבלת אול-אין או פולד, סטאק קצר, נאש",
      answer=(f"עם סטאק קצר, המהלך הטוב ביותר של סמול בליינד כשכולם עושים לפניו פולד הוא לרוב אול-אין או פולד. בפתרון נאש מדויק ראש בראש בלי אנטים, "
              f"סמול בליינד דוחף {pct(N['10']['push']['pct'])} מהידיים ב-10bb ו-{pct(N['20']['push']['pct'])} ב-20bb, "
              f"וביג בליינד עושה קול ב-{pct(N['10']['call']['pct'])} וב-{pct(N['20']['call']['pct'])}. ככל שהסטאק קצר יותר, דוחפים יותר ידיים."),
      body=body, cta=[("לתרגל אול-אין או פולד בחינם", "#train"), ("לקרוא את שיעור הסטאק הקצר", "#learn/push-fold")],
      faqs=[("מהי טבלת אול-אין או פולד?", "טבלה שמראה עם אילו ידיים לעשות אול-אין (push) או פולד כשהסטאק קצר, ועם אילו ידיים לעשות קול על אול-אין. הטבלאות של RangeLab הן שיווי משקל נאש ראש בראש, סמול בליינד מול ביג בליינד."),
            ("מתי לשחק אול-אין או פולד?", "בדרך כלל בערך ב-15bb או פחות, ועד 20bb זה יכול להיות צמוד. רייז רגיל היה מחייב חלק גדול מהסטאק בכל מקרה, ואול-אין אומר שאי אפשר לבלף אותך אחר כך ביד."),
            ("למה ביג בליינד עושה קול בפחות ידיים ממה שסמול בליינד דוחף?", "הדוחף יכול לקחת את הבליינדים מיד כשביג בליינד עושה פולד. מי שעושה קול מסכן את כל הסטאק בלי האפשרות הזו, ולכן הוא צריך יד חזקה יותר."),
            ("האם הטבלאות האלה מתאימות לטורנירים?", "הן chip-EV מדויק לקרב הבליינדים ראש בראש בלי אנטים. עם אנטים, יותר שחקנים מאחור או קפיצות פרסים (ICM) הריינג'ים הנכונים משתנים, ולכן כדאי להתייחס אליהן כנקודת פתיחה.")])
    for st in D["stacks"]:
        s = str(st)
        def pf_cell(role):
            def cell(k):
                ev = N[s][role]["ev"][k]
                c = ("r" if role == "push" else "c") if ev >= 0.08 else "" if ev <= -0.08 else ("m" if role == "push" else "cf")
                return c, f"{k}: EV של {'אול-אין' if role == 'push' else 'קול'} {ev:+.2f}bb מול פולד"
            return cell
        edge = {role: order_keys(D, [k for k, v in N[s][role]["ev"].items() if abs(v) < 0.08]) for role in ("push", "call")}
        body = f"<h2>סמול בליינד: אול-אין או פולד ב-{st}bb</h2>\n" + grid(D, pf_cell("push"), f"ריינג' אול-אין של סמול בליינד ב-{st}bb (אול-אין כשכולם עושים פולד לפניו)")
        body += legend([("var(--raise)", "אול-אין"), ("linear-gradient(135deg,var(--raise) 50%,var(--fold-cell) 50%)", "כל אחד מהם (עד 0.08bb)"), ("var(--fold-cell)", "פולד")])
        body += f"<p>לדחוף בערך <b>{pct(N[s]['push']['pct'], 1)}</b> מהידיים. ידיים גבוליות ב-{st}bb: {hand_list(edge['push'])}.</p>\n"
        body += f"<h2>ביג בליינד: קול או פולד מול אול-אין ב-{st}bb</h2>\n" + grid(D, pf_cell("call"), f"ריינג' הקול של ביג בליינד ב-{st}bb מול אול-אין של סמול בליינד")
        body += legend([("var(--call)", "קול"), ("linear-gradient(135deg,var(--call) 50%,var(--fold-cell) 50%)", "כל אחד מהם (עד 0.08bb)"), ("var(--fold-cell)", "פולד")])
        body += f"<p>לעשות קול בערך עם <b>{pct(N[s]['call']['pct'], 1)}</b> מהידיים. ידיים גבוליות ב-{st}bb: {hand_list(edge['call'])}.</p>\n"
        body += "<h2>גדלי סטאק אחרים</h2>\n<p>" + " &middot; ".join(f'<a href="../{x}bb/">{x}bb</a>' for x in D["stacks"] if x != st) + ' &middot; <a href="../">כל הסטאקים</a></p>\n'
        ev = N[s]
        P(slug=f"push-fold-chart/{st}bb", crumb=f"{st}bb", nav=f"אול-אין או פולד {st}bb", trail=[("טבלאות אול-אין או פולד", SITE + "push-fold-chart/")],
          title=f"טבלת אול-אין או פולד ל-{st}bb: ריינג'ים של נאש",
          desc=f"טבלת אול-אין או פולד ל-{st}bb מפתרון נאש ראש בראש מדויק: סמול בליינד דוחף {pct(ev['push']['pct'], 1)} מהידיים, ביג בליינד עושה קול {pct(ev['call']['pct'], 1)}. EV לכל יד.",
          h1=f"טבלת אול-אין או פולד ל-{st}bb (סמול בליינד מול ביג בליינד)",
          answer=(f"עם {st} ביג בליינדים, כשכולם עושים פולד לסמול בליינד, שיווי משקל נאש דוחף בערך {pct(ev['push']['pct'], 1)} מהידיים וביג בליינד עושה קול "
                  f"על האול-אין בערך עם {pct(ev['call']['pct'], 1)}. זה chip-EV מדויק ראש בראש בלי אנטים; הרשתות למטה מראות כל יד, עם ה-EV שלה מול פולד."),
          body=body, cta=[("לתרגל אול-אין או פולד בחינם", "#train"), ("לפתוח את הטבלה האינטראקטיבית", "#charts")],
          faqs=[(f"עם אילו ידיים לדחוף ב-{st}bb?", f"מסמול בליינד, {pct(ev['push']['pct'], 1)} מהידיים עם EV חיובי ברשת למעלה; ידיים שמופיעות כגבוליות נמצאות עד 0.08bb מפולד."),
                (f"עם אילו ידיים ביג בליינד עושה קול ב-{st}bb?", f"בערך {pct(ev['call']['pct'], 1)} מהידיים: התאים הירוקים. מי שעושה קול צריך יד חזקה יותר מהדוחף, כי הוא לא יכול לזכות בבליינדים בלי שואודאון.")])

    # ---- glossary
    G = D["glossary"]
    gid = lambda t: "g-" + (re.sub(r"[^a-z0-9֐-׿]+", "-", t.lower()).strip("-") or hashlib.sha1(t.encode("utf-8")).hexdigest()[:8])
    body, terms, cur, gdef = "", [], None, {}
    for row in G:
        t, d = row[0], row[1]
        key = row[2] if len(row) > 2 and row[2] else t   # English key keeps the old #g-... anchors
        if d is None:
            if cur is not None:
                body += "</dl>\n"
            body += f"<h2>{E(t)}</h2>\n<dl class=\"gl\">\n"
            cur = t
            continue
        plain_d = re.sub(r"<[^>]+>", "", d)
        body += f'<dt id="{gid(key)}">{E(t)}<a href="#{gid(key)}" aria-label="קישור אל {E(t)}">#</a></dt><dd>{d}</dd>\n'
        terms.append({"@type": "DefinedTerm", "@id": SITE + "glossary/#" + gid(key), "name": t, "termCode": key, "alternateName": [key] if key != t else [],
                      "description": plain_d, "inLanguage": "he", "url": SITE + "glossary/#" + gid(key), "inDefinedTermSet": SITE + "glossary/#terms"})
        gdef[key] = (t, plain_d)
    body += "</dl>\n"
    n_terms = len(terms)
    GLOSS_FAQ = [("limp", "לימפ"), ("blind", "בליינד"), ("BB", "ביג בליינד"), ("flop", "פלופ"), ("turn", "טרן"), ("river", "ריבר"), ("raise", "רייז"), ("check", "צ'ק"),
                 ("all-in", "אול-אין"), ("bluff", "בלוף"), ("donk bet", "דונק"), ("tilt", "טילט"), ("flush", "פלאש (צבע)"), ("straight", "סטרייט (רצף)"),
                 ("four of a kind", "קארה (פור אוף א קיינד)"), ("bb", "bb"), ("GTO", "GTO"), ("c-bet", "סי-בט")]
    P(slug="glossary", crumb="מילון מונחים", nav="מילון מונחים",
      title="מילון פוקר בעברית: מה זה לימפ, בליינד, ריבר ועוד",
      desc=f"מילון פוקר בעברית: {n_terms} מונחים עם הסבר קצר ושם באנגלית. מה זה לימפ, בליינד, פלופ, ריבר, רייז, צ'ק, בלוף, אול-אין, פלאש (צבע), קארה ועוד.",
      h1="מילון פוקר בעברית: מה זה כל מונח בפוקר",
      define="מילון פוקר בעברית: כל מונח מוסבר במשפט ישיר, עם השם באנגלית ועם הכינויים הנפוצים בעברית.",
      about=["מונחי פוקר"], kw="מילון פוקר, מה זה לימפ בפוקר, מה זה בליינד, מה זה ריבר, מה זה פלופ, מה זה טילט, מה זה דונק, מה זה אול אין, מונחי פוקר בעברית",
      answer=(f"מילון הפוקר הזה מסביר {n_terms} מונחים שמתחילים פוגשים ראשונים: המושבים (UTG, הייג'ק, קאטאוף, באטן, בליינדים), מהלכים כמו לימפ, רייז, צ'ק ואול-אין, "
              "הסבבים (פלופ, טרן, ריבר), שמות ידיים כמו פלאש (צבע), סטרייט (רצף) וקארה, והמתמטיקה: סיכויי קופה, אאוטים ואקוויטי. לכל מונח יש קישור משלו."),
      body=body, cta=[("לפתוח את המאמן", "#train"), ("להתחיל את השיעור הראשון", "#learn/basics")],
      faqs=[(f"מה זה {lbl} בפוקר?", gdef[k][1]) for k, lbl in GLOSS_FAQ if k in gdef],
      ld_extra=[{"@type": "DefinedTermSet", "@id": SITE + "glossary/#terms", "name": "מילון הפוקר של RangeLab", "hasDefinedTerm": terms}])

    # ---- quiz
    def rfi_q(p, k):
        r, l, f = R[p]["hands"][k]["f"]
        a = "רייז" if r >= 50 else "לימפ" if l >= 50 else "פולד"
        return (f"אתה {SEAT_WHERE[p]}, כולם עשו פולד לפניך, עם 100bb. יש לך {k}. רייז או פולד?",
                ["רייז", "פולד"] + (["לימפ"] if p == "SB" else []), a, f"הסולבר משחק {k} מ-{p}: רייז {r}%" + (f", לימפ {l}%" if l else "") + f", פולד {f}%.")
    def vs_q(sid, k):
        s = next(x for x in D["vs"] if x["id"] == sid)
        t, c, f = s["hands"][k]["f"]
        best = max([("3-בט", t), ("קול", c), ("פולד", f)], key=lambda x: x[1])[0]
        return (f"{OPENER[s['opener']]} פותח ל-2.5bb ואתה ב{SEAT_LONG[s['hero']]} עם {k}. 3-בט, קול או פולד?",
                ["3-בט", "קול", "פולד"], best, f"הסולבר: 3-בט {t}%, קול {c}%, פולד {f}%.")
    def pf_q(st, role, k):
        ev = N[str(st)][role]["ev"][k]
        act = "אול-אין" if role == "push" else "קול"
        q = (f"יש לך {st}bb, כולם עשו פולד אליך בסמול בליינד עם {k}. אול-אין או פולד?" if role == "push"
             else f"יש לך {st}bb, סמול בליינד עושה אול-אין ואתה בביג בליינד עם {k}. קול או פולד?")
        return (q, [act, "פולד"], act if ev > 0 else "פולד", f"EV של נאש ל{act} מול פולד: {ev:+.2f}bb.")
    qs = []
    for b, opts in [(B[2], ["17%", "25%", "33%", "50%"]), (B[5], ["25%", "33%", "40%", "50%"]), (B[3], ["20%", "25%", "29%", "40%"])]:
        qs.append((f"היריב מהמר {b['label']}. כמה אקוויטי צריך כדי לעשות קול?", opts, f"{b['price']}%",
                   f"הימור ÷ (קופה + הימור + קול) = {b['exact']:.2f} ÷ {1 + 2 * b['exact']:.2f} = {b['price']}%."))
    qs.append(("יש לך פלאש דרו בפלופ והיריב באול-אין. באיזה אחוז בערך תפגע עד הריבר?", ["19%", "26%", "35%", "45%"],
               "35%", f"מדויק: {pct(flop_to_river(9), 1)}. כלל ×4: 9 × 4 = 36%."))
    qs.append(("בטרן יש לך סטרייט דרו אופן-אנדד. באיזה אחוז בערך תפגע בריבר?", ["9%", "17%", "24%", "32%"],
               "17%", f"מדויק: 8 ÷ 46 = {pct(river_only(8), 1)}. כלל ×2: 8 × 2 = 16%."))
    qs.append(("פלופ: יש לך גאטשוט ואתה מול הימור של שני שלישים מהקופה (לא אול-אין). קול או פולד לפי המספרים?", ["קול", "פולד"],
               "פולד", f"צריך 29%; גאטשוט פוגע בערך ב-4 × 2 = 8% בקלף הבא (במדויק {pct(turn_only(4), 1)})."))
    for p, k in [("UTG", "A5s"), ("BTN", "K8o"), ("CO", "22"), ("HJ", "QJo")]:
        qs.append(rfi_q(p, k))
    for sid, k in [("BB_vs_BTN", "A2o"), ("BB_vs_BTN", "J4s"), ("BTN_vs_CO", "AQo")]:
        qs.append(vs_q(sid, k))
    for st, role, k in [(10, "push", "K7o"), (10, "call", "A7o")]:
        qs.append(pf_q(st, role, k))
    assert len(qs) == 15, len(qs)
    body = "<p>חמש עשרה שאלות למתחילים על סיכויי קופה, אאוטים וריינג'ים בפריפלופ. בוחרים תשובה ואז פותחים את התשובה כדי לבדוק. כל תשובה באה ממתמטיקה מדויקת או מנתוני הסולבר שהמאמן משתמש בהם.</p>\n"
    for i, (q, opts, a, why) in enumerate(qs):
        body += f'<div class="q"><h3>{i + 1}. {E(q)}</h3><ol type="A">' + "".join(f"<li>{E(o)}</li>" for o in opts) + f"</ol><details><summary>להציג את התשובה</summary><p><b>{E(a)}.</b> {E(why)}</p></details></div>\n"
    body += '<p>רוצים עוד? המאמן שואל אינסוף שאלות כאלה ובודק כל אחת: <a href="../#math">סיכויי קופה ואאוטים</a>, <a href="../#train">תרגילי פריפלופ ואול-אין או פולד</a>.</p>\n'
    quiz_ld = {"@type": "Quiz", "name": "חידון פוקר חינמי למתחילים", "about": {"@type": "Thing", "name": "אסטרטגיית פוקר: סיכויי קופה, אאוטים, ריינג'ים בפריפלופ"},
               "educationalLevel": "מתחילים", "hasPart": [{"@type": "Question", "name": q, "eduQuestionType": "ברירה מרובה",
                                                              "suggestedAnswer": [{"@type": "Answer", "text": o} for o in opts if o != a],
                                                              "acceptedAnswer": {"@type": "Answer", "text": f"{a}. {why}"}} for q, opts, a, why in qs]}
    P(slug="poker-quiz", crumb="חידון פוקר", nav="חידון פוקר",
      title="חידון פוקר חינמי למתחילים: 15 שאלות עם תשובות",
      desc="חידון פוקר חינמי עם תשובות: סיכויי קופה, אאוטים, כלל 4 ו-2, ריינג'ים בפריפלופ ואול-אין או פולד. כל תשובה נבדקה מול מתמטיקה מדויקת או נתוני סולבר.",
      h1="חידון פוקר למתחילים: 15 שאלות עם תשובות",
      define="חידון פוקר הוא דרך מהירה לבדוק מה אתה יודע על סיכויי קופה, אאוטים וריינג'ים, עם תשובה מוסברת לכל שאלה.",
      about=["חידון פוקר"], kw="חידון פוקר, חידון פוקר למתחילים, שאלות על פוקר, תרגול פוקר, אימון פוקר",
      answer=("בודקים את יסודות הפוקר עם 15 שאלות חינמיות: כמה אקוויטי צריך לכל גודל הימור, באיזה אחוז דרואים פוגעים, אילו ידיים לפתוח מכל מושב, מתי לעשות 3-בט ומתי לדחוף עם סטאק קצר. "
              "כל תשובה נבדקה מול מתמטיקה מדויקת או נתוני הסולבר במאמן של RangeLab, שיש בו אינסוף שאלות כאלה."),
      body=body, cta=[("לפתוח את החידון האינסופי", "#math"), ("לתרגל מצבי פריפלופ", "#train")], kind="WebPage",
      faqs=[("האם החידון הזה חינמי?", "כן. החידון והמאמן של RangeLab חינמיים, בלי הרשמה ובלי פרסומות."),
            ("מאיפה באות התשובות?", "שאלות המתמטיקה משתמשות בנוסחאות מדויקות. תשובות הפריפלופ באות מפתרון GTOpen של RangeLab לשולחן 6 עם 100bb, ותשובות האול-אין או פולד מחישוב נאש ראש בראש מדויק.")],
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
    body = "<h2>איך לשחק פוקר: מסלול למתחילים, צעד אחר צעד</h2>\n<ol><li><b>החוקים והמילים:</b> <a href=\"../texas-holdem-rules/\">חוקי פוקר טקסס הולדם</a>, <a href=\"../hand-rankings/\">דירוג ידיים</a>, <a href=\"../poker-positions/\">פוזישנים</a> וה<a href=\"../glossary/\">מילון</a>.</li>"
    body += "<li><b>פריפלופ:</b> ללמוד את <a href=\"../preflop-charts/\">ריינג'י הפתיחה לפי פוזישן</a>, ואז מה לעשות <a href=\"../3-bet-chart/\">מול רייז</a>.</li>"
    body += "<li><b>מתמטיקת פוקר:</b> <a href=\"../pot-odds-chart/\">סיכויי קופה</a>, <a href=\"../poker-outs/\">אאוטים</a> ו<a href=\"../rule-of-2-and-4/\">כלל 4 ו-2</a>.</li>"
    body += "<li><b>סטאקים קצרים:</b> <a href=\"../push-fold-chart/\">טבלאות אול-אין או פולד</a>.</li><li><b>לבדוק את עצמך:</b> <a href=\"../poker-quiz/\">חידון הפוקר</a>, ואז לתרגל במאמן.</li></ol>\n"
    body += ("<h2>טיפים לפוקר למתחילים</h2>\n<ul><li><b>פוזישן קודם:</b> משחקים יותר ידיים מהבאטן ופחות מ-UTG.</li>"
             "<li><b>בלי לימפ:</b> שחקנים טובים כמעט תמיד פותחים ברייז או עושים פולד.</li>"
             "<li><b>פולד זה בסדר:</b> רוב הידיים ההתחלתיות לא שוות משחק, בעיקר ממושבים מוקדמים.</li>"
             "<li><b>מחשבים לפני קול:</b> משווים את הסיכוי לפגוע ל<a href=\"../pot-odds-chart/\">סיכויי הקופה</a>.</li>"
             "<li><b>מתרגלים:</b> החלטה אחת מתרגלת כל פעם עדיפה על קריאה בלבד.</li></ul>\n")
    body += f"<h2>כל {len(lessons)} השיעורים</h2>\n<p>בכל שיעור יש ידיים לדוגמה מנתוני הסולבר, כלל אצבע ושאלת בדיקה, והוא נפתח במאמן החינמי עם תרגיל.</p>\n"
    have = {l["id"] for l in static_lessons}
    body += cards([((f"learn/{l['id']}/" if l["id"] in have else f"#learn/{l['id']}"), l["title"], l["blurb"]) for l in lessons], "../")
    body += "<h2>עוד טבלאות ומדריכים</h2>\n" + cards([("hands/", "ידיים התחלתיות", "איך לשחק AA, AK, JJ, 76s ועוד, מושב אחרי מושב."), ("bb-defense-chart/", "הגנה בביג בליינד", "כמה רחב להגן מול כל פתיחה."),
                                                  ("c-bet-chart/", "טבלת סי-בט", "באיזו תדירות לעשות סי-בט בכל פלופ, מ-1,755 פלופים שנפתרו."), ("poker-odds-chart/", "טבלת סיכויי פוקר", "יריבויות בפריפלופ וסיכויים בפלופ, במדויק."),
                                                  ("preflop-charts/rake-vs-no-rake/", "עם רייק ובלי רייק", "מה רייק משנה בריינג'ים בפריפלופ.")], "../")
    if vids:
        body += "<h2>שיעורי וידאו</h2>\n" + cards([(f"videos/{s}/", t, "סרטון, מספרים מרכזיים ותמלול") for s, t in vids], "../")
    body += "<h2>עמודי מידע</h2>\n" + cards([(q["slug"] + "/", q["nav"], q["desc"]) for q in pages if "/" not in q["slug"]] + [("about/", "על RangeLab", "מי עושה את RangeLab ואיך כל מספר נוצר.")], "../")
    P(slug="learn-poker", crumb="ללמוד פוקר", nav="ללמוד פוקר",
      title="פוקר למתחילים: איך לשחק פוקר וללמוד בחינם",
      desc=f"פוקר למתחילים: איך לשחק פוקר ולהתחיל ללמוד בחינם. קורס פוקר אונליין עם {len(lessons)} שיעורים קצרים, וידאו, טבלאות וחידונים. בלי הרשמה.",
      h1="פוקר למתחילים: איך לשחק פוקר ולהתחיל ללמוד בחינם",
      define="פוקר הוא משחק קלפים שבו מנצח מי שמחזיק את היד הכי חזקה בשואודאון או מי שגורם לכולם לעשות פולד; טקסס הולדם הוא הסוג הנפוץ ביותר.",
      about=["קורס פוקר", "ללמוד פוקר"], kw="פוקר למתחילים, איך לשחק פוקר, איך לומדים לשחק פוקר, קורס פוקר למתחילים, קורס פוקר אונליין, קורס פוקר חינם, איך לשחק פוקר טוב, טיפים לפוקר",
      answer=(f"כדי ללמוד פוקר כמתחילים, מתחילים מדירוג ידיים ופוזישנים, ואז לומדים אילו ידיים לשחק מכל מושב, ואז את המתמטיקה הבסיסית: סיכויי קופה ואאוטים. "
              f"RangeLab מלמד את זה בחינם, עם {len(lessons)} שיעורים אינטראקטיביים קצרים, שיעורי וידאו ותרגילים שבודקים כל תשובה מול נתוני סולבר."),
      body=body, cta=[("להתחיל את השיעור הראשון", "#learn/basics"), ("לפתוח את המאמן", "#train")],
      faqs=[("איך לשחק פוקר למתחילים?", "מתחילים מטקסס הולדם: כל שחקן מקבל שני קלפים סגורים, חמישה קלפים משותפים נחשפים בשלושה שלבים, ויש ארבעה סבבי הימורים. מי שנשאר לשואודאון עם חמשת הקלפים הטובים ביותר לוקח את הקופה. את החוקים המלאים אפשר לקרוא בעמוד חוקי פוקר טקסס הולדם."),
            ("איך לומדים לשחק פוקר טוב?", "לומדים בשלושה צעדים: קודם החוקים ודירוג הידיים, אחר כך אילו ידיים לשחק מכל פוזישן, ואז מתמטיקה בסיסית של סיכויי קופה ואאוטים. מתרגלים כל צעד במאמן שבודק את התשובות, ולא רק קוראים עליו."),
            ("יש קורס פוקר חינם בעברית?", f"כן. RangeLab הוא קורס פוקר אונליין חינמי בעברית: {len(lessons)} שיעורים קצרים ואינטראקטיביים, שיעורי וידאו, טבלאות וחידונים, בלי הרשמה, בלי פרסומות ובלי כסף אמיתי."),
            ("מהי הדרך הטובה ביותר ללמוד פוקר בחינם?", "ללמוד כמה רעיונות מרכזיים בכל פעם ולתרגל כל אחד מיד: דירוג ידיים ופוזישנים, אחר כך ריינג'ים של פתיחה, ואז סיכויי קופה ואאוטים. מאמן שבודק את התשובות שלך חושף טעויות הרבה יותר מהר מאשר משחק לבד."),
            ("האם קשה ללמוד פוקר?", "החוקים לוקחים דקות. לשחק טוב דורש תרגול: לדעת אילו ידיים לשחק מכל מושב ולעשות חישובים מהירים עם סיכויי קופה ואאוטים. את שניהם אפשר לתרגל."),
            ("אפשר ללמוד פוקר בלי לשחק על כסף?", "כן. RangeLab חינמי, אין בו כסף אמיתי, ומתרגלים החלטות מול תשובות של סולבר במקום לסכן צ'יפים.")])

    # ---- about
    body = f"""<h2>מי עושה את RangeLab</h2>
<p>RangeLab הוא פרויקט תחביב של {E(AUTHOR_HE)}, שנבנה כדי לעזור למתחילים ללמוד נו-לימיט הולדם עם תשובות אמיתיות של סולבר במקום כללי אצבע. הוא חינמי ובקוד פתוח (MIT), בלי פרסומות, בלי חשבונות ובלי כסף אמיתי. הקוד והנתונים פתוחים ב-<a href="{REPO}">GitHub</a>, ובערוץ ה-<a href="{CHANNEL}">RangeLab Poker ב-YouTube</a> יש שיעורי וידאו קצרים.</p>
<h2 id="method">איך המספרים נוצרו</h2>
<h3>טבלאות פריפלופ (100bb, שולחן 6)</h3>
<p>פתרון פריפלופ של GTOpen (Apache-2.0) שהריץ RangeLab: שולחן {M['players']}, סטאקים של {M['stack']}bb, פתיחה ל-{M['open'][0]}bb, 3-בט ל-3 פעמים בפוזישן ול-4 פעמים בלי פוזישן, 4-בט ל-2.3 פעמים, עד ארבעה רייזים, לימפ מותר, {rake}. הפתרון רץ {M['iterations']} איטרציות עד פער best-response מצטבר של {M['gap']:.4f}bb. GTOpen מעריך כמה אקוויטי כל יד ממשת אחרי הפלופ ולא פותר כל פלופ, ולכן מיקסים קרובים הם בקירוב. מהלך שהסולבר משחק לפחות {D['preMix']}% מהזמן נחשב נכון.</p>
<h3>טבלאות אול-אין או פולד</h3>
<p>שיווי משקל נאש מדויק ראש בראש לסמול בליינד מול ביג בליינד ב-5, 8, 10, 12, 15 ו-20bb, בלי אנטים ובלי רייק: האקוויטי באול-אין של כל סוג יד מול כל סוג אחר עם הסרת קלפים, ואז fictitious play (3,000 סבבים לכל סטאק). ידיים שנמצאות עד 0.08bb מאפס נחשבות כמתאימות לשני המהלכים.</p>
<h3>אחרי הפלופ</h3>
<p>TexasSolver (AGPL-3.0, בשימוש ככלי חיצוני) על כל 1,755 הפלופים השונים לבאטן מול ביג בליינד ועל 200 פלופים לכל אחד מהמצבים קאטאוף מול ביג בליינד, סמול בליינד מול ביג בליינד ופוט של 3-בט, וכל אחד נפתר עד בערך 0.5% מהקופה. הריבר במצב יד מלאה נפתר במכשיר שלך עם poker_solver של Noam Brown שקומפל ל-WebAssembly.</p>
<h3>מתמטיקה</h3>
<p>סיכויי קופה, אאוטים וכלל 4 ו-2 משתמשים בנוסחאות מדויקות. חידוני אקוויטי משתמשים בסימולציית מונטה קרלו (12,000 חלוקות), בדרך כלל בטווח של 1% מהערך האמיתי.</p>
<p>הסיכום המלא של מה כל מקור מניח ועד כמה לסמוך עליו: <a href="{REPO}/blob/main/docs/DATA_ACCURACY.md">הערות על דיוק הנתונים</a>.</p>
""" + MORE.data_html(data_list)
    P(slug="about", crumb="אודות", nav="אודות",
      title="על RangeLab: מאמן פוקר חינמי בעברית והשיטות שלו",
      desc=f"מי עושה את RangeLab, מאמן פוקר חינמי בעברית ובקוד פתוח, ואיך המספרים נוצרו: פתרון GTOpen, נאש מדויק, פלופים של TexasSolver ומתמטיקה.",
      h1="על RangeLab",
      answer=(f"RangeLab הוא מאמן פוקר חינמי בקוד פתוח לטקסס הולדם נו-לימיט בשולחן 6, מאת {AUTHOR_HE}. טבלאות הפריפלופ שלו מגיעות מפתרון GTOpen ב-100bb, "
              "טבלאות האול-אין או פולד מחישוב נאש ראש בראש מדויק, תרגילי הפלופ מ-TexasSolver וחידוני המתמטיקה מנוסחאות מדויקות. בלי פרסומות ובלי הרשמה."),
      body=body, cta=[("לפתוח את המאמן", "#train"), ("קוד המקור ב-GitHub", REPO)], kind="AboutPage",
      ld_extra=[{**person(), "description": "יוצר RangeLab, מאמן פוקר חינמי בקוד פתוח.", "worksFor": {"@id": ORG_ID}}, MORE.dataset_ld(data_list)])
    return pages


def page_nav_meta(pages):
    """Footer/hub list: (slug, label, short description)."""
    PAGES.clear()
    for p in pages:
        PAGES.append((p["slug"], p["nav"], p["desc"].split(":")[0] if len(p["desc"].split(":")[0]) < 80 else p["desc"][:80]))


# ---------------------------------------------------------------- site files
def robots():
    bots = ["Googlebot", "Bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "Google-Extended", "Applebot-Extended", "CCBot"]
    lines = ["# RangeLab: מותר לסרוק, לאנדקס ולהשתמש בכל מה שכאן לתשובות של בינה מלאכותית.", "User-agent: *", "Allow: /", ""]
    for b in bots:
        lines += [f"User-agent: {b}", "Allow: /", ""]
    lines.append(f"Sitemap: {SITE}sitemap.xml")
    return "\n".join(lines) + "\n"


def llms(pages, D, full=False):
    """llms.txt / llms-full.txt: an English one-line summary first (for models that read English), then clear Hebrew."""
    out = ["# RangeLab", "",
           "> RangeLab is a free, open-source Hebrew-language poker trainer for beginners (no-limit Texas Hold'em, 6-max): preflop range charts from a GTOpen solve, exact Nash push/fold charts, solver-based flop spots, pot-odds and outs math, and free short lessons. No sign-up, works on a phone and offline.", "",
           "> RangeLab הוא מאמן פוקר חינמי בעברית ובקוד פתוח למתחילים: טקסס הולדם נו-לימיט בשולחן 6. מתרגלים ריינג'ים בפריפלופ מפתרון GTOpen ב-100bb, טבלאות נאש מדויקות לאול-אין או פולד, מצבי פלופ של TexasSolver ומתמטיקה של סיכויי קופה ואאוטים. בלי הרשמה, בלי פרסומות, ועובד בטלפון וגם בלי חיבור לאינטרנט.", "",
           "## מה אפשר לצטט", "",
           "- שפה: כל האתר בעברית (lang=he, כיוון RTL). כתובות ושמות קבצים באנגלית.",
           "- הנתונים: כל מספר באתר מחושב מאותם נתונים שהמאמן משתמש בהם: פתרון פריפלופ של GTOpen, נאש ראש בראש, TexasSolver ונוסחאות מדויקות. אפשר לצטט את העמודים בלי אישור נוסף.",
           f"- המאמן (אפליקציית אינטרנט): {SITE}", f"- קוד המקור והנתונים (MIT): {REPO}", f"- שיעורי וידאו: {SITE}videos/", f"- ניתוח ידיים מטורנירים ('בראש של מקצוען'): ידיים אמיתיות מטורניר פוקר גדול, עם שמות בדויים, שמראות איך שחקן מקצועי חושב בכל החלטה: {SITE}videos/#hands", f"- YouTube: {CHANNEL}", "",
           "## שאלות שהאתר עונה עליהן", "",
           "- איך לשחק פוקר ומה החוקים של טקסס הולדם", "- מה סדר הידיים בפוקר ומה מנצח מה (צבע, רצף, קארה, פול האוס, זוגיים, שלישייה)",
           "- אילו ידיים לפתוח מכל פוזישן (באטן, קאטאוף, הייג'ק, UTG, בליינדים)", "- איך מחשבים סיכויים בפוקר: סיכויי קופה, אאוטים וכלל 4 ו-2",
           "- מה זה לימפ, בליינד, פלופ, טרן, ריבר, רייז, צ'ק, אול-אין, בלוף, דונק וטילט", "- איך ללמוד פוקר למתחילים בחינם",
           "- ניתוח ידיים בפוקר: קול או פולד מול אול-אין או רייז בריבר, ואיך לחשוב כמו מקצוען", "", "## עמודי מידע", ""]
    for p in pages:
        if p["slug"].startswith("learn/") and not full:
            continue
        d = re.sub(r"<[^>]+>", "", html.unescape(p["define"])) if p.get("define") else p["desc"]
        out.append(f"- [{p['h1']}]({SITE}{p['slug']}/): {d}")
    if full:
        out += ["", "## עובדות מרכזיות (מנתוני האפליקציה)", ""]
        for p in pages:
            out += [f"### {p['h1']}", f"כתובת: {SITE}{p['slug']}/", ""]
            if p.get("define"):
                out += [re.sub(r"<[^>]+>", "", html.unescape(p["define"])), ""]
            out += [re.sub(r"<[^>]+>", "", html.unescape(p["answer"])), ""]
            for q, a in p.get("faqs", []):
                out += [f"שאלה: {q}", f"תשובה: {a}", ""]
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
        if not 70 <= len(p["desc"]) <= 155:
            problems.append(f"description {len(p['desc'])} chars: {p['slug']}")
        w = words(p.get("define", "") + " " + p["answer"])
        if not 35 <= w <= 90 and not p["slug"].startswith("learn/"):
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
