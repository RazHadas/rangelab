"""Static, pre-rendered pages for the RangeLab Poker video lessons (SEO / answer engines).

Called from build.py. Reads app/content/videos/ (local only, git-ignored; override with RANGELAB_VIDEO_CONTENT) and writes,
into app/videos/ (committed: only live lessons get a page):
  videos/index.html            list of the lessons that are live
  videos/<slug>/index.html     one page per live lesson (answer, video, key numbers, chapters, FAQ, transcript, JSON-LD)
and returns the sitemap entries for them.

A lesson only gets a page once its scheduled publish time (content/videos/schedule.json, 21:00 Asia/Jerusalem) has
passed at build time, because the videos are scheduled on YouTube and a page with a dead embed would be wrong.
A local daily task rebuilds and commits app/videos/ and app/sitemap.xml, so new pages appear as videos go live.
Without the content folder (as in CI) the build leaves the committed pages and sitemap untouched.
Test with a fake clock:  RANGELAB_NOW=2027-02-01T00:00:00+02:00 python app/build.py
"""
import datetime as dt
import glob
import html
import json
import math
import os
import re
import shutil

from build_seo import SITE, org, website, KEYWORDS  # the one site address (SITE_URL in build_seo.py) and the shared Organization / WebSite schema
CHANNEL = "https://www.youtube.com/@RangeLabPoker"
ORG_ID = SITE + "#org"
here = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.environ.get("RANGELAB_VIDEO_CONTENT") or os.path.join(here, "content", "videos")
OUT = os.path.join(here, "videos")
LEVELS = ["Beginner", "Intermediate", "Advanced", "Hands"]  # internal values (content JSON may also use the Hebrew words; see norm_level)
LEVEL_HE = {"Beginner": "מתחילים", "Intermediate": "בינוניים", "Advanced": "מתקדמים", "Hands": "ניתוח ידיים מטורנירים"}  # what the page shows
LEVEL_IN = {"מתחילים": "Beginner", "מתחיל": "Beginner", "בינוניים": "Intermediate", "בינוני": "Intermediate", "מתקדמים": "Advanced", "מתקדם": "Advanced"}


def norm_level(level):
    """Content JSONs use English or Hebrew level words; the index groups by the English value, so map them to one form."""
    return LEVEL_IN.get(level, level)
MONTHS_HE = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"]
NOTE_HE = "הסרטון באנגלית. גרסה בעברית בהכנה."
E = lambda s: html.escape(str(s), quote=True)


def now():
    v = os.environ.get("RANGELAB_NOW")
    if v:
        d = dt.datetime.fromisoformat(v)
        return d if d.tzinfo else d.replace(tzinfo=dt.timezone.utc)
    return dt.datetime.now(dt.timezone.utc)


def publish_dt(day):
    """Publish moment in Asia/Jerusalem: `day` is YYYY-MM-DD (21:00, the scheduled slot) or YYYY-MM-DDTHH:MM."""
    day, _, hm = day.partition("T")
    hh, mm = map(int, (hm or "21:00").split(":"))
    y, m, d = map(int, day.split("-"))
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime(y, m, d, hh, mm, tzinfo=ZoneInfo("Asia/Jerusalem"))
    except Exception:  # no tz database: Israel is UTC+2 in winter, which covers every date in the schedule
        return dt.datetime(y, m, d, hh, mm, tzinfo=dt.timezone(dt.timedelta(hours=2)))


