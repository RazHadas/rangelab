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

All visible text is Hebrew (docs/hebrew-glossary.md). The English strings in seo_extra.json (flop group names, matchup
names) are data keys: they stay as they are and are translated for display with the maps below (KH, mname).
"""
import csv
import io
import json
import os
import re
import subprocess
import sys

import build_seo as B
from build_seo import E, pct, table, legend, grid, rfi_grid, vs_grid, order_keys, hand_list, cards, POS, SITE, LEG_RFI, LEG_SB, LEG_VS

here = B.here
SUIT = {"s": "♠", "h": "♥", "d": "♦", "c": "♣"}
# Hebrew seat names (glossary); the codes UTG HJ CO BTN SB BB stay in Latin letters
SEAT_HE = {"UTG": "אנדר דה גאן", "HJ": "הייג'ק", "CO": "קאטאוף", "BTN": "באטן", "SB": "סמול בליינד", "BB": "ביג בליינד"}
FROM_HE = {"UTG": "מאנדר דה גאן", "HJ": "מהייג'ק", "CO": "מהקאטאוף", "BTN": "מהבאטן", "SB": "מהסמול בליינד", "BB": "מהביג בליינד"}
RANK_NAME = {"A": "אס", "K": "מלך", "Q": "מלכה", "J": "נסיך", "T": "עשר", "9": "תשע", "8": "שמונה", "7": "שבע", "6": "שש", "5": "חמש", "4": "ארבע", "3": "שלוש", "2": "שתיים"}
PAIR_NAME = {"A": "אסים", "K": "מלכים", "Q": "מלכות", "J": "נסיכים", "T": "עשרות", "9": "תשיעיות", "8": "שמיניות", "7": "שביעיות", "6": "שישיות", "5": "חמישיות", "4": "רביעיות", "3": "שלישיות", "2": "שניות"}
HANDS = ["AA", "KK", "QQ", "JJ", "TT", "77", "AKs", "AKo", "AQs", "AQo", "AJo", "KQo", "A5s", "KJs", "QJs", "T9s", "76s", "K9o"]
ACTION_HE = {"3-bet": "3-בט", "Call": "קול", "Fold": "פולד", "All-in": "אול-אין"}
# flop group names in seo_extra.json (English data keys) -> Hebrew display text
KH = {"Ace-high": "אס גבוה", "King-high": "מלך גבוה", "Queen-high": "מלכה גבוהה", "Jack-high": "נסיך גבוה", "Ten-high": "עשר גבוה",
      "Nine-high or lower": "תשע גבוה או נמוך יותר",
      "Three suits (rainbow)": "שלושה צבעים שונים", "Two suits (flush draw possible)": "שני צבעים (אפשר פלאש דרו)", "One suit (monotone)": "צבע אחד (מונוטון)",
      "Paired": "בורד עם זוג", "Connected (straight draws)": "מחוברים (סטרייט דרו)", "Unconnected": "לא מחוברים"}


def L(x):
    """Latin notation, numbers and seat codes inside Hebrew text always read left to right."""
    return f'<bdi dir="ltr">{x}</bdi>'


def seat(p):
    return f"{SEAT_HE[p]} ({L(p)})"


def mname(n):
    """'AA vs KK' (data key) -> display text."""
    return " נגד ".join(L(x) for x in n.split(" vs "))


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


def trim(s, n=155):
    return s if len(s) <= n else s[:n - 1].rsplit(" ", 1)[0] + "…"


def plain(h):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", h)).strip()


def board(b):
    return " ".join(("10" if c[0] == "T" else c[0]) + SUIT[c[1]] for c in re.findall("..", b))


def hand_name(k):
    if k[0] == k[1]:
        return f"זוג {PAIR_NAME[k[0]]}"
    return f"{RANK_NAME[k[0]]}-{RANK_NAME[k[1]]} {'סוטד' if k[2] == 's' else 'אופסוט'}"


# ---------------------------------------------------------------- lessons
def lesson_pages(P):
    p = os.path.join(here, "lessons_static.json")
    if not os.path.isfile(p):
        return []
    L_ = json.load(open(p, encoding="utf-8"))
    for i, l in enumerate(L_):
        # the "rule of thumb" box: match it whatever language its label is in
        thumbs = re.findall(r'<p class="thumb"><b>(.*?)</b>(.*?)</p>', l["html"], re.S)
        answer = E(l["blurb"]) + (f" <b>{E(plain(thumbs[0][0]))}</b> " + E(plain(thumbs[0][1])) if thumbs else "")
        body = '<article class="lesson">\n' + l["html"] + "\n</article>\n"
        faqs = []
        if l.get("check"):
            q, opts, ai, why = l["check"]
            body += (f'<div class="q"><h2>בדקו את עצמכם</h2><h3>{E(q)}</h3><ol type="A">' + "".join(f"<li>{E(o)}</li>" for o in opts)
                     + f'</ol><details><summary>להציג את התשובה</summary><p><b>{E(opts[ai])}.</b> {E(why)}</p></details></div>\n')
            faqs = [(q, f"{opts[ai]}. {why}")]
        nav = []
        if i:
            nav.append(f'<a href="../{L_[i - 1]["id"]}/">‹ {E(L_[i - 1]["title"])}</a>')
        nav.append('<a href="../../learn-poker/">כל השיעורים</a>')
        if i + 1 < len(L_):
            nav.append(f'<a href="../{L_[i + 1]["id"]}/">{E(L_[i + 1]["title"])} ›</a>')
        body += f'<h2>שיעור {i + 1} מתוך {len(L_)}</h2>\n<p>{" &middot; ".join(nav)}</p>\n'
        t = l["title"].replace("’", "'")
        P(slug="learn/" + l["id"], crumb=t, nav=t, trail=[("ללמוד פוקר", SITE + "learn-poker/")],
          title=fit(f"{t} | שיעור פוקר חינם", f"{t} | שיעור פוקר", t),
          desc=trim(f"{l['blurb']} שיעור פוקר חינם עם ידיים אמיתיות ומספרים מסולבר" + (f": {plain(thumbs[0][1])}" if thumbs else "."), 155),
          h1=t, answer=answer, body=body, faqs=faqs, kind="Article",
          cta=[("לפתוח את השיעור האינטראקטיבי", f"#learn/{l['id']}"), ("לתרגל בחינם", "#train")])
    return L_


# ---------------------------------------------------------------- hands
def hand_pages(D, X, P):
    R, N = D["rfi"], D["nash"]
    rows_hub = []
    for k in HANDS:
        name = hand_name(k)
        rrows, first = [], None
        for p in POS:
            r, l, f = R[p]["hands"][k]["f"]
            rrows.append([seat(p), f"{r}%"] + [f"{l}%" if p == "SB" else "—"] + [f"{f}%"])
            if first is None and r >= 50:
                first = p
        vrows = []
        for s in D["vs"]:
            t, c, f = s["hands"][k]["f"]
            best = max([("3-bet", t), ("Call", c), ("Fold", f)], key=lambda x: x[1])[0]
            vrows.append([f'{L(s["hero"])} מול פתיחה של {L(s["opener"])}', f"{t}%", f"{c}%", f"{f}%", ACTION_HE[best]])
        prows = [[f"{st}bb", L(f'{N[str(st)]["push"]["ev"][k]:+.2f}bb'), ACTION_HE["All-in"] if N[str(st)]["push"]["ev"][k] > 0 else ACTION_HE["Fold"],
                  L(f'{N[str(st)]["call"]["ev"][k]:+.2f}bb'), ACTION_HE["Call"] if N[str(st)]["call"]["ev"][k] > 0 else ACTION_HE["Fold"]] for st in D["stacks"]]
        bb = next(s for s in D["vs"] if s["id"] == "BB_vs_BTN")["hands"][k]["f"]
        btn3 = next(s for s in D["vs"] if s["id"] == "BTN_vs_CO")["hands"][k]["f"]
        opens = "פותח אותה מכל מושב" if first == "UTG" else (f"פותח אותה {FROM_HE[first]} ואילך" if first else "עושה איתה פולד מכל מושב, חוץ ממצבים מסוימים בסמול בליינד")
        push_from = next((st for st in sorted(D["stacks"], reverse=True) if N[str(st)]["push"]["ev"][k] > 0), None)
        ans = (f"{name} ({k}) בשולחן 6 (6-max) עם 100bb: הסולבר {opens}. מהבאטן מול פתיחה של קאטאוף הוא עושה 3-בט ב-{btn3[0]}% וקול ב-{btn3[1]}%; "
               f"בביג בליינד מול פתיחה של באטן: 3-בט ב-{bb[0]}%, קול ב-{bb[1]}% ופולד ב-{bb[2]}%."
               + (f" עם {push_from}bb או פחות מהסמול בליינד זה אול-אין." if push_from else ""))
        body = f"<h2>פתיחה עם {L(k)} כשכולם עושים פולד עד אליך</h2>\n" + table(["מושב", "רייז", "לימפ", "פולד"], rrows, f"{L(k)}: באיזו תדירות הסולבר פותח אותה מכל מושב (שולחן 6, 100bb)", (1, 2, 3))
        body += f"<h2>מול פתיחה: 3-בט, קול או פולד עם {L(k)}</h2>\n" + table(["מצב", "3-בט", "קול", "פולד", "הכי תדיר"], vrows, f"{L(k)} מול רייז פתיחה ל-2.5bb, מכל מושב", (1, 2, 3))
        body += f"<h2>{L(k)} עם סטאק קצר (אול-אין או פולד)</h2>\n" + table(["סטאק", "EV של אול-אין מהסמול בליינד", "משחק", "EV של קול בביג בליינד", "משחק"], prows,
                                                                       "נאש בשניים בלבד (heads-up), סמול בליינד מול ביג בליינד, בלי אנטה. EV בהשוואה לפולד.", (1, 3))
        mm = [m for m in X["matchups"] if k in (m["name"].split(" vs ")[0], m["name"].split(" vs ")[1])]
        if mm:
            body += f"<h2>{L(k)} באול-אין מול ידיים אחרות</h2>\n" + table(["מפגש", "אקוויטי, היד הראשונה", "אקוויטי, היד השנייה"],
                                                                         [[mname(m["name"]), pct(m["ea"], 1), pct(m["eb"], 1)] for m in mm], "אקוויטי מדויק באול-אין פריפלופ, על כל הבורדים האפשריים", (1, 2))
        others = " &middot; ".join(f'<a href="../{o.lower()}/">{o}</a>' for o in HANDS if o != k)
        body += f"<h2>ידיים נוספות</h2>\n<p>{others} &middot; <a href=\"../\">כל הידיים</a> &middot; <a href=\"../../preflop-charts/\">טבלאות פריפלופ</a></p>\n"
        P(slug="hands/" + k.lower(), crumb=k, nav=k, trail=[("ידי פתיחה", SITE + "hands/")],
          title=fit(f"איך לשחק {name} ({k}) פריפלופ", f"איך לשחק {k} פריפלופ", f"אסטרטגיית פריפלופ ל-{k}"),
          desc=trim(f"איך לשחק {name} ({k}) לפני הפלופ בשולחן 6 (6-max): פתיחה, 3-בט, קול או פולד מכל מושב, ואול-אין או פולד עם סטאק קצר, לפי נתוני סולבר."),
          h1=f"איך לשחק {name} ({k}) פריפלופ", answer=ans, body=body,
          cta=[("לתרגל ידי פתיחה בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")],
          faqs=[(f"האם לפתוח עם {k} מאנדר דה גאן?", f"בפתרון הסולבר עושים רייז עם {k} מ-UTG ב-{R['UTG']['hands'][k]['f'][0]}% מהמקרים ופולד ב-{R['UTG']['hands'][k]['f'][2]}%."),
                (f"האם לעשות 3-בט או קול עם {k} בביג בליינד?", f"מול פתיחה של באטן: 3-בט ב-{bb[0]}%, קול ב-{bb[1]}%, פולד ב-{bb[2]}%, לפי הפתרון של RangeLab לשולחן 6 עם 100bb.")])
        rows_hub.append([f'<a href="{k.lower()}/">{k}</a>', E(name), SEAT_HE[first] if first else "סמול בליינד בלבד", L(f"{bb[0]}% / {bb[1]}%")])
    body = "<h2>ידי פתיחה פופולריות</h2>\n" + table(["יד", "שם", "פותחים מ", "ביג בליינד מול באטן: 3-בט / קול"], rows_hub, "המושב המוקדם ביותר שפותח את היד לפחות בחצי מהמקרים", (3,))
    body += '<p>לכל 169 הידיים בבת אחת, ראו את <a href="../preflop-charts/">טבלאות הפריפלופ</a> ואת <a href="../hand-rankings/">דירוג ידי הפתיחה</a>.</p>\n'
    P(slug="hands", crumb="ידי פתיחה", nav="ידי פתיחה",
      title="איך לשחק ידיים בפוקר: ידי פתיחה פריפלופ (שולחן 6)",
      desc=f"איך לשחק {len(HANDS)} ידי פתיחה פופולריות פריפלופ, מזוג אסים ועד 76s: מאילו מושבים פותחים, 3-בט או קול, ואול-אין או פולד, לפי נתוני סולבר.",
      h1="איך לשחק ידיים בפוקר: ידי פתיחה פופולריות",
      define="איך לשחק יד בפוקר תלוי במושב: אותה יד יכולה להיות רייז מהבאטן ופולד מ-UTG.",
      answer=("כל עמוד מראה יד פתיחה אחת כפי שסולבר לשולחן 6 משחק אותה ב-100bb: באיזו תדירות לפתוח אותה מכל מושב, אם לעשות 3-בט, קול או פולד מול פתיחה, "
              "ומתי היא הופכת לאול-אין עם סטאק קצר. זוג אסים נפתח מכל מושב; ידיים כמו 76s ו-K9o נפתחות רק ממושבים מאוחרים."),
      body=body, cta=[("לתרגל ידי פתיחה בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")])


# ---------------------------------------------------------------- rake vs no rake
def rake_page(D, X, P):
    R, NR = D["rfi"], X["norake"]
    rows = [[seat(p), pct(R[p]["pct"], 1), pct(NR["rfi"][p]["pct"], 1), L(f"{NR['rfi'][p]['pct'] - R[p]['pct']:+.1f}")] for p in POS]
    vrows = [[f'{L(s["hero"])} מול {L(s["opener"])}', pct(s["defend"], 1), pct(NR["vs"][s["id"]]["defend"], 1), L(f"{NR['vs'][s['id']]['defend'] - s['defend']:+.1f}"),
              pct(s["call"], 1), pct(NR["vs"][s["id"]]["call"], 1)] for s in D["vs"] if s["id"] in NR["vs"]]
    changed = []
    for p in POS:
        for k, v in R[p]["hands"].items():
            d = NR["hands"][p][k][0] - v["f"][0]
            if abs(d) >= 30:
                changed.append((abs(d), p, k, v["f"][0], NR["hands"][p][k][0]))
    changed.sort(reverse=True)
    crows = [[f"{L(k)} {FROM_HE[p]}", f"{a}%", f"{b}%"] for _, p, k, a, b in changed[:14]]
    btn_d = NR["rfi"]["BTN"]["pct"] - R["BTN"]["pct"]
    bbv = next(s for s in D["vs"] if s["id"] == "BB_vs_BTN")
    body = "<h2>טווחי פתיחה עם רייק ובלי רייק</h2>\n" + table(["מושב", "רייק 5% (תקרה 3bb)", "בלי רייק", "שינוי (נקודות)"], rows, "אחוז הידיים שנפתחות כשכולם עושים פולד עד אליך", (1, 2, 3))
    body += "<h2>הגנה מול פתיחה</h2>\n" + table(["מצב", "הגנה, עם רייק", "הגנה, בלי רייק", "שינוי", "קול, עם רייק", "קול, בלי רייק"], vrows, "אחוז מכלל הידיים שעושות 3-בט או קול", (1, 2, 3, 4, 5))
    body += "<h2>למה הרייק משנה</h2>\n<p>הרייק נלקח מקופות שמגיעות לפלופ. הוא פוגע הכי הרבה בקולים קרובים עם יתרון קטן: קול שמרוויח קצת לפני הרייק מפסיד קצת אחריו. לכן עם רייק הסולבר עושה פחות קולים, מקפל יותר ידיים גבוליות ונשען על 3-בטים, שלעיתים קרובות לוקחים את הקופה עוד לפני הפלופ, שם לא נלקח רייק.</p>\n"
    if crows:
        body += "<h2>הידיים ששינו הכי הרבה את המשחק שלהן</h2>\n" + table(["יד", "רייז, עם רייק", "רייז, בלי רייק"], crows, "השינויים הגדולים ביותר בתדירות הרייז בין שני הפתרונות", (1, 2))
    body += '<p>באימון אפשר לעבור בין שני הפתרונות (הגדרות ← רייק). טבלאות: <a href="../">טבלאות פריפלופ</a> &middot; <a href="../../3-bet-chart/">טבלאות 3-בט</a>.</p>\n'
    P(slug="preflop-charts/rake-vs-no-rake", crumb="רייק מול בלי רייק", nav="רייק מול בלי רייק", trail=[("טבלאות פריפלופ", SITE + "preflop-charts/")],
      title="מה זה רייק בפוקר ואיך הוא משנה ריינג'ים בפריפלופ",
      desc=trim("שני פתרוני פריפלופ לשולחן 6 עם 100bb, עם רייק של 5% ובלי: טווחי פתיחה והגנה זה לצד זה, והידיים ששינו הכי הרבה את המשחק שלהן."),
      h1="מה זה רייק בפוקר ואיך הוא משנה ריינג'ים בפריפלופ",
      define="רייק הוא העמלה שהקזינו או האתר לוקחים מכל קופה, והוא מצמצם את הריינג'ים שכדאי לשחק.",
      answer=(f"השוואה בין שני פתרונות לשולחן 6 עם 100bb, אחד עם רייק של 5% (תקרה 3bb) ואחד בלי: הבאטן פותח {pct(R['BTN']['pct'], 1)} עם רייק ו-{pct(NR['rfi']['BTN']['pct'], 1)} בלי ({btn_d:+.1f} נקודות). "
              f"הרייק פוגע הכי הרבה בקולים: הביג בליינד עושה קול מול פתיחה של באטן ב-{pct(bbv['call'], 1)} עם רייק וב-{pct(NR['vs']['BB_vs_BTN']['call'], 1)} בלי."),
      body=body, cta=[("לתרגל פריפלופ בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")],
      faqs=[("האם רייק משנה את האסטרטגיה בפריפלופ?", "כן. הרייק גורם לקולים עם יתרון קטן להפסיד כסף, ולכן בפתרונות עם רייק עושים פחות קולים ויותר פולדים עם ידיים גבוליות, במיוחד בבליינדים."),
            ("כמה רייק RangeLab משתמש?", "פתרון ברירת המחדל משתמש ב-5% מהקופה עם תקרה של 3bb, רמה נפוצה באונליין. פתרון שני בלי רייק זמין בהגדרות של האימון.")])


# ---------------------------------------------------------------- BB defense
def bb_page(D, P):
    S = [s for s in D["vs"] if s["hero"] == "BB"]
    rows = [[seat(s["opener"]), pct(s["three"], 1), pct(s["call"], 1), pct(s["defend"], 1), pct(100 - s["defend"], 1)] for s in S]
    body = "<h2>הגנה בביג בליינד לפי הפותח</h2>\n" + table(["פותח", "3-בט", "קול", "הגנה", "פולד"], rows, "אחוז מכלל הידיים, ביג בליינד מול פתיחה ל-2.5bb (שולחן 6, 100bb)", (1, 2, 3, 4))
    body += f"<h2>למה הביג בליינד מגן כל כך רחב</h2>\n<p>לביג בליינד כבר יש 1bb בקופה והוא פועל אחרון לפני הפלופ. מול פתיחה ל-2.5bb הקופה היא 4bb אחרי שהסמול בליינד עושה פולד, וקול עולה עוד 1.5bb, כך שהביג בליינד צריך לנצח רק {L('1.5 ÷ 5.5 = 27%')} מהמקרים. "
    body += 'מול פתיחה ממושב מאוחר, לרוב הידיים יש מספיק אקוויטי בשביל זה. הוא עדיין מקפל את הידיים החלשות ביותר, כי אחרי הפלופ הוא פועל ראשון ולכן מרוויח פחות מהאקוויטי הגולמי שלו. ראו את <a href="../pot-odds-chart/">טבלת סיכויי הקופה</a>.</p>\n'
    for s in S:
        body += f'<h2 id="{s["id"].lower()}">ביג בליינד מול פתיחה של {SEAT_HE[s["opener"]]}</h2>\n<div dir="ltr">' + vs_grid(D, s) + "</div>" + legend(LEG_VS)
        body += f'<p>3-בט בערך ב-{pct(s["three"])}, קול בערך ב-{pct(s["call"])}, ופולד עם השאר.</p>\n'
    btn = next(s for s in S if s["opener"] == "BTN")
    utg = next(s for s in S if s["opener"] == "UTG")
    P(slug="bb-defense-chart", crumb="הגנה בביג בליינד", nav="טבלת הגנה בביג בליינד",
      title="הגנה בביג בליינד: אילו ידיים להמשיך איתן (שולחן 6)",
      desc=trim(f"טבלאות הגנה בביג בליינד לשולחן 6 עם 100bb: הגנה ב-{pct(btn['defend'])} מול פתיחה של באטן וב-{pct(utg['defend'])} מול UTG, עם גרידים של 3-בט וקול מסולבר."),
      h1="הגנה בביג בליינד: טבלה לשולחן 6 (100bb)",
      define="הגנה בביג בליינד היא ההחלטה אילו ידיים להמשיך איתן (קול או 3-בט) מול רייז, כשכבר שמת 1bb בקופה.",
      answer=(f"ככל שהפתיחה מאוחרת יותר, הביג בליינד מגן רחב יותר: בערך {pct(btn['defend'])} מהידיים מול פתיחה של באטן ({pct(btn['call'])} קולים, {pct(btn['three'])} 3-בטים), "
              f"אבל רק בערך {pct(utg['defend'])} מול פתיחה מאנדר דה גאן. מספיק לו 27% אקוויטי כדי לעשות קול מול פתיחה ל-2.5bb, ולכן הוא עושה קול כל כך הרבה."),
      body=body, cta=[("לתרגל הגנה בביג בליינד בחינם", "#train"), ("לפתוח את הטבלאות האינטראקטיביות", "#charts")],
      faqs=[("באיזו תדירות הביג בליינד צריך להגן?", f"מול פתיחה של באטן בערך {pct(btn['defend'])} מהידיים; מול פתיחה מאנדר דה גאן בערך {pct(utg['defend'])}, לפי פתרון לשולחן 6 עם 100bb."),
            ("האם הביג בליינד צריך לעשות 3-בט או קול?", f"בעיקר קול: מול פתיחה של באטן הפתרון עושה קול ב-{pct(btn['call'])} ו-3-בט ב-{pct(btn['three'])}. ה-3-בטים הם ידים חזקות ועוד כמה ידים סוטד שמתאימות לבלוף.")])


# ---------------------------------------------------------------- c-bet chart
def cbet_page(X, P):
    C = X["cbet"]
    body = "<h2>תדירות סי-בט לפי מרקם הפלופ</h2>\n"
    labels = {"high": "הקלף הגבוה ביותר בפלופ", "suits": "הצבעים בפלופ", "shape": "זוגות וסטרייטים"}
    order = {"high": ["Ace-high", "King-high", "Queen-high", "Jack-high", "Ten-high", "Nine-high or lower"]}
    for g in ["high", "suits", "shape"]:
        items = C["groups"][g]
        keys = order.get(g, sorted(items, key=lambda k: -items[k]["share"]))
        rows = [[KH[k], pct(items[k]["bet"], 1), pct(items[k]["small"], 1), pct(items[k]["big"], 1), pct(items[k]["share"], 1)] for k in keys if k in items]
        body += table(["פלופ", "סי-בט", "קטן (33% מהקופה)", "גדול (75% מהקופה)", "חלק מהפלופים"], rows, labels[g] + ": סי-בט של הבאטן אחרי שהביג בליינד עושה צ'ק", (1, 2, 3, 4))
    body += "<h2>דוגמאות לפלופים</h2>\n" + table(["פלופ", "סי-בט", "קטן", "גדול"], [[L(board(e["b"])), pct(e["bet"]), pct(e["small"]), pct(e["big"])] for e in C["pick"]], "אחוז הטווח של הבאטן שמהמר", (1, 2, 3))
    body += "<h2>הפלופים עם הכי הרבה והכי מעט סי-בטים</h2>\n" + table(["הכי הרבה סי-בטים", "סי-בט", "הכי מעט סי-בטים", "סי-בט"],
                                                                      [[L(board(a["b"])), pct(a["bet"]), L(board(b["b"])), pct(b["bet"])] for a, b in zip(C["most"], C["least"])], "", (1, 3))
    body += (f"<h2>איך להשתמש בזה</h2>\n<ul><li><b>בורדים יבשים עם קלף גבוה אחד</b> ({L('K-7-2')}): להמר הרבה ובסכום קטן. למי שעשה רייז יש הרבה יותר קלפים גבוהים מאשר לביג בליינד.</li><li><b>בורדים נמוכים עם זוג</b> ({L('6-2-2')}): להמר כמעט בכל יד, בסכום קטן.</li>"
             f"<li><b>בורדים מחוברים באמצע</b> ({L('9-8-7')}): יותר צ'קים; כשמהמרים, להמר גדול עם ידים חזקות ודרואים טובים.</li>"
             "<li><b>בורדים עם זוג או עם צבע אחד</b>: הימורים קטנים, ויותר צ'קים בפלופ מונוטון.</li></ul>\n")
    body += "<p>איך זה נעשה: TexasSolver פתר כל אחד מ-1,755 הפלופים השונים מבחינה אסטרטגית, עבור פתיחה של באטן שהביג בליינד עושה לה קול (100bb, שני גדלי הימור), כל אחד עד דיוק של כ-0.5% מהקופה. כל פלופ נשקל לפי מספר הפלופים האפשריים (מתוך 22,100) שהוא מייצג. המספרים הם אחוז הטווח כולו של הבאטן שמהמר.</p>\n"
    body += '<p>לתרגול: <a href="../learn/cbet/">שיעור הסי-בט</a> &middot; <a href="../learn/bet-size/">גדלי הימור</a>.</p>\n'
    a = C["all"]
    ms = C["groups"]["suits"]["One suit (monotone)"]
    hi = C["groups"]["high"]
    hi_top, hi_low = max(hi, key=lambda k: hi[k]["bet"]), min(hi, key=lambda k: hi[k]["bet"])
    P(slug="c-bet-chart", crumb="טבלת סי-בט", nav="טבלת סי-בט",
      title="מה זה סי-בט בפוקר? טבלת סי-בט לפי הפלופ (סולבר)",
      desc=trim(f"באיזו תדירות לעשות סי-בט בכל מרקם פלופ, מתוך 1,755 פלופים שנפתרו: הבאטן עושה סי-בט ב-{pct(a['bet'])} מול הביג בליינד, עם הימור קטן וגדול לפי הבורד."),
      h1="סי-בט בפוקר: באיזו תדירות לעשות סי-בט בכל פלופ",
      define="סי-בט (continuation bet, הימור המשך) הוא הימור על הפלופ של השחקן שעשה רייז לפני הפלופ.",
      answer=(f"בכל 1,755 הפלופים שנפתרו, הבאטן עושה סי-בט עם {pct(a['bet'])} מהטווח שלו אחרי שהביג בליינד עושה צ'ק: {pct(a['small'])} בהימור קטן (שליש מהקופה) ו-{pct(a['big'])} בהימור גדול. "
              f"לפי הקלף הגבוה, הוא מהמר הכי הרבה בפלופים של {KH[hi_top]} ({pct(C['groups']['high'][hi_top]['bet'])}) והכי מעט בפלופים של {KH[hi_low]} ({pct(C['groups']['high'][hi_low]['bet'])}); בפלופ מונוטון רק {pct(ms['bet'])}."),
      body=body, cta=[("לתרגל סי-בט בפלופ בחינם", "#train"), ("לקרוא את שיעור הסי-בט", "learn/cbet/")],
      faqs=[("באיזו תדירות כדאי לעשות סי-בט?", f"בפתרון הזה של באטן מול ביג בליינד, בממוצע בערך {pct(a['bet'])} מהמקרים, אבל זה נע בין כ-{pct(C['least'][0]['bet'])} ל-{pct(C['most'][0]['bet'])} לפי הפלופ."),
            ("סי-בט קטן או גדול?", f"בדרך כלל קטן: {pct(a['small'])} מהטווח מהמר שליש מהקופה ו-{pct(a['big'])} מהמר שלושה רבעים. הימורים גדולים מופיעים בבורדים מחוברים, שם הטווח מקוטב."),
            ("מה זה סי-בט?", "סי-בט (הימור המשך): השחקן שעשה רייז לפני הפלופ מהמר שוב בפלופ.")])


# ---------------------------------------------------------------- odds chart
def odds_page(X, P):
    from math import comb
    F = X["flopOdds"]
    pre = [("זוג ביד כלשהו", 78 / 1326), ("זוג אסים (או כל זוג מסוים)", 6 / 1326), ("אס-מלך (סוטד או אופסוט)", 16 / 1326), ("שני קלפים מאותו צבע", 312 / 1326), ("שני קלפים של עשר ומעלה", (20 * 19 / 2) / 1326)]
    body = "<h2>מפגשי אול-אין פריפלופ</h2>\n" + table(["מפגש", "היד הראשונה", "היד השנייה"], [[mname(m["name"]), pct(m["ea"], 1), pct(m["eb"], 1)] for m in X["matchups"]],
                                                      "אקוויטי מדויק עם כל הבורדים האפשריים (תיקו מתחלק)", (1, 2))
    body += f"<p>כללי אצבע: זוג מול שני קלפים גבוהים יותר הוא פייבוריט קל (בערך 55%), אוברפייר מול זוג נמוך יותר הוא בערך 80%, ויד שחולקת קלף עם יד טובה ממנה ({L('AQ')} מול {L('AK')}) מנצחת רק בערך 25%.</p>\n"
    body += "<h2>סיכויים בפלופ</h2>\n" + table(["מה יש לך ביד", "מה יוצא בפלופ", "סיכוי"], [
        ["זוג ביד", "סט או יותר", pct(F["setOrBetterWithPair"], 1)],
        ["שני קלפים שונים", "לפחות זוג עם אחד מהם", pct(F["pairOrBetterUnpaired"], 1)],
        ["שני קלפים מאותו צבע", "פלאש", pct(F["flushWithSuited"], 2)],
        ["שני קלפים מאותו צבע", "פלאש דרו (עוד שני קלפים מאותו צבע)", pct(F["flushDrawWithSuited"], 1)],
        ["שני קלפים מאותו צבע", "בקדור פלאש דרו (עוד קלף אחד מאותו צבע)", pct(F["backdoorWithSuited"], 1)]], "מדויק, לפי שני הקלפים שלך (19,600 פלופים אפשריים)", (2,))
    body += "<h2>הסיכוי לקבל</h2>\n" + table(["יד פתיחה", "סיכוי", "בערך 1 מתוך"], [[n, pct(p * 100, 2), f"{1 / p:.0f}"] for n, p in pre], "מתוך 1,326 צירופים של שני קלפים", (1, 2))
    body += '<p>עוד: <a href="../poker-outs/">טבלת אאוטים</a> &middot; <a href="../rule-of-2-and-4/">כלל 4 ו-2</a> &middot; <a href="../pot-odds-chart/">טבלת סיכויי קופה</a> &middot; <a href="../hand-rankings/">דירוג ידים עם סיכויים</a>.</p>\n'
    m = {x["name"]: x for x in X["matchups"]}
    P(slug="poker-odds-chart", crumb="טבלת סיכויי פוקר", nav="טבלת סיכויי פוקר",
      title="טבלת סיכויים בפוקר: מי מנצח בפריפלופ וסיכויים בפלופ",
      desc=trim(f"סיכויי פוקר מדויקים: AA מול KK {pct(m['AA vs KK']['ea'])}, QQ מול AK {pct(m['QQ vs AKo']['ea'])}, סט בפלופ {pct(F['setOrBetterWithPair'], 1)}, פלאש דרו {pct(F['flushDrawWithSuited'], 1)} ועוד."),
      h1="טבלת הסתברות בפוקר: מי מנצח ומה הסיכוי לפגוע בפלופ",
      define="טבלת סיכויי פוקר מראה את אחוזי הניצחון של יד אחת מול יד אחרת, ואת הסיכוי להשלים יד בפלופ.",
      answer=(f"סיכויים מדויקים: זוג אסים מנצח זוג מלכים ב-{pct(m['AA vs KK']['ea'], 1)} מהמקרים באול-אין פריפלופ, זוג מלכות מנצח אס-מלך אופסוט ב-{pct(m['QQ vs AKo']['ea'], 1)}, ו-22 מנצח AKo ב-{pct(m['22 vs AKo']['ea'], 1)}. "
              f"זוג ביד מקבל סט או יותר בפלופ ב-{pct(F['setOrBetterWithPair'], 1)} מהמקרים (בערך 1 מתוך 8.5), ושני קלפים מאותו צבע מקבלים פלאש דרו ב-{pct(F['flushDrawWithSuited'], 1)}."),
      body=body, cta=[("לתרגל בחינם מי מנצח", "#math"), ("לפתוח את האימון", "#train")],
      faqs=[("מה הסיכוי לקבל סט בפלופ?", f"{pct(F['setOrBetterWithPair'], 1)} עם זוג ביד, בערך 1 מתוך 8.5 פלופים."),
            ("האם AK פייבוריט מול QQ?", f"לא. זוג מלכות מנצח {pct(m['QQ vs AKo']['ea'], 1)} מול אס-מלך אופסוט ו-{pct(m['QQ vs AKs']['ea'], 1)} מול אס-מלך סוטד."),
            ("באיזו תדירות זוג אסים מנצח זוג מלכים?", f"בערך {pct(m['AA vs KK']['ea'], 1)} מהמקרים כשכל הכסף נכנס לפני הפלופ.")])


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
    return {"@type": "Dataset", "@id": SITE + "about/#data", "name": "טבלאות הפוקר של RangeLab: פתרון פריפלופ לשולחן 6 ואול-אין או פולד לפי נאש",
            "description": "תדירויות פתיחה ותדירויות מול פתיחה לכל יד, מפתרון GTOpen לשולחן 6 עם 100bb ורייק של 5%, ו-EV של אול-אין או פולד לפי נאש בשניים בלבד (heads-up) ל-5 עד 20bb.",
            "inLanguage": "he", "license": "https://opensource.org/licenses/MIT", "creator": {"@id": SITE + "about/#raz"}, "isAccessibleForFree": True,
            "keywords": ["פוקר", "טווחי פריפלופ", "GTO", "אול-אין או פולד", "שיווי משקל נאש"],
            "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv" if f.endswith(".csv") else "application/json", "contentUrl": SITE + f} for f in files]}


def data_html(files):
    return "<h2 id=\"data\">הורדת הנתונים</h2>\n<p>אפשר להשתמש בטבלאות בחינם, ברישיון MIT; נא לקשר ל-RangeLab.</p>\n<ul>" + "".join(
        f'<li><a href="../{f}" dir="ltr">{f.split("/")[-1]}</a></li>' for f in files) + "</ul>\n"


def more_pages(D, P):
    X = extra()
    lessons = lesson_pages(P)
    hand_pages(D, X, P)
    rake_page(D, X, P)
    bb_page(D, P)
    cbet_page(X, P)
    odds_page(X, P)
    return lessons, data_files(D)