def iso_dur(sec):
    s = int(round(sec))
    return "PT%dM%dS" % (s // 60, s % 60)


def mmss(sec):
    s = int(sec)
    return "%d:%02d" % (s // 60, s % 60)


def load(name):
    with open(os.path.join(CONTENT, name), encoding="utf-8") as f:
        return json.load(f)


def resolve(text, studio):
    """Fill the {{CHANNEL_URL}} / {{PLAYLIST_URL:name}} placeholders the way youtube/make_fill_js.py does."""
    text = text.replace("{{CHANNEL_URL}}", CHANNEL)
    for name, pid in studio["playlists"].items():
        text = text.replace("{{PLAYLIST_URL:%s}}" % name, "https://www.youtube.com/playlist?list=" + pid)
    assert "{{" not in text, "unresolved placeholder: " + text[:200]
    return text


def srt_lines(path):
    """math10 is a compilation that is not in timeline.json: build sentence lines from its SRT."""
    raw = open(path, encoding="utf-8").read().replace("\r\n", "\n")
    cues = []
    for block in re.split(r"\n\s*\n", raw.strip()):
        rows = block.split("\n")
        m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+) -->", rows[1]) if len(rows) >= 3 else None
        if m:
            h, mi, s, ms = map(int, m.groups())
            cues.append((h * 3600 + mi * 60 + s + ms / 1000, " ".join(r.strip() for r in rows[2:])))
    lines, cur, start = [], [], None
    for t, text in cues:
        if start is None:
            start = t
        cur.append(text)
        if re.search(r"[.?!]['\")]*$", text):
            lines.append({"start": start, "text": " ".join(cur)})
            cur, start = [], None
    if cur:
        lines.append({"start": start, "text": " ".join(cur)})
    return lines


def chapters_of(v):
    out = []
    for c in v["chapters"]:
        if isinstance(c, str):  # math10: "0:34 1. Pot odds: ..."
            t, title = c.split(" ", 1)
            parts = [int(x) for x in t.split(":")]
            start = parts[0] * 60 + parts[1] if len(parts) == 2 else parts[0] * 3600 + parts[1] * 60 + parts[2]
            out.append({"time": t, "start": float(start), "title": title})
        else:
            out.append(c)
    return out


def dmy(d):
    return "%d ב%s %d" % (d.day, MONTHS_HE[d.month - 1], d.year)


def lv(level):
    return LEVEL_HE.get(level, level)


# Hebrew search wording per lesson: (page title without the brand, meta description). The video itself is English, so the
# description says so; the page body (answer, key numbers, transcript) stays in the video's language. A lesson without an entry
# falls back to a generic Hebrew frame around its English title.
HE = {
    "cbet": ("מה זה סי-בט בפוקר ומתי לעשות אותו? שיעור וידאו", "מה זה סי-בט (הימור המשך) בפוקר, ומתי לעשות אותו בפלופ יבש או רטוב. שיעור וידאו קצר עם התשובה, המספרים והתמלול (באנגלית)."),
    "ev": ("מה זה EV (תוחלת) בפוקר? שיעור וידאו למתחילים", "מה זה EV (תוחלת) בפוקר ואיך מחשבים אם קול משתלם. שיעור וידאו קצר עם דוגמה מספרית, פרקים ותמלול (באנגלית)."),
    "math10": ("מתמטיקה של פוקר: סיכויי קופה, אאוטים ו-EV", "חישוב סיכויים בפוקר בשיעור אחד: סיכויי קופה, אאוטים, MDF ו-EV. שיעור וידאו עם נוסחאות, דוגמאות ותמלול (באנגלית)."),
    "position": ("פוזישנים בפוקר: למה הבאטן המושב הכי טוב", "פוזישנים בפוקר: מה זה באטן ולמה סולבר פותח 36% מהידיים שם אבל רק 17% מ-UTG. שיעור וידאו קצר (באנגלית)."),
    "pot-odds": ("מה זה סיכויי קופה בפוקר ואיך מחשבים", "מה זה סיכויי קופה (pot odds) בפוקר, איך מחשבים אותם ובאיזה אחוז מהמקרים צריך לנצח כדי לעשות קול. שיעור וידאו (באנגלית)."),
    "preflop-mistakes": ("7 טעויות פריפלופ נפוצות בפוקר, לפי הסולבר", "7 טעויות פריפלופ שמתחילים עושים בפוקר, כולל לימפ ופולד מוגזם בביג בליינד, ומה הסולבר עושה במקום. שיעור וידאו (באנגלית)."),
    "preflop-quiz": ("חידון פוקר פריפלופ: 10 מצבים מול הסולבר", "חידון פוקר למתחילים: 10 מצבי פריפלופ, ואיך תדעו אם עניתם כמו הסולבר. שיעור וידאו אינטראקטיבי (באנגלית)."),
    "range-chart": ("איך קוראים טבלת ריינג' בפוקר: קומבינציות", "איך קוראים טבלת ריינג' (טבלת ידיים) בפוקר: רשת 13 על 13, זוגות, סוטד ואופסוט, וכמה קומבינציות יש לכל יד. שיעור וידאו (באנגלית)."),
    "bet-size": ("גודל סי-בט בפוקר: מתי להמר קטן ומתי גדול", "גודל סי-בט בפוקר: מתי לעשות הימור קטן ומתי גדול בפלופ, לפי הסולבר. שיעור וידאו קצר עם מספרים ותמלול (באנגלית)."),
    "defend": ("הגנה מינימלית (MDF) בפוקר: כמה קולים מול סי-בט", "מה זה הגנה מינימלית (MDF) בפוקר ובאיזו תדירות צריך לעשות קול מול סי-בט. שיעור וידאו עם נוסחה ודוגמאות (באנגלית)."),
    "facing-3bet": ("מה לעשות מול 3-בט בפוקר: 4-בט, קול או פולד", "מה לעשות מול 3-בט בפוקר: מתי לעשות 4-בט, מתי קול ומתי פולד, לפי הסולבר. שיעור וידאו קצר (באנגלית)."),
    "mixing": ("אסטרטגיה מעורבת בפוקר: למה הסולבר משחק יד בשתי דרכים", "מה זה אסטרטגיה מעורבת בפוקר ולמה הסולבר משחק אותה יד בשתי דרכים. שיעור וידאו קצר עם דוגמאות (באנגלית)."),
    "push-fold": ("אול-אין או פולד בפוקר: סטאק של 15bb ופחות", "מה זה אול-אין או פולד (push/fold) בפוקר ומתי דוחפים אול-אין עם 15bb ופחות, לפי טבלת נאש. שיעור וידאו (באנגלית)."),
    "quick-math": ("כלל 4 ו-2 בפוקר: חישוב אאוטים וסיכויים מהיר", "כלל 4 ו-2 בפוקר: איך סופרים אאוטים ומחליטים אם לעשות קול על דרו. שיעור וידאו קצר עם דוגמאות (באנגלית)."),
    "raise-first": ("מה זה לימפ בפוקר ולמה עדיף רייז או פולד", "מה זה לימפ בפוקר ולמה כמעט תמיד עדיף לעשות רייז או פולד, לפי הסולבר. שיעור וידאו קצר (באנגלית)."),
    "three-or-fold": ("3-בט או פולד: למה לא לעשות קול על רייז", "למה בפוקר לא כדאי לעשות סתם קול על רייז: 3-בט או פולד, לפי הסולבר. שיעור וידאו קצר (באנגלית)."),
}


def he_meta(v):
    """(title with brand, description) in Hebrew for the page head; the English title/answer stay in the body and the VideoObject."""
    t, d = (v["page_title"], v["page_desc"]) if v.get("page_title") else HE.get(v["slug"], (None, None))
    if not t:
        t = f"שיעור פוקר בוידאו: {v['core']}"
        d = f"שיעור וידאו קצר בפוקר, באנגלית: {v['core']}. התשובה, המספרים המרכזיים, פרקים ותמלול, ותרגול חינם באפליקציה של RangeLab."
    return f"{t} | RangeLab", d


def cdir(v):
    """The video content (answer, numbers, chapters, FAQ, transcript) is English until a Hebrew version exists
    (content JSON has "lang": "he"): keep it left-to-right so it reads correctly inside the Hebrew page."""
    return ' dir="rtl" lang="he"' if v.get("lang") == "he" else ' dir="ltr" lang="en"'


def try_links(slug, v):
    """(label, href) buttons for the 'Try it' block."""
    lesson = "#learn/ev" if slug == "ev" else "#" + v["lesson_url"].split("#", 1)[1]
    drill = "#math" if v["drill"].startswith("Math") else "#train"
    links = []
    if lesson.startswith("#learn/"):
        links.append(("לפתוח את השיעור באפליקציה", "../../" + lesson))
    links.append(("תרגול: " + v["drill"], "../../" + drill))
    if not lesson.startswith("#learn/") and lesson != drill:
        links.insert(0, ("לפתוח את השיעור באפליקציה", "../../" + lesson))
    return links


# ---------------------------------------------------------------- data
def build_data():
    studio, ids, sched = load("studio_ids.json"), load("video_ids.json"), load("schedule.json")
    timeline = load("timeline.json")
    order = [s for _, s in sched["slots"]]
    when = {s: d for d, s in sched["slots"]}
    vids = {}
    for slug in order:
        v = load(slug + ".json")
        resolve(v["description"], studio)  # fails the build if a placeholder has no id
        v["slug"] = slug
        v["level"] = norm_level(v["level"])
        v["id"] = ids[slug]
        v["day"] = when[slug]
        v["publish"] = publish_dt(when[slug])
        v["chapters"] = chapters_of(v)
        if slug in timeline:
            v["lines"] = timeline[slug]["lines"]
        else:
            v["lines"] = srt_lines(os.path.join(CONTENT, slug + ".srt"))
        v["core"] = re.sub(r"\s*\|\s*RangeLab( Poker)?\s*$", "", v["title"])
        vids[slug] = v
    return order, vids


# ---------------------------------------------------------------- shared HTML bits
CSS = open(os.path.join(here, "src", "shell.html"), encoding="utf-8").read()
CSS = CSS[CSS.index("/* Barlow and Barlow Condensed"):CSS.index("*,*::before,*::after")]
CSS = CSS.replace("url(fonts/", "url(../../fonts/")  # pages live two folders deep; the index fixes this up
CSS_PAGE = """
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 "Barlow",system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
:root{padding:0}
a{color:var(--ink);text-decoration-color:var(--accent);text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
.bar{display:flex;align-items:center;gap:14px;padding:10px 16px;border-bottom:1px solid var(--line);background:var(--bg);position:sticky;top:0;z-index:5}
.bar .brand{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:24px;text-decoration:none;letter-spacing:.2px}
.bar .brand i{font-style:normal;color:var(--accent)}
.bar nav{margin-inline-start:auto;display:flex;gap:16px;font-weight:600;font-size:15px}
.bar nav a{text-decoration:none}
.bar nav a:hover{text-decoration:underline}
main{max-width:760px;margin:0 auto;padding:20px 16px 56px}
h1{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:clamp(30px,6vw,42px);line-height:1.1;margin:6px 0 14px}
h2{font-family:"Barlow Condensed","Barlow",sans-serif;font-weight:700;font-size:26px;margin:32px 0 10px}
h3{font-size:17px;margin:18px 0 4px}
.crumb{font-size:14.5px;color:var(--muted);margin:0}
.crumb a{color:var(--muted)}
.meta{font-size:14.5px;color:var(--muted);margin:0 0 16px}
.answer{font-size:19.5px;line-height:1.45;background:color-mix(in srgb,var(--accent) 12%,var(--surface));border:1px solid color-mix(in srgb,var(--accent) 55%,var(--line));border-radius:14px;padding:14px 16px;margin:0 0 18px;box-shadow:var(--shadow)}
.player{position:relative;aspect-ratio:16/9;background:#000;border-radius:14px;overflow:hidden;border:7px solid var(--rail);box-shadow:var(--shadow);margin:0 0 6px}
.player iframe,.player img,.player button{position:absolute;inset:0;width:100%;height:100%;border:0}
.player img{object-fit:cover}
.player button{background:transparent;padding:0;display:grid;place-items:center}
.player .play{width:76px;height:54px;border-radius:14px;background:var(--accent);color:var(--accent-ink);display:grid;place-items:center;box-shadow:0 2px 12px rgba(0,0,0,.45)}
.player .play svg{width:26px;height:26px;fill:currentColor}
.note{font-size:14.5px;color:var(--muted);margin:0 0 6px}
ul.key-numbers,ul.chapters{margin:0;padding:0;list-style:none;display:grid;gap:8px}
ul.key-numbers li{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 14px}
ul.chapters li{display:flex;gap:12px;align-items:baseline;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:9px 14px}
ul.chapters a{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.faq h3{margin:16px 0 2px;font-size:18px}.faq p{margin:0}
.transcript{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:4px 16px 12px}
.transcript h3{margin:16px 0 6px;color:var(--muted);font-size:15px;text-transform:uppercase;letter-spacing:.4px}
.transcript p{margin:0 0 8px}
.transcript .ts{color:var(--muted);font-size:13.5px;font-variant-numeric:tabular-nums;margin-inline-end:6px}
.btns{display:flex;flex-wrap:wrap;gap:10px}
.btn{display:inline-block;text-decoration:none;font-weight:700;font-size:17px;border-radius:14px;padding:12px 18px;background:var(--ink);color:var(--bg);border:1px solid var(--ink)}
.btn.alt{background:var(--surface);color:var(--ink);border-color:var(--line)}
.btn:hover{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
.pn{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:30px}
.pn a{display:block;text-decoration:none;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:10px 14px}
.pn a:hover{border-color:var(--ink)}
.pn small{display:block;color:var(--muted);font-size:13.5px}
.pn .nx{text-align:end;grid-column:2}
.how{font-size:15.5px;color:var(--muted)}
.grid{display:grid;gap:10px;margin:0;padding:0;list-style:none}
.card{display:block;text-decoration:none;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.card:hover{border-color:var(--ink)}
.card b{display:block;font-size:18px}.card p{margin:4px 0 0;color:var(--muted);font-size:15.5px}
.card small{display:block;margin-top:6px;color:var(--muted);font-size:13.5px}
.soon{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
footer{max-width:760px;margin:0 auto;padding:0 16px 40px;color:var(--muted);font-size:14.5px}
footer a{color:var(--muted)}
"""

THEME_JS = '<script>try{var t=JSON.parse(localStorage.getItem("rangelab.v1")||"{}").theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>'
FACADE_JS = """<script>document.querySelectorAll(".player button").forEach(function(b){b.addEventListener("click",function(){var p=b.parentNode,f=document.createElement("iframe");f.src=p.dataset.embed+"?autoplay=1&rel=0";f.title=p.dataset.title;f.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";f.allowFullscreen=true;p.innerHTML="";p.appendChild(f)})})</script>"""


ANALYTICS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "src", "analytics_head.html"), encoding="utf-8").read()


def head(title, desc, canon, rel, extra="", jsonld=None):
    """rel: path from this page back to the site root ('../../' or '../')."""
    css = CSS.replace("url(../../fonts/", "url(" + rel + "fonts/")
    return f"""<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{E(canon)}">
<meta property="og:site_name" content="RangeLab">
<meta property="og:locale" content="he_IL">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{E(canon)}">
<meta name="twitter:title" content="{E(title)}">
<meta name="twitter:description" content="{E(desc)}">
{extra}<meta name="theme-color" content="#0f4a42">
<link rel="icon" href="{rel}icon-192.png">
<link rel="apple-touch-icon" href="{rel}icon-192.png">
<link rel="preload" href="{rel}fonts/barlow-400.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">
{json.dumps(jsonld, ensure_ascii=False, indent=1).replace("</", "<\\/")}
</script>
{THEME_JS}
{ANALYTICS}<style>
{css}{CSS_PAGE}</style>
</head>
<body>
<header class="bar"><a class="brand" href="{rel}">Range<i>Lab</i></a><nav aria-label="האתר"><a href="{rel}videos/">שיעורי וידאו</a><a href="{rel}#train">אימון</a></nav></header>
"""


def foot(rel):
    return f"""<footer><p>RangeLab היא אפליקציית אימון חינמית לפוקר No-Limit Hold&rsquo;em בשולחן 6 (6-max). <a href="{rel}">לפתוח את האפליקציה</a> &middot; <a href="{rel}videos/">כל שיעורי הווידאו</a> &middot; <a href="{E(CHANNEL)}">RangeLab Poker ביוטיוב</a></p></footer>
</body>
</html>
"""


# ---------------------------------------------------------------- pages
HOW_DEFAULT = ("התדירויות מגיעות מנתוני הסולבר שמובנים ב-RangeLab: TexasSolver למצבי פלופ וטבלאות נאש מדויקות לאול-אין או פולד. "
               "סולבר הוא תוכנה שמחשבת את המשחק הטוב ביותר. הקריינות היא קול של בינה מלאכותית, והתמונות נוצרו מהאפליקציה עצמה.")


def page_html(v, live, order):
    slug, vid = v["slug"], v["id"]
    url = f"{SITE}videos/{slug}/"
    watch = f"https://www.youtube.com/watch?v={vid}"
    embed = f"https://www.youtube-nocookie.com/embed/{vid}"
    thumb = f"https://i.ytimg.com/vi/{vid}/maxresdefault.jpg"
    upload = v["publish"].isoformat()
    chapters = v["chapters"]
    dur = v["duration_s"]
    transcript = " ".join(l["text"].strip() for l in v["lines"])
    page_title, page_desc = he_meta(v)
    about = [p for p in v["playlists"] if not p.endswith("Lessons")]

    clips = []
    for i, c in enumerate(chapters):
        end = chapters[i + 1]["start"] if i + 1 < len(chapters) else dur
        clips.append({"@type": "Clip", "name": c["title"], "startOffset": int(c["start"]), "endOffset": int(math.ceil(end)),
                      "url": f"{watch}&t={int(c['start'])}s"})
    graph = [
        org(), website(),
        {"@type": "VideoObject", "@id": url + "#video", "name": v["title"], "description": v["answer"], "thumbnailUrl": [thumb],
         "uploadDate": upload, "duration": iso_dur(dur), "embedUrl": f"https://www.youtube.com/embed/{vid}", "contentUrl": watch,
         "inLanguage": v.get("lang", "en"), "educationalLevel": lv(v["level"]), "learningResourceType": v.get("resource_type", "שיעור וידאו"), "about": about,
         "keywords": ", ".join(v["tags"]), "publisher": {"@id": ORG_ID}, "isPartOf": {"@id": SITE + "#site"},
         "transcript": transcript, "hasPart": clips},
        {"@type": "FAQPage", "@id": url + "#faq",
         "mainEntity": [{"@type": "Question", "name": f["q"], "acceptedAnswer": {"@type": "Answer", "text": f["a"]}} for f in v["faq"]]},
        {"@type": "WebPage", "@id": url, "url": url, "name": page_title, "description": page_desc, "inLanguage": "he", "mainEntity": {"@id": url + "#video"},
         "keywords": KEYWORDS + ", " + ", ".join(v["tags"]), "about": [{"@type": "Thing", "name": n} for n in ["פוקר", "שיעור פוקר בוידאו"]],
         "isPartOf": {"@id": SITE + "#site"},
         "speakable": {"@type": "SpeakableSpecification", "cssSelector": [".answer", ".key-numbers"]}},
    ]
    extra = (f'<meta property="og:type" content="video.other">\n<meta property="og:video" content="{E(embed)}">\n'
             f'<meta property="og:video:secure_url" content="{E(embed)}">\n<meta property="og:video:type" content="text/html">\n'
             f'<meta property="og:video:width" content="1280">\n<meta property="og:video:height" content="720">\n'
             f'<meta property="og:image" content="{E(thumb)}">\n<meta name="twitter:card" content="summary_large_image">\n'
             f'<meta name="twitter:image" content="{E(thumb)}">\n')
    cd = cdir(v)
    out = [head(page_title, page_desc, url, "../../", extra, {"@context": "https://schema.org", "@graph": graph})]
    out.append("<main>\n")
    out.append(f'<p class="crumb"><a href="../../">RangeLab</a> &rsaquo; <a href="../">שיעורי וידאו</a> &rsaquo; {E(lv(v["level"]))}</p>\n')
    out.append(f"<h1{cd}>{E(v['core'])}</h1>\n")
    out.append(f'<p class="meta">{E(lv(v["level"]))} &middot; סרטון של {mmss(dur)} &middot; עודכן: {dmy(v["publish"])}</p>\n')
    if v.get("lang") != "he":  # disappears once the content JSON has a Hebrew version ("lang": "he")
        out.append(f'<p class="note" role="note"><b>{NOTE_HE}</b></p>\n')
    out.append(f'<p class="answer"{cd}>{E(v["answer"])}</p>\n')
    out.append(f"""<div class="player" data-embed="{E(embed)}" data-title="{E(v['title'])}"><button type="button" aria-label="הפעלת הסרטון: {E(v['core'])}"><img src="https://i.ytimg.com/vi/{vid}/hqdefault.jpg" alt="תמונה ממוזערת של הסרטון: {E(v['core'])}" loading="lazy" width="480" height="360"><span class="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span></button>
<noscript><iframe src="{E(embed)}" title="{E(v['title'])}" loading="lazy" allowfullscreen></iframe></noscript></div>
<p class="note">הסרטון מתנגן מיוטיוב (מצב פרטיות משופר) כשלוחצים על ההפעלה. <a href="{E(watch)}">לצפייה ביוטיוב</a></p>
""")
    out.append('<h2>מספרים מרכזיים</h2>\n<ul class="key-numbers">\n' + "".join(f"<li{cd}>{E(k)}</li>\n" for k in v["key_numbers"]) + "</ul>\n")
    out.append('<h2>פרקים</h2>\n<ul class="chapters">\n' + "".join(
        f'<li{cd}><a href="{E(watch)}&amp;t={int(c["start"])}s">{E(c["time"])}</a><span>{E(c["title"])}</span></li>\n' for c in chapters) + "</ul>\n")
    out.append('<section class="faq" id="faq">\n<h2>שאלות ותשובות</h2>\n' + "".join(
        f"<h3{cd}>{E(f['q'])}</h3>\n<p{cd}>{E(f['a'])}</p>\n" for f in v["faq"]) + "</section>\n")
    # transcript, grouped under the chapter headings
    tr = ['<section id="transcript">\n<h2>תמלול מלא</h2>\n<div class="transcript"{cd}>\n']
    ci = -1
    for l in v["lines"]:
        while ci + 1 < len(chapters) and l["start"] >= chapters[ci + 1]["start"] - 0.5:
            ci += 1
            tr.append(f"<h3>{E(chapters[ci]['title'])}</h3>\n")
        tr.append(f'<p><span class="ts">[{mmss(l["start"])}]</span>{E(l["text"].strip())}</p>\n')
    tr.append("</div>\n</section>\n")
    out.append("".join(tr))
    # try it
    out.append('<h2>לנסות בעצמך</h2>\n<div class="btns">\n')
    for i, (label, href) in enumerate(try_links(slug, v)):
        out.append(f'<a class="btn{"" if i == 0 else " alt"}" href="{E(href)}">{E(label)}</a>\n')
    out.append(f'<a class="btn alt" href="{E(watch)}">לצפייה ביוטיוב</a>\n</div>\n')
    out.append(f"""<h2>{"על הסרטון" if v.get("how") else "איך המספרים נוצרו"}</h2>
<p class="how">{E(v.get("how") or HOW_DEFAULT)} עודכן: <bdi dir="ltr">{v["publish"].strftime("%Y-%m-%d")}</bdi>.</p>
""")
    i = order.index(slug)
    prev = next((order[j] for j in range(i - 1, -1, -1) if order[j] in live), None)
    nxt = next((order[j] for j in range(i + 1, len(order)) if order[j] in live), None)
    pn = '<nav class="pn" aria-label="שיעורים">'
    if prev:
        pn += f'<a href="../{prev}/"><small>&lsaquo; השיעור הקודם</small>{E(live[prev]["core"])}</a>'
    if nxt:
        pn += f'<a class="nx" href="../{nxt}/"><small>השיעור הבא &rsaquo;</small>{E(live[nxt]["core"])}</a>'
    pn += '</nav>\n<p style="margin-top:18px"><a href="../">כל שיעורי הווידאו</a></p>\n'
    out.append(pn)
    out.append("</main>\n" + FACADE_JS + "\n" + foot("../../"))
    return "".join(out)


def index_html(live, order, vids, at):
    url = SITE + "videos/"
    items = [vids[s] for s in order if s in live]
    pending = [vids[s] for s in order if s not in live]
    fmt = lambda d: "%d ב%s" % (d.day, MONTHS_HE[d.month - 1])
    desc = ("שיעורי פוקר בוידאו למתחילים: מתמטיקה של פוקר, סיכויי קופה, ריינג'ים בפריפלופ ומשחק בפלופ, וניתוח ידיים מטורנירים, מערוץ RangeLab Poker, עם תמלול ותרגול חינם.")
    graph = [org(), website(), {"@type": "CollectionPage", "@id": url, "url": url, "name": "שיעורי פוקר בוידאו למתחילים | RangeLab", "description": desc, "inLanguage": "he",
                     "isPartOf": {"@id": SITE + "#site"}, "publisher": {"@id": ORG_ID}}]
    if items:
        graph[2]["mainEntity"] = {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "url": f"{SITE}videos/{v['slug']}/", "name": v["core"]} for i, v in enumerate(items)]}
    out = [head("שיעורי פוקר בוידאו למתחילים | RangeLab", desc, url, "../", '<meta property="og:type" content="website">\n'
                f'<meta property="og:image" content="{SITE}og-image.jpg">\n<meta name="twitter:card" content="summary_large_image">\n'
                f'<meta name="twitter:image" content="{SITE}og-image.jpg">\n', {"@context": "https://schema.org", "@graph": graph})]
    out.append('<main>\n<p class="crumb"><a href="../">RangeLab</a> &rsaquo; שיעורי וידאו</p>\n<h1>שיעורי וידאו בפוקר</h1>\n')
    out.append(f'<p class="meta">{E(desc)}</p>\n')
    if not items:
        first = pending[0] if pending else None
        out.append('<div class="soon"><b>השיעור הראשון עולה ' + (fmt(first["publish"]) if first else "בקרוב") +
                   f'.</b> שיעורים חדשים יופיעו כאן עם פרסומם. בינתיים, <a href="../#learn">השיעורים באפליקציה</a> מכסים את אותם רעיונות, '
                   f'ואפשר לעקוב אחרי <a href="{E(CHANNEL)}">RangeLab Poker ביוטיוב</a>.</div>\n')
    for level in LEVELS:
        group = [v for v in items if v["level"] == level]
        if not group:
            continue
        out.append(f"<h2{' id=\"hands\"' if level == 'Hands' else ''}>{lv(level)}</h2>\n" + '<ul class="grid">\n' + "".join(
            f'<li><a class="card" href="{v["slug"]}/"><b{cdir(v)}>{E(v["core"])}</b><p{cdir(v)}>{E(v["answer"])}</p><small>{E(lv(level))} &middot; {mmss(v["duration_s"])}</small></a></li>\n'
            for v in group) + "</ul>\n")
    if items and pending:
        out.append(f'<p class="meta" style="margin-top:24px">עוד שיעורים בדרך; הבא עולה {fmt(pending[0]["publish"])}.</p>\n')
    out.append('<h2>לתרגל באפליקציה</h2>\n<p><a class="btn" href="../#learn">לפתוח את לשונית הלמידה</a></p>\n</main>\n' + foot("../"))
    return "".join(out)


def build(sitemap_path):
    if not os.path.isfile(os.path.join(CONTENT, "schedule.json")):
        print("No video content folder: keeping the committed app/videos/ and app/sitemap.xml")
        return None
    at = now()
    order, vids = build_data()
    live = {s: v for s, v in vids.items() if v["publish"] <= at}
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    write = lambda p, s: (os.makedirs(os.path.dirname(p), exist_ok=True), open(p, "w", encoding="utf-8", newline="\n").write(s))
    write(os.path.join(OUT, "index.html"), index_html(live, order, vids, at))
    for slug, v in live.items():
        write(os.path.join(OUT, slug, "index.html"), page_html(v, live, order))
    # sitemap
    entries = [(SITE, None)]
    last = max((v["publish"] for v in live.values()), default=None)
    entries.append((SITE + "videos/", last))
    entries += [(f"{SITE}videos/{s}/", live[s]["publish"]) for s in order if s in live]
    xml = ['<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n']
    for loc, d in entries:
        xml.append(f"  <url><loc>{loc}</loc>" + (f"<lastmod>{d.strftime('%Y-%m-%d')}</lastmod>" if d else "") + "<changefreq>monthly</changefreq></url>\n")
    xml.append("</urlset>\n")
    open(sitemap_path, "w", encoding="utf-8", newline="\n").write("".join(xml))
    print(f"Built app/videos/: {len(live)} of {len(vids)} lessons live at {at.isoformat()}")
    return live
