// ===== Solver preflop (GTOpen) =====
// With app/src/preflop_data.js embedded, its frequencies replace the hand-written charts (core.js applyPreflop).
// Two solves can be embedded: with 5% rake (PREFLOP) and without (PREFLOP_NORAKE); the player picks in Options.
const PRE_SETS = { "5": typeof PREFLOP !== "undefined" ? PREFLOP : null, "0": typeof PREFLOP_NORAKE !== "undefined" ? PREFLOP_NORAKE : null };
const savedRake = (() => { try { return JSON.parse(localStorage.getItem("rangelab.v1") || "{}").rake; } catch (e) { return null; } })();
let PRE_DATA = PRE_SETS[savedRake] || PRE_SETS["5"];
const PRE_SOLVED = !!PRE_DATA && applyPreflop(PRE_DATA);
function setRake(r) {
  if (!PRE_SETS[r] || PRE_DATA === PRE_SETS[r]) return;
  PRE_DATA = PRE_SETS[r]; S.rake = r; applyPreflop(PRE_DATA); save();
}
const limpsFrom = pos => !!RFI_FREQ[pos] && ALL_KEYS.some(k => RFI_FREQ[pos][k][1] >= PRE_MIX);
// the spot in words, no numbers (the bars show the shares; handWhy says why for this hand)
const seatWho = pos => `השחקן ב-${pos}`;
const vsContext = id => { const sp = VS[id], who = seatWho(sp.opener);
  if (VS_REASON[id]) return VS_REASON[id];
  if (sp.re4) return `עשית 3-בט, ו${who} ענה ב-4-בט. עכשיו רק ידיים חזקות מאוד ממשיכות.`;
  if (sp.re) return `פתחת, ו${who} עשה רי-רייז. שומרים את הידיים הכי חזקות ואת אלה שמשחקות טוב אחרי הפלופ, ומקפלים את השאר.`;
  return sp.hero === "BB" ? `${who} פתח. בביג בליינד כבר יש לך 1bb בקופה ואתה סוגר את הפעולה, ולכן מגנים על הרבה ידיים.`
    : `${who} פתח. מאחוריך יש עוד שחקנים שיכולים לעשות רייז, ולכן קול נדיר: רוב הידיים עושות רי-רייז או פולד.`; };
// spot texts for facing-a-raise spots without a hand-written explanation
const vsReason = id => VS_REASON[id] || (() => { const sp = VS[id], st = vsStats(id);
  const who = seatWho(sp.opener);
  if (sp.re4) {                                         // shares of the hands the hero 3-bet
    const b3 = VS_FREQ[sp.hero + "_vs_" + sp.opener] || {};
    let o = 0, five = 0, call = 0;
    ALL_KEYS.forEach(k => { const w = combosOf(k) * ((b3[k] || [0])[0]) / 100, f = VS_FREQ[id][k]; o += w; five += w * f[0] / 100; call += w * f[1] / 100; });
    const pc = x => Math.round(o ? x / o * 100 : 0);
    return `${who} פתח ל-${sp.openTo}bb, עשית 3-בט ל-${sp.heroTo}bb, והוא עשה 4-בט ל-${sp.facing}bb. מבין הידיים שעשית איתן 3-בט כאן, משחק מושלם עושה 5-בט בערך ב-${pc(five)}% וקול בערך ב-${pc(call)}%; את השאר מקפלים.`;
  }
  if (sp.re) {                                          // shares of the hands the opener actually opened
    let o = 0, four = 0, call = 0;
    ALL_KEYS.forEach(k => { const w = combosOf(k) * ((RFI_FREQ[sp.hero] || {})[k] || [100])[0] / 100, f = VS_FREQ[id][k]; o += w; four += w * f[0] / 100; call += w * f[1] / 100; });
    const pc = x => Math.round(o ? x / o * 100 : 0);
    return `פתחת ל-${sp.openTo}bb, ו${who} עשה 3-בט ל-${sp.facing}bb. מבין הידיים שאתה פותח כאן, משחק מושלם עושה 4-בט בערך ב-${pc(four)}% וקול בערך ב-${pc(call)}%; את השאר מקפלים.`;
  }
  return `${who} פתח. אתה מגן על בערך ${Math.round(st.defend)}% מהידיים: 3-בט בערך ב-${Math.round(st.three)}%, קול בערך ב-${Math.round(st.call)}%.`; })();

// ===== Short-stack data (heads-up Nash, SB vs BB, no antes) =====
const PF_STACKS = [5, 8, 10, 12, 15, 20];
const PF_CLOSE = 0.08; // bb; closer than this, both plays count as fine
const pfEV = (role, st, key) => NASH[st][role][ALL_KEYS.indexOf(key)];
// where a borderline hand stops being borderline: "65o is right on the edge at 8bb: a clear fold at 12bb or more."
function pfEdge(role, st, key) {
  const act = role === "push" ? "אול-אין" : "קול", evs = PF_STACKS.map(x => [x, pfEV(role, x, key)]);
  const yes = evs.filter(([, e]) => e >= PF_CLOSE).map(([x]) => x), no = evs.filter(([, e]) => e <= -PF_CLOSE).map(([x]) => x), parts = []; // same line as grading: within PF_CLOSE is "either"
  if (yes.length) parts.push(`${act} ברור ב-${Math.max(...yes)}bb או פחות`);
  if (no.length) parts.push(`פולד ברור ב-${Math.min(...no)}bb ומעלה`);
  return `${key} ממש על הגבול ב-${st}bb` + (parts.length ? `: ${parts.join(", ")}.` : ".");
}
function pfPct(role, st) { let c = 0; ALL_KEYS.forEach(k => { if (pfEV(role, st, k) > 0) c += combosOf(k); }); return c / 1326 * 100; }
function samplePf(roles, stacks) {
  const role = roles[Math.floor(Math.random() * roles.length)], st = stacks[Math.floor(Math.random() * stacks.length)];
  const near = ALL_KEYS.filter(k => Math.abs(pfEV(role, st, k)) < 0.6);
  const key = Math.random() < 0.6 && near.length ? weightedKey(near) : weightedKey(ALL_KEYS);
  return { role, stack: st, key };
}
function withSeed(seed, fn) {
  const orig = Math.random; let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}
const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ===== Storage =====
const STORE_KEY = "rangelab.v1";
const TIP_HANDS = 15;
function freshStats() {
  return { pre: { n: 0, c: 0 }, eq: { n: 0, c: 0 }, odds: { n: 0, c: 0 }, dec: { n: 0, c: 0 },
    pos: Object.fromEntries(POSITIONS.map(p => [p, { n: 0, c: 0 }])),
    vs: Object.fromEntries(VS_SPOTS.map(x => [x.id, { n: 0, c: 0 }])),
    pf: Object.fromEntries(PF_STACKS.map(x => [x, { n: 0, c: 0 }])),
    post: {}, miss: {}, hand: { n: 0, c: 0 } };   // post: "SPOT:kind" -> {n, c}, created as decisions are played
}
function freshState() {
  return { mode: "rfi", positions: POSITIONS.slice(), vsSpots: VS_SPOTS.map(x => x.id), chartMode: "rfi", chartPos: "BTN", chartVs: "BB_vs_BTN",
    welcomed: false, tips: true, tipCount: 0, vsTips: true, vsTipCount: 0, pfTips: true, pfTipCount: 0, postTips: true, postTipCount: 0,
    postKinds: [], postSpots: [], handSpots: [],   // filled from the data on load
    pfRoles: ["push", "call"], pfStacks: PF_STACKS.slice(), chartPf: "push", chartStack: 10,
    buildMode: "rfi", buildPos: "BTN", buildVs: "BB_vs_BTN", buildBest: {}, mathMode: "eq", mathMem: { recent: [], right: {} },
    daily: { last: "", streak: 0, best: 0 }, stats: freshStats() };
}
// A save can come from a link (#move=, shell.html), an old version or the cloud: drop every key or text that could
// carry markup, so nothing in it can reach innerHTML as HTML. Real saves hold only ids, dates and numbers.
function cleanSave(v) {
  const bad = x => /[<>"'`&]/.test(x);
  if (typeof v === "string") return bad(v) ? undefined : v;
  if (Array.isArray(v)) return v.map(cleanSave).filter(x => x !== undefined);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) { if (bad(k) || k === "__proto__") continue; const x = cleanSave(v[k]); if (x !== undefined) o[k] = x; }
    return o;
  }
  return typeof v === "number" || typeof v === "boolean" || v === null ? v : undefined;
}
let S = freshState();
try {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) {
    const d = cleanSave(JSON.parse(raw)); S = Object.assign(freshState(), d);
    if (!("drill" in d) && d.mode) S.drill = d.mode;   // saves from before the drill picker (no "drill" key) keep their drill
    S.stats = Object.assign(freshStats(), d.stats || {});
    S.stats.vs = Object.assign(freshStats().vs, S.stats.vs || {});
    S.stats.pos = Object.assign(freshStats().pos, S.stats.pos || {});
    S.stats.pf = Object.assign(freshStats().pf, S.stats.pf || {});
    S.stats.post = Object.fromEntries(Object.entries(S.stats.post || {}).filter(([k, v]) => k.includes(":") && v && typeof v.n === "number"));
  }
} catch (e) {}
function sanitizeState() {
  const vsIds = VS_SPOTS.map(x => x.id);
  const keep = (list, valid) => { const v = Array.isArray(list) ? list.filter(x => valid.includes(x)) : []; return v.length ? v : valid.slice(); };
  const one = (v, valid, def) => valid.includes(v) ? v : def;
  S.positions = keep(S.positions, POSITIONS);
  const open = vsIds.filter(x => !x.endsWith("_3B") && !x.endsWith("_4B")), re = vsIds.filter(x => x.endsWith("_3B")), re4 = vsIds.filter(x => x.endsWith("_4B"));
  S.vsSpots = keep(S.vsSpots, open);                    // facing an open raise
  S.vs3Spots = keep(S.vs3Spots, re);                    // facing a 3-bet after your open (own drill)
  S.vs4Spots = keep(S.vs4Spots, re4);                   // facing a 4-bet after your 3-bet (own drill)
  delete S.seen3B;
  S.pfRoles = keep(S.pfRoles, ["push", "call"]);
  S.pfStacks = keep(S.pfStacks, PF_STACKS);
  delete S.postRoles;   // replaced by postKinds / postSpots
  S.mode = one(S.mode, ["rfi", "vs", "vs3", "vs4", "pf", "post", "hand"], "rfi");
  S.drill = one(S.drill, ["rfi", "vs", "vs3", "vs4", "pf", "post", "hand"], "");
  S.chartMode = one(S.chartMode, ["rfi", "vs", "pf"], "rfi");
  S.chartPos = one(S.chartPos, POSITIONS, "BTN");
  S.chartVs = one(S.chartVs, vsIds, "BB_vs_BTN");
  S.chartPf = one(S.chartPf, ["push", "call"], "push");
  S.chartStack = one(S.chartStack, PF_STACKS, 10);
  S.buildMode = one(S.buildMode, ["rfi", "vs"], "rfi");
  S.buildPos = one(S.buildPos, POSITIONS, "BTN");
  S.buildVs = one(S.buildVs, vsIds.filter(x => !x.endsWith("_3B") && !x.endsWith("_4B")), "BB_vs_BTN");
  S.mathMode = one(S.mathMode, ["eq", "odds", "dec"], "eq");
  S.theme = one(S.theme, ["light", "dark"], "");
  S.audioRate = one(S.audioRate, [1, 1.25, 1.5], 1);
  if (!S.daily || typeof S.daily !== "object") S.daily = freshState().daily;
  const num = x => (typeof x === "number" && isFinite(x) && x >= 0 ? x : 0);
  S.daily.streak = num(S.daily.streak); S.daily.best = num(S.daily.best);
  if (typeof S.daily.last !== "string" || !/^\d{4}-\d\d-\d\d$/.test(S.daily.last)) S.daily.last = "";
  if (!S.buildBest || typeof S.buildBest !== "object") S.buildBest = {};
  // most-missed list: keep only entries whose spot still exists (POST entries are checked when shown)
  const miss = S.stats.miss && typeof S.stats.miss === "object" ? S.stats.miss : {};
  S.stats.miss = Object.fromEntries(Object.entries(miss).filter(([k]) => {
    const [p, h] = k.split("|");
    if (!h) return false;
    if (p.startsWith("POST")) return true;
    if (p.startsWith("PF")) return ["push", "call"].includes(p.slice(2, 6)) && PF_STACKS.includes(+p.slice(6)) && ALL_KEYS.includes(h);
    return (POSITIONS.includes(p) || vsIds.includes(p)) && ALL_KEYS.includes(h);
  }));
}
sanitizeState();
function save() { S.savedAt = Date.now(); try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} if (typeof syncSoon === "function") syncSoon(); }
function bump(b, ok) { b.n++; if (ok) b.c++; }

const $ = s => document.querySelector(s);
const SUIT_CH = ["♠", "♥", "♦", "♣"], SUIT_CLS = ["sp", "he", "di", "cl"];
function cardHTML(c) {
  const r = RANKS[c >> 2], s = c & 3;
  return `<div class="card ${SUIT_CLS[s]}" dir="ltr"><span class="cr">${r === "T" ? "10" : r}</span><span class="cs">${SUIT_CH[s]}</span></div>`;
}
// the button shows the glossary heading without its English in brackets: "סי-בט (c-bet)" -> "סי-בט"
const termLabel = id => { const g = GLOSSARY.find(x => x[2] === id); return g ? g[0].replace(/\s*\(.*\)\s*$/, "") : id; };
const T = (id, label) => `<button class="term" data-t="${id}">${label || termLabel(id)}</button>`;

// ===== Plain words =====
const RANK_NAME = { A: "אס", K: "מלך", Q: "מלכה", J: "נסיך", T: "עשר", 9: "תשע", 8: "שמונה", 7: "שבע", 6: "שש", 5: "חמש", 4: "ארבע", 3: "שלוש", 2: "שתיים" };
const RANK_PLURAL = { A: "אסים", K: "מלכים", Q: "מלכות", J: "נסיכים", T: "עשיריות", 9: "תשיעיות", 8: "שמיניות", 7: "שביעיות", 6: "שישיות", 5: "חמישיות", 4: "רביעיות", 3: "שלישיות", 2: "שניות" };
function handWords(key) {
  if (key.length === 2) return `זוג ${RANK_PLURAL[key[0]]}`;
  return `${RANK_NAME[key[0]]} ו${RANK_NAME[key[1]]}, ${key[2] === "s" ? "סוטד (אותו צבע)" : "אופסוט (צבעים שונים)"}`;
}
const SEAT_NAME = { UTG: "אנדר דה גאן (UTG)", HJ: "הייג'ק (HJ)", CO: "קאטאוף (CO)", BTN: "באטן (BTN)", SB: "סמול בליינד (SB)", BB: "ביג בליינד (BB)" };
const SEAT_TIP = {
  UTG: "הראשון לפעול. אחריך 5 שחקנים, ולכן משחקים רק ידיים חזקות.",
  HJ: "אחריך 4 שחקנים. עדיין משחקים די הדוק.",
  CO: "אחריך 3 שחקנים. אפשר לפתוח יותר ידיים.",
  BTN: "מושב הדילר. אחרי הפלופ אתה פועל אחרון. כאן פותחים הכי הרבה ידיים.",
  SB: "כבר שמת 0.5bb. אחרי הפלופ אתה פועל ראשון, וזה חיסרון.",
  BB: "כבר שמת 1bb, ולכן קול זול."
};
const VS_REASON = {
  BTN_vs_UTG: "UTG משחק רק ידיים חזקות, והבליינדים עדיין יכולים לעשות סקוויז מאחוריך. משחק מושלם כמעט אף פעם לא עושה קול כאן: הוא עושה רי-רייז עם הידיים הכי חזקות ועם כמה בלופים, ומקפל את השאר.",
  BTN_vs_CO: "קול היה נותן לבליינדים לעשות סקוויז, ורי-רייז לרוב לוקח את הקופה מיד. לכן משחק מושלם כמעט אף פעם לא עושה קול כאן: הוא עושה רי-רייז או פולד.",
  SB_vs_BTN: "אחרי הפלופ תפעל ראשון, והביג בליינד עדיין יכול לעשות רייז מאחוריך. לכן משחק מושלם ברוב המקרים עושה רי-רייז או פולד, ועושה קול רק עם חלק מהידיים.",
  BB_vs_UTG: "קול זול, אבל UTG משחק רק ידיים חזקות. מגנים רק עם ידיים טובות.",
  BB_vs_BTN: "קול עולה רק 1.5bb נוספים, והבאטן עושה רייז עם הרבה ידיים חלשות. לכן מגנים על הרבה ידיים."
};
const spotLabel = id => id.endsWith("_4B") ? `${VS[id] ? VS[id].hero : id.split("_")[0]} מול 4-בט של ${VS[id] ? VS[id].opener : ""}` : id.endsWith("_3B") ? `${VS[id] ? VS[id].hero : id.split("_")[0]} מול 3-בט של ${VS[id] ? VS[id].opener : ""}` : id.replace("_vs_", " מול ");
const reName = id => VS[id] && VS[id].re4 ? "5-בט" : VS[id] && VS[id].re ? "4-בט" : "3-בט";   // the re-raise in a facing-a-raise spot
const isRe = id => !!(VS[id] && VS[id].re);
const isRe4 = id => !!(VS[id] && VS[id].re4);
const openIds = () => VS_SPOTS.filter(x => !x.re && !x.re4).map(x => x.id), reIds = () => VS_SPOTS.filter(x => x.re).map(x => x.id), re4Ids = () => VS_SPOTS.filter(x => x.re4).map(x => x.id);

// ===== Word list =====
// [heading shown, definition, English key]: the key is what data-t buttons (T("call")) and openGlossary() look up
const GLOSSARY = [
  ["מושבים", null],
  ["UTG", "UTG הוא אנדר דה גאן (Under the Gun): המושב הראשון שפועל לפני הפלופ, מיד אחרי הביג בליינד. כאן משחקים הכי הדוק.", "UTG"],
  ["HJ", "הייג'ק (Hijack, HJ) הוא המושב השני בתור לפעול לפני הפלופ, ממש לפני הקאטאוף.", "HJ"],
  ["CO", "קאטאוף (Cutoff, CO) הוא המושב ממש לפני הבאטן.", "CO"],
  ["BTN", "באטן (Button, BTN) הוא מושב הדילר, ופועל אחרון אחרי הפלופ. זה המושב הכי טוב בשולחן.", "BTN"],
  ["SB", "סמול בליינד (Small Blind, SB) הוא הימור חובה קטן: השחקן שמשמאל לבאטן מניח 0.5bb לפני שהקלפים מחולקים. הוא פועל ראשון אחרי הפלופ.", "SB"],
  ["BB", "ביג בליינד (Big Blind, BB) הוא הימור חובה גדול: השחקן השני משמאל לבאטן מניח 1bb לפני שהקלפים מחולקים. הוא פועל אחרון לפני הפלופ.", "BB"],
  ["בליינד (blind)", "בליינד הוא הימור חובה שמניחים שני השחקנים שמשמאל לבאטן לפני שהקלפים מחולקים: סמול בליינד (0.5bb) וביג בליינד (1bb). הבליינדים יוצרים קופה שיש על מה להילחם עליה.", "blind"],
  ["יסודות", null],
  ["bb", "bb הוא ביג בליינד, יחידת המידה להימורים ולסטאקים. במשחק של $1/$2, 1bb הוא $2.", "bb"],
  ["100bb", "100bb הוא סטאק של 100 ביג בליינדים: לכל שחקן יש 100 ביג בליינדים בצ'יפים. סטאק ההתחלה הרגיל באונליין.", "100bb"],
  ["סטאק (stack)", "סטאק הוא כמות הצ'יפים שנשארה לשחקן מולו. “89bb מאחור” אומר ש-89bb עדיין אצלו ועוד לא בקופה.", "stack"],
  ["סבב (street)", "סבב (street) הוא סבב הימורים אחד. ארבעת הסבבים: פריפלופ, פלופ, טרן וריבר.", "street"],
  ["קופה (pot)", "הקופה היא כל הצ'יפים שהשחקנים הימרו בסבב הנוכחי ובסבבים הקודמים. מי שמנצח את היד לוקח אותה.", "pot"],
  ["פלופ (flop)", "הפלופ הוא שלושת הקלפים המשותפים הראשונים שנחשפים על השולחן, אחרי סבב ההימורים הראשון (פריפלופ). אחריו מתחיל סבב הימורים שני.", "flop"],
  ["טרן (turn)", "הטרן הוא הקלף המשותף הרביעי, שנחשף אחרי סבב ההימורים בפלופ. אחריו יש סבב הימורים נוסף.", "turn"],
  ["ריבר (river)", "הריבר הוא הקלף המשותף החמישי והאחרון, שנחשף אחרי סבב ההימורים בטרן. אחריו יש סבב הימורים אחרון ואז שואודאון.", "river"],
  ["בורד (board)", "הבורד הוא הקלפים המשותפים שחשופים על השולחן, עד חמישה. כל השחקנים משתמשים בהם יחד עם שני הקלפים הסגורים שלהם.", "board"],
  ["שולחן 6 (6-max)", "שולחן 6 (6-max) הוא שולחן פוקר עם עד שישה שחקנים, בניגוד לשולחן מלא של תשעה.", "6-max"],
  ["פריפלופ (preflop)", "פריפלופ הוא סבב ההימורים הראשון, לפני שיש קלפים על השולחן. אחריו באים הפלופ (3 קלפים), הטרן (קלף אחד) והריבר (קלף אחד).", "preflop"],
  ["פתיחה (open)", "פתיחה (open) היא הרייז הראשון לפני הפלופ, כשכולם לפניך עשו פולד.", "open"],
  ["קול (call)", "קול (call) הוא לשלם את אותו סכום כמו ההימור, בלי להעלות. אפשר גם לומר “להשוות”.", "call"],
  ["פולד (fold)", "פולד (fold) הוא לוותר על היד ולצאת ממנה. מפסידים רק את מה ששמת כבר בקופה.", "fold"],
  ["צ'ק (check)", "צ'ק הוא לעבור את התור בלי להמר ובלי לשלם. אפשר לעשות צ'ק רק כשאף אחד עוד לא הימר בסבב הנוכחי.", "check"],
  ["בט (bet)", "בט, או הימור, הוא להניח צ'יפים לקופה כשעוד אף אחד לא הימר בסבב הנוכחי. מי שאחריך יכול לעשות קול, רייז או פולד.", "bet"],
  ["רייז (raise)", "רייז הוא להעלות הימור שכבר קיים: משלמים אותו ומוסיפים עוד. הרייז הראשון לפני הפלופ נקרא פתיחה (open).", "raise"],
  ["3-בט (3-bet)", "3-בט הוא רי-רייז לפני הפלופ, אחרי שמישהו כבר עשה רייז. הבליינדים הם ההימור הראשון, הפתיחה השנייה והרי-רייז השלישי.", "3-bet"],
  ["4-בט (4-bet)", "4-בט הוא רייז אחרי 3-בט: הרייז הרביעי לפני הפלופ.", "4-bet"],
  ["סוגר את הפעולה (closes the action)", "לסגור את הפעולה הוא לפעול אחרון בסבב הימורים, כך שאף אחד לא יכול להעלות אחריך. הביג בליינד סוגר את הפעולה לפני הפלופ.", "closes the action"],
  ["שואודאון (showdown)", "שואודאון הוא סוף היד: השחקנים שנשארו מראים קלפים, והיד הכי טובה לוקחת את הקופה.", "showdown"],
  ["רייק (rake)", "רייק הוא העמלה שהקזינו או האתר לוקחים מכל קופה. כאן 5% מהקופה, עד 3bb.", "rake"],
  ["לימפ (limp)", "לימפ הוא לעשות רק קול על הביג בליינד כשאף אחד לא העלה, במקום לעשות רייז. שחקנים טובים כמעט אף פעם לא עושים את זה.", "limp"],
  ["סקוויז (squeeze)", "סקוויז הוא 3-בט אחרי ששחקן אחד פתח ועוד אחד עשה קול. השניים שלפניך נלחצים: מי שעשה קול בדרך כלל לא יכול להמשיך.", "squeeze"],
  ["פוזישן (position)", "פוזישן הוא המקום שלך בשולחן ביחס לבאטן, כלומר מתי אתה פועל. לפעול אחרי היריב (בפוזישן) אומר שאתה רואה מה הוא עושה לפני שאתה מחליט, וזה יתרון גדול.", "position"],
  ["אול-אין (all-in)", "אול-אין הוא להמר את כל הצ'יפים שיש לך. באנגלית נקרא גם push או shove.", "all-in"],
  ["אול-אין או פולד (push/fold)", "אול-אין או פולד (push/fold) היא אסטרטגיה לסטאק קצר, בערך 20bb או פחות: המהלך הכי טוב הוא לרוב אול-אין או פולד, בלי שום דבר באמצע.", "push/fold"],
  ["נאש (Nash)", "נאש (Nash) הוא זוג אסטרטגיות שבהן אף שחקן לא יכול להרוויח יותר אם ישנה את המשחק שלו. טבלאות הסטאק הקצר כאן הן טבלאות נאש מדויקות.", "Nash"],
  ["EV", "EV (תוחלת, expected value) הוא כמה מהלך מרוויח או מפסיד בממוצע, ב-bb. הסיכוי כפול הסכום, לכל תוצאה, ומחברים הכול. קול שמרוויח 24bb ב-36% מהמקרים ומפסיד 8bb בשאר שווה <span dir=\"ltr\">EV = 0.36 × 24 − 0.64 × 8 = +3.5bb</span>.", "EV"],
  ["שמות ידיים", null],
  ["סוטד (suited)", "סוטד הוא שני קלפים מאותה צורה (אותו צבע), ומסומן ב-s. AKs הוא אס ומלך מאותה צורה.", "suited"],
  ["אופסוט (offsuit)", "אופסוט הוא שני קלפים מצורות שונות (צבעים שונים), ומסומן ב-o. AKo הוא אס ומלך מצורות שונות.", "offsuit"],
  ["T", "T הוא הסימון של עשר (10) בשמות ידיים, כדי שהם יישארו קצרים.", "T"],
  ["מחוברים סוטד (suited connectors)", "מחוברים סוטד (suited connectors) הם שני קלפים מאותה צורה שהדרגות שלהם צמודות, כמו 76s או 98s. הם יכולים להגיע לסטרייט ולפלאש.", "suited connectors"],
  ["נשלטת (dominated)", "יד נשלטת (dominated) היא יד שיד טובה יותר חולקת איתה אחד מהקלפים, כמו AJ מול AK. אתה פוגע באותו אס, אבל היד השנייה עדיין מנצחת.", "dominated"],
  ["קיקר (kicker)", "קיקר הוא הקלף הגבוה ביותר שלך שלא בזוג, והוא מכריע כששני שחקנים מחזיקים באותה יד. עם <span dir=\"ltr\">K♦Q♦</span> על <span dir=\"ltr\">K♠7♥2♦</span> יש לך טופ פייר עם קיקר של מלכה.", "kicker"],
  ["זוג ביד (pocket pair)", "זוג ביד, או פוקט פייר, הוא שני קלפי היד שלך באותה דרגה, כמו 77 או KK. יש לו 6 קומבינציות.", "pocket pair"],
  ["פלאש / צבע (flush)", "פלאש, בעברית צבע, הוא חמישה קלפים מאותה צורה, לא ברצף. הוא מנצח סטרייט (רצף) ומפסיד לפול האוס.", "flush"],
  ["סטרייט / רצף (straight)", "סטרייט, בעברית רצף, הוא חמישה קלפים ברצף של דרגות, מצורות שונות. A-2-3-4-5 הוא הסטרייט הנמוך ביותר, ו-T-J-Q-K-A הגבוה ביותר.", "straight"],
  ["פול האוס (full house)", "פול האוס הוא שלישייה ועוד זוג, למשל K-K-K-4-4. הוא מנצח פלאש (צבע) ומפסיד לקארה.", "full house"],
  ["קארה / פור אוף א קיינד (four of a kind)", "קארה, או פור אוף א קיינד (בעברית גם רביעייה), הוא ארבעה קלפים מאותה דרגה. רק סטרייט פלאש מנצח אותו.", "four of a kind"],
  ["שלישייה (three of a kind)", "שלישייה, או טריפס (three of a kind), היא שלושה קלפים מאותה דרגה. כשהיא נוצרת מזוג ביד היא נקראת סט.", "three of a kind"],
  ["שני זוגות / זוגיים (two pair)", "שני זוגות, או זוגיים, הם שני זוגות שונים באותה יד, למשל J-J-5-5. הם מנצחים זוג אחד ומפסידים לשלישייה.", "two pair"],
  ["סטרייט פלאש ורויאל פלאש (straight flush)", "סטרייט פלאש הוא חמישה קלפים ברצף מאותה צורה, והיד השנייה בחוזקה. רויאל פלאש הוא הסטרייט פלאש הגבוה ביותר, T-J-Q-K-A מאותה צורה.", "straight flush"],
  ["קומבינציות (combos)", "קומבינציות (combos) הן כמה זוגות קלפים מדויקים שיוצרים יד. לזוג ביד יש 6, ליד מאותו צבע 4, וליד מצבעים שונים 12.", "combos"],
  ["אסטרטגיה", null],
  ["GTO", "GTO (Game Theory Optimal) היא דרך משחק שאף יריב לא יכול לנצח לאורך זמן, שחושבה בעזרת סולבר. ב-RangeLab קוראים לזה משחק מושלם.", "GTO"],
  ["סולבר (solver)", "סולבר הוא תוכנת מחשב ששיחקה מצב בפוקר נגד עצמה מיליוני פעמים, עד שאף צד לא יכול להרוויח יותר אם ישנה את המשחק שלו. התוצאה היא אסטרטגיית GTO. כל תשובה ב-RangeLab באה מסולבר.", "solver"],
  ["ריינג' (range)", "ריינג' (range) הוא כל הידיים ששחקן יכול להחזיק במצב מסוים, לפי מה שעשה עד עכשיו. רייז מהבאטן אומר בערך 4 ידיים מכל 10: AA, KQo, 76s, A5s וכן הלאה. אתה משחק נגד כל הרשימה, לא נגד יד אחת.", "range"],
  ["מעורב (mixed)", "מעורב (mixed) הוא יד שהסולבר משחק בשתי דרכים, למשל רייז ב-65% ופולד ב-35%. שתי הדרכים מרוויחות בערך אותו דבר, ולכן שתיהן נחשבות נכונות.", "mixed"],
  ["חישובים", null],
  ["אקוויטי (equity)", "אקוויטי הוא הסיכוי שלך לנצח אם כל הקלפים היו מחולקים עכשיו, בלי עוד הימורים. ל-AKo מול 22 יש בערך 47%.", "equity"],
  ["סיכויים עתידיים (implied odds)", "סיכויים עתידיים הם צ'יפים נוספים שאתה מצפה לקחת בסבבים הבאים כשאתה פוגע. הם יכולים להפוך קול למשתלם גם כשסיכויי הקופה לבדם לא מספיקים.", "implied odds"],
  ["סיכויי קופה (pot odds)", "סיכויי קופה (pot odds) הם באיזה אחוז מהמקרים חייבים לנצח כדי שקול ישתלם: הקול שלך ÷ הקופה אחרי הקול. קול של 5 לתוך קופה שנהיית 20 דורש 25%.", "pot odds"],
  ["אאוטים (outs)", "אאוטים הם הקלפים שנשארו בחפיסה ויהפכו את היד שלך לטובה ביותר. לפלאש דרו (ארבעה קלפים לצבע) יש 9 אאוטים.", "outs"],
  ["כלל 4 ו-2 (rule of 4 and 2)", "כלל 4 ו-2 הוא חישוב מהיר של הסיכוי לפגוע: אאוטים × 2 לקלף אחד שיבוא, אאוטים × 4 לשני קלפים (רק כשבטוח שתראה את שניהם, למשל מול אול-אין).", "rule of 4 and 2"],
  ["אחרי הפלופ", null],
  ["סי-בט (c-bet)", "סי-בט (continuation bet, הימור המשך) הוא הימור על הפלופ של השחקן שעשה רייז לפני הפלופ.", "c-bet"],
  ["מרקם הפלופ (flop texture)", "מרקם הפלופ הוא איך שלושת קלפי הפלופ נראים ביחד. יבש: לא מחוברים, צבעים שונים (<span dir=\"ltr\">K♠7♦2♣</span>). רטוב: מחוברים או מאותו צבע, עם הרבה דרו (<span dir=\"ltr\">9♥8♥6♣</span>).", "flop texture"],
  ["טופ פייר (top pair)", "טופ פייר הוא מצב שבו אחד הקלפים שלך עושה זוג עם הקלף הגבוה ביותר בבורד.", "top pair"],
  ["אוברקארד (overcard)", "אוברקארד הוא קלף ביד שלך שגבוה מכל קלפי הבורד, כמו A או Q על בורד J-7-2.", "overcard"],
  ["סט (set)", "סט הוא שלישייה שנוצרת מזוג ביד, כמו <span dir=\"ltr\">7♠7♦</span> על בורד עם 7. הוא נקרא גם שלישייה (three of a kind), אבל סט מוסתר ולכן חזק במיוחד.", "set"],
  ["אוברפייר (overpair)", "אוברפייר הוא זוג ביד שגבוה מכל קלפי הבורד, כמו QQ על <span dir=\"ltr\">J♠7♦2♣</span>.", "overpair"],
  ["דרו (draw)", "דרו הוא יד שעדיין לא חזקה אבל יכולה להפוך לחזקה בקלף הבא, כמו ארבעה קלפים לפלאש (צבע) או לסטרייט (רצף).", "draw"],
  ["גאטשוט (gutshot)", "גאטשוט הוא דרו לסטרייט (רצף) שצריך קלף אחד באמצע, כמו 9-8-6-5 שצריך 7. 4 אאוטים.", "gutshot"],
  ["אופן-אנדד (open-ended)", "אופן-אנדד הוא דרו לסטרייט (רצף) שפתוח בשני הקצוות, כמו 9-8-7-6 שצריך T או 5. 8 אאוטים.", "open-ended"],
  ["בקדור (backdoor draw)", "בקדור הוא דרו שצריך גם את הטרן וגם את הריבר, כמו שלושה קלפים לפלאש על הפלופ. חלש לבד, אבל מוסיף ליד.", "backdoor draw"],
  ["צ'ק-רייז (check-raise)", "צ'ק-רייז הוא לעשות צ'ק, ואז רייז אחרי שהיריב מהמר. זה מראה כוח: יד חזקה או דרו גדול.", "check-raise"],
  ["דונק בט (donk bet)", "דונק בט הוא הימור של שחקן בלי פוזישן על הפלופ, לתוך השחקן שעשה רייז לפני הפלופ, במקום לעשות צ'ק. הוא נחשב מהלך חריג.", "donk bet"],
  ["ואליו בט (value bet)", "ואליו בט (value bet) הוא הימור עם יד חזקה שרוצה שידיים חלשות יותר יעשו קול. למשל טופ פייר שמהמר לתוך זוגות חלשים יותר.", "value bet"],
  ["בלוף (bluff)", "בלוף הוא הימור או רייז עם יד חלשה, כדי לגרום ליריב עם יד טובה יותר לעשות פולד. לבלף זה לייצג יד חזקה שאין לך.", "bluff"],
  ["סמי-בלוף (semi-bluff)", "סמי-בלוף הוא בלוף עם דרו. אם היריב מקפל, אתה לוקח את הקופה עכשיו; אם הוא עושה קול, אתה עדיין יכול לפגוע, כמו הימור עם פלאש דרו.", "semi-bluff"],
  ["פולריזד (polarized)", "פולריזד הוא ריינג' הימורים שמורכב מידיים חזקות מאוד ומבלופים, כשהידיים הבינוניות עושות צ'ק. הימורים גדולים באים בדרך כלל מריינג' כזה.", "polarized"],
  ["הגנה מינימלית (minimum defense)", "הגנה מינימלית היא כמה מהריינג' שלך חייב להמשיך לשחק כדי שהיריב לא ירוויח מבלוף בכל יד. מול חצי קופה, בערך 67%; מול קופה שלמה, 50%.", "minimum defense"],
  ["סלואו פליי (slowplay)", "סלואו פליי הוא לשחק יד חזקה בחולשה, עם צ'ק או קול, כדי לתת ליריב להתקרב או לבלף. בדרך כלל פחות משתלם מהימור.", "slowplay"],
  ["קולינג סטיישן (calling station)", "קולינג סטיישן הוא שחקן שעושה יותר מדי קול ורק לעתים רחוקות מקפל. אל תבלף אותו; תהמר בגדול עם הידיים הטובות שלך.", "calling station"],
  ["טילט (tilt)", "טילט הוא מצב של כעס או תסכול שבו שחקן מפסיק לשחק לפי ההיגיון ומקבל החלטות גרועות, בדרך כלל אחרי הפסד. הפתרון הוא הפסקה.", "tilt"],
];
function renderGlossary() {
  $("#glossList").innerHTML = GLOSSARY.map(([t, d, k]) => d === null ? `<h3>${t}</h3>`
    : `<div class="gterm" id="g-${k.replace(/\W/g, "_")}"><b>${t}</b><p>${d}</p></div>`).join("");
}
function openGlossary(term) {
  const dlg = $("#gloss"); if (!dlg.open) dlg.showModal();
  document.querySelectorAll(".gterm.hl").forEach(x => x.classList.remove("hl"));
  const el = term && document.getElementById("g-" + term.replace(/\W/g, "_"));
  if (el) { el.classList.add("hl"); el.scrollIntoView({ block: "center" }); }
}
document.addEventListener("click", e => { const t = e.target.closest(".term"); if (t) { e.preventDefault(); openGlossary(t.dataset.t); } });
$("#helpBtn").onclick = () => openGlossary();
$("#glossClose").onclick = () => $("#gloss").close();
$("#startBtn").onclick = () => $("#welcome").close();
$("#welcome").addEventListener("close", () => { S.welcomed = true; save(); }); // also when closed with Esc

// ===== Trainer =====
let spot = null, answered = false, handNo = 0, session = { n: 0, c: 0 };
const reviewQ = [];
const isVs = () => S.mode === "vs" || S.mode === "vs3" || S.mode === "vs4";
const TIPK = { rfi: ["tips", "tipCount"], vs: ["vsTips", "vsTipCount"], pf: ["pfTips", "pfTipCount"], vs3: ["vsTips", "vsTipCount"], vs4: ["vsTips", "vsTipCount"], post: ["postTips", "postTipCount"], hand: ["postTips", "postTipCount"] };
const tipsOn = () => S[TIPK[S.mode][0]];
function renderTop() {
  $("#scorePill").innerHTML = session.n ? `<b>${session.c}</b>/${session.n} נכון` : "0 ידיים";
  $("#tipsBtn").setAttribute("aria-pressed", tipsOn());
  $("#drillName").textContent = spot && spot.daily ? "היד של היום" : ((window.DRILLS || []).find(d => d.id === S.mode) || { name: "" }).name;   // DRILLS is defined later in the script
  const pathLabel = window.PATH_READY && !(spot && spot.daily) ? pathDrillLabel() : "";   // path.js, later in the script
  if (pathLabel) $("#drillName").textContent = pathLabel;
  const chip = (group, val, label, on) => `<button class="chip ${on ? "on" : ""}" data-g="${group}" data-p="${val}" aria-pressed="${on}">${label}</button>`;
  let h = `<span>תרגול:</span>`;
  if (S.mode === "hand") {
    // FH is set later in the script (hand.js); limped pots come with "SB vs BB", so they get no chip of their own
    const spots = FH && FH.index ? [...new Set(FH.index.map(x => x.s))].filter(sp => !/_LR?$/.test(sp)) : [];
    h += spots.map(sp => chip("handSpots", sp, (POST_SPOTS[sp] || { name: sp }).name, S.handSpots.includes(sp))).join("");
  } else if (S.mode === "post") {
    h += POST_KINDS_PRESENT.map(k => chip("postKinds", k, KIND_NAME[k], S.postKinds.includes(k))).join("");
    if (POST_SPOTS_PRESENT.length > 1) h += POST_SPOTS_PRESENT.map(sp => chip("postSpots", sp, (POST_SPOTS[sp] || { name: sp }).name, S.postSpots.includes(sp))).join("");
  } else if (S.mode === "pf") {
    h += chip("pfRoles", "push", "SB אול-אין", S.pfRoles.includes("push")) + chip("pfRoles", "call", "BB קול", S.pfRoles.includes("call"));
    h += PF_STACKS.map(x => chip("pfStacks", x, x + "bb", S.pfStacks.includes(x))).join("");
  } else if (S.mode === "vs3") h += reIds().map(id => chip("vs3Spots", id, spotLabel(id), S.vs3Spots.includes(id))).join("");
  else if (S.mode === "vs4") h += re4Ids().map(id => chip("vs4Spots", id, spotLabel(id), S.vs4Spots.includes(id))).join("");
  else if (isVs()) h += openIds().map(id => chip("vsSpots", id, spotLabel(id), S.vsSpots.includes(id))).join("");
  else h += POSITIONS.map(p => chip("positions", p, p, S.positions.includes(p))).join("");
  if (PRE_SETS["0"] && PRE_SETS["5"] && ["rfi", "vs", "vs3"].includes(S.mode))
    h += `<span>רייק:</span>` + chip("rake", "5", "רייק 5%", PRE_DATA === PRE_SETS["5"]) + chip("rake", "0", "בלי רייק", PRE_DATA === PRE_SETS["0"]);
  $("#filter").innerHTML = h;
  renderDailyCard();
}
$("#filter").addEventListener("click", e => {
  const b = e.target.closest("[data-g]"); if (!b) return;
  if (b.dataset.g === "rake") { setRake(b.dataset.p); renderTop(); nextSpot(); return; }
  const key = b.dataset.g, p = key === "pfStacks" ? +b.dataset.p : b.dataset.p;
  if (S[key].includes(p)) { if (S[key].length > 1) S[key] = S[key].filter(x => x !== p); } else S[key].push(p);
  save(); renderTop();
});
$("#tipsBtn").onclick = () => {
  const [a, b] = TIPK[S.mode]; S[a] = !S[a]; S[b] = 0;
  save(); renderTop(); renderTip();
};

// seat slots, % of the table box; slot 0 is always you (bottom), then clockwise
const SLOTS = [[50, 90], [9, 69], [9, 26], [50, 7], [91, 26], [91, 69]];
const CENTER = [50, 46];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// the hero sits at the bottom with the hole cards above: put their chips and dealer button beside the cards
// hero's chips sit beside the cards; the top seat's sit off-centre so they clear the pot label
const chipPos = slot => slot === SLOTS[0] ? [72, 72] : slot === SLOTS[3] ? [64, 21] : lerp(slot, CENTER, 0.42);
function dealerHTML(slot) {
  const d = slot === SLOTS[0] ? [28, 72] : lerp(slot, CENTER, 0.3), dx = slot === SLOTS[0] ? 0 : slot[0] < 50 ? 6 : -6, dy = slot === SLOTS[0] ? 0 : -5;
  return `<div class="dealer" style="left:${d[0] + dx}%;top:${d[1] + dy}%">D</div>`;
}
function renderTable() {
  if (spot.post) { $("#table").innerHTML = postTableHTML(POST[spot.flop], spot.path, spot.combo); return; }
  const hi = SEATS.indexOf(spot.pos), op = spot.vs ? VS[spot.vs].opener : spot.pf && spot.role === "call" ? "SB" : null;
  const stack = spot.pf ? spot.stack : 100;
  let html = `<div class="oval"></div>`, pot = 0;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6];
    const isHero = i === hi, isOp = s === op;
    const re = spot.vs && (isRe(spot.vs) || isRe4(spot.vs)), re4 = spot.vs && isRe4(spot.vs), out = re ? !isHero && !isOp : i < hi;
    const state = isHero ? "hero" : isOp ? "opener" : out ? "folded" : "";
    const label = isHero ? (re4 ? "עשית 3-בט" : re ? "עשית רייז" : "אתה") : isOp ? (spot.pf ? "אול-אין" : re4 ? "4-בט" : re ? "3-בט" : "רייז") : out ? "פולד" : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${stack}bb</small></div><span class="st">${label}</span></div>`;
    let bet = isOp ? (spot.pf ? stack : re ? VS[spot.vs].facing : 2.5) : isHero && re ? (re4 ? VS[spot.vs].heroTo : VS[spot.vs].openTo) : s === "SB" ? 0.5 : s === "BB" ? 1 : 0;
    if (bet) {
      pot += bet;
      const p = chipPos(slot);
      html += `<div class="bet ${isOp ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${bet}</div>`;
    }
    if (s === "BTN") { html += dealerHTML(slot); }
  });
  html += `<div class="pot">קופה<b>${pot}bb</b></div>`;
  html += `<div class="herocards" dir="ltr">${spot.cards.map(cardHTML).join("")}</div>`;
  $("#table").innerHTML = html;
}
function renderTip() {
  const box = $("#tip");
  if (!tipsOn() || !spot || answered) { box.hidden = true; return; }
  box.hidden = false;
  if (spot.post) {
    box.innerHTML = postTipHTML(POST[spot.flop], spot.path);
    return;
  }
  let h = `<p><b>${spot.pos}</b>: ${SEAT_TIP[spot.pos]}</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`;
  if (spot.vs) h += isRe4(spot.vs) ? `<p>${T("call", "קול")} = להשוות ל-4-בט. 5-בט = להעלות שוב; בדרך כלל זה אומר שכל הצ'יפים ייכנסו בקרוב.</p>` : isRe(spot.vs) ? `<p>${T("call", "קול")} = להשוות ל-3-בט. 4-בט = להעלות שוב.</p>` : `<p>${T("call", "קול")} = להשוות לרייז. ${T("3-bet")} = להעלות שוב.</p>`;
  if (spot.pf) h = `<p><b>סטאק קצר</b>: יש לך רק ${spot.stack}bb. עם כל כך מעט צ'יפים, המהלך הכי טוב הוא ${T("all-in")} או פולד.</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`
    + (spot.role === "call" ? `<p>הסמול בליינד הלך אול-אין. קול מסכן את כל הסטאק שלך.</p>` : "");
  box.innerHTML = h;
}
// Buttons and rows always run passive to aggressive: Fold, Check/Call, then bets and raises by size
function postOrder(acts) {
  const rank = a => { const w = a.split(" ")[0]; return w === "FOLD" ? -2 : w === "CHECK" || w === "CALL" ? -1 : amtOf(a); };
  return acts.map((a, i) => i).sort((x, y) => rank(acts[x]) - rank(acts[y]));
}
function renderActions() {
  let h;
  if (spot.post) {
    const f = POST[spot.flop], node = f.n[spot.path], lab = a => actLabel(a, f, spot.path, node.p), ord = postOrder(node.a);
    h = ord.map(i => { const a = node.a[i], [name, sub, color] = lab(a);
      const cls = color === "--fold" ? "fold" : color === "--call" ? "call" : color === "--close" ? "small" : "raise";
      return `<button class="act ${cls}" data-a="${i}">${name}${sub ? `<small>${sub}</small>` : ""}</button>`; }).join("");
    $("#keysHint").textContent = "מקשים: " + ord.map((i, n) => `${n + 1} ${lab(node.a[i])[0]}`).join(", ");
    $("#actions").className = "actions" + (node.a.length === 3 ? " three" : node.a.length >= 4 ? " four" : "");
    $("#actions").innerHTML = h;
    return;
  }
  if (spot.pf) {
    h = spot.role === "push"
      ? `<button class="act fold" data-a="F">פולד</button><button class="act raise" data-a="A">אול-אין<small>${spot.stack}bb</small></button>`
      : `<button class="act fold" data-a="F">פולד</button><button class="act call" data-a="A">קול<small>עוד ${spot.stack - 1}bb</small></button>`;
    $("#keysHint").textContent = spot.role === "push" ? "מקשים: F פולד, A אול-אין" : "מקשים: F פולד, C קול";
  } else if (spot.vs) {
    const sp = VS[spot.vs], cost = sp.re4 ? +(sp.facing - sp.heroTo).toFixed(2) : sp.re ? +(sp.facing - sp.openTo).toFixed(2) : sp.hero === "BB" ? 1.5 : sp.hero === "SB" ? 2 : 2.5;
    h = `<button class="act fold" data-a="F">פולד</button><button class="act call" data-a="C">קול<small>עוד ${cost}bb</small></button><button class="act raise" data-a="3">${reName(spot.vs)}<small>ל-${sp.threeTo}bb</small></button>`;
    $("#keysHint").textContent = `מקשים: F פולד, C קול, R ${reName(spot.vs)}`;
  } else {
    const openTo = PRE_SOLVED && PRE_DATA.rfi[spot.pos] && PRE_DATA.rfi[spot.pos].open || (spot.pos === "SB" ? 3 : 2.5);
    const limp = limpsFrom(spot.pos);
    h = `<button class="act fold" data-a="F">פולד</button>` + (limp ? `<button class="act call" data-a="L">לימפ<small>משלימים ל-1bb</small></button>` : "")
      + `<button class="act raise" data-a="R">רייז<small>ל-${openTo}bb</small></button>`;
    $("#keysHint").textContent = limp ? "מקשים: F פולד, L לימפ, R רייז" : "מקשים: F פולד, R רייז";
  }
  $("#actions").className = "actions" + ((spot.vs && !spot.pf) || (!spot.vs && !spot.pf && limpsFrom(spot.pos)) ? " three" : "");
  $("#actions").innerHTML = h;
}
$("#actions").addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) answer(b.dataset.a); });

// facing a 3-bet: the hand must be one the hero opened (weighted by how often), mostly near the edges
function vsSpot(v) {
  const sp = VS[v.id];
  const base3 = sp.re4 && VS_FREQ[sp.hero + "_vs_" + sp.opener];   // hands the hero 3-bets against this opener
  if (base3) {
    const pool0 = ALL_KEYS.filter(k => base3[k][0] >= PRE_MIX), edge = pool0.filter(k => VS_EDGES[v.id].includes(k));
    const pool = Math.random() < 0.6 && edge.length ? edge : pool0;
    let tot = 0; const acc = pool.map(k => (tot += combosOf(k) * base3[k][0]));
    const x = Math.random() * tot; v.key = pool[acc.findIndex(a => a >= x)] || pool[0];
  } else if (sp.re && RFI_FREQ[sp.hero]) {
    const opened = ALL_KEYS.filter(k => RFI_FREQ[sp.hero][k][0] >= PRE_MIX), edge = opened.filter(k => VS_EDGES[v.id].includes(k));
    const pool = Math.random() < 0.6 && edge.length ? edge : opened;
    let tot = 0; const acc = pool.map(k => (tot += combosOf(k) * RFI_FREQ[sp.hero][k][0]));
    const x = Math.random() * tot; v.key = pool[acc.findIndex(a => a >= x)] || pool[0];
  }
  return { vs: v.id, pos: sp.hero, key: v.key };
}
function makeSpot(mode) {
  if (mode === "post") return samplePost();
  if (mode === "vs") return vsSpot(sampleVs(S.vsSpots.filter(id => openIds().includes(id)).length ? S.vsSpots.filter(id => openIds().includes(id)) : openIds()));
  if (mode === "vs3") return vsSpot(sampleVs(S.vs3Spots.length ? S.vs3Spots : reIds()));
  if (mode === "vs4") return vsSpot(sampleVs(S.vs4Spots.length ? S.vs4Spots : re4Ids()));
  if (mode === "pf") { const p = samplePf(S.pfRoles, S.pfStacks); return { pf: true, role: p.role, stack: p.stack, pos: p.role === "push" ? "SB" : "BB", key: p.key }; }
  return sampleSpot(S.positions);
}
function dailySpot() {
  const seed = +dayStr().replace(/-/g, "");
  return withSeed(seed, () => {
    const t = Math.random();
    let sp;
    if (t < 0.4) sp = sampleSpot(POSITIONS);
    else if (t < 0.75) sp = vsSpot(sampleVs(openIds()));
    else { const p = samplePf(["push", "call"], PF_STACKS); sp = { pf: true, role: p.role, stack: p.stack, pos: p.role === "push" ? "SB" : "BB", key: p.key }; }
    sp.cards = cardsForKey(sp.key); sp.daily = true; return sp;
  });
}
function renderDailyCard() {
  const done = S.daily.last === dayStr(), c = $("#dailyCard");
  c.className = "daily" + (done ? " done" : "");
  c.innerHTML = `<span class="dicon">${done ? "✓" : "★"}</span><span><b>היד של היום</b><small>${S.daily.streak ? `רצף: ${S.daily.streak} ${S.daily.streak > 1 ? "ימים" : "יום"}` : "יד אחת ביום בונה רצף"}</small></span><span class="go">${done ? "הושלם" : "לשחק"}</span>`;
}
// Today's hand: a full hand from before the flop to the river, the same cards for everyone that day
// (one decision from the preflop charts when the full-hand data isn't available)
$("#dailyCard").onclick = () => {
  if (location.hash !== "#train" && location.hash !== "") location.hash = "#train";
  leavePicker(); $("#suggest").hidden = true;
  if (window.FH && FH.index) handNew({ daily: true }); else showSpot(dailySpot(), "היד של היום");
};
function nextSpot() {
  if (!S.drill) return;                                  // the picker is showing: nothing to deal yet
  handNo++;
  $("#chartToggle").hidden = false; $("#nextBtn").textContent = "היד הבאה";
  if (S.mode === "hand") { handNew(); return; }
  if (tipsOn()) {
    const [a, b] = TIPK[S.mode];
    S[b]++; if (S[b] > TIP_HANDS) S[a] = false;
    save();
  }
  const fits = q => S.mode === "post" ? q.post && q.path !== undefined && POST[q.flop] && S.postKinds.includes(nodeKind(q.path)) && S.postSpots.includes(POST_LIST[q.flop].s) : q.post ? false : S.mode === "vs" ? q.vs && !isRe(q.vs) && !isRe4(q.vs) && S.vsSpots.includes(q.vs) : S.mode === "vs3" ? q.vs && isRe(q.vs) && S.vs3Spots.includes(q.vs) : S.mode === "vs4" ? q.vs && isRe4(q.vs) && S.vs4Spots.includes(q.vs) : S.mode === "pf" ? q.pf && S.pfRoles.includes(q.role) && S.pfStacks.includes(q.stack) : !q.vs && !q.pf && S.positions.includes(q.pos);
  const di = reviewQ.findIndex(q => q.due <= handNo && fits(q));
  if (di >= 0) { const q = reviewQ.splice(di, 1)[0]; const sp = Object.assign({}, q); sp.cards = cardsForKey(sp.key); showSpot(sp, "ניסיון שני אחרי טעות קודמת"); return; }
  const sp = makeSpot(S.mode);
  if (!sp) { spot = null; showPostLoading(); return; }
  if (sp.post) topUpPool(1);
  sp.cards = cardsForKey(sp.key); showSpot(sp, "");
}
function showSpot(sp, tag) {
  spot = sp; answered = false;
  renderTop(); renderTable();
  $("#reviewTag").hidden = !tag; $("#reviewTag").textContent = tag;
  $("#situation").textContent = spot.post
    ? (() => { const f = POST[spot.flop], t = narrate(f, spot.path, f.n[spot.path].p); return t ? t + " תורך." : "אתה פועל ראשון."; })()
    : spot.pf
    ? (spot.role === "push" ? `יש לך ${spot.stack}bb. כולם עשו פולד אליך.` : `ה-SB הלך אול-אין ב-${spot.stack}bb.`)
    : spot.vs ? (isRe4(spot.vs) ? `${VS[spot.vs].opener} עשה רייז ל-${VS[spot.vs].openTo}bb. עשית 3-בט ל-${VS[spot.vs].heroTo}bb. ${VS[spot.vs].opener} עשה 4-בט ל-${VS[spot.vs].facing}bb. תורך.` : isRe(spot.vs) ? `עשית רייז ל-${VS[spot.vs].openTo}bb. ${VS[spot.vs].opener} עשה 3-בט ל-${VS[spot.vs].facing}bb. תורך.` : `${VS[spot.vs].opener} עשה רייז ל-2.5bb. תורך.`) : SEATS.indexOf(spot.pos) === 0 ? "אתה ראשון. מה עושים?" : "כולם עשו פולד אליך.";
  renderTip(); renderActions();
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
}

// the two big numbers on the answer card: [{ big, label, tone: "good" | "close" | "bad" | "" }]
function kstats(tiles) {
  $("#kstats").innerHTML = tiles.filter(Boolean).map(t => `<div class="kstat ${t.tone || ""}"><b>${t.big}</b><small>${t.label}</small></div>`).join("");
}
function stratRows(rows, chosen) {
  return rows.map(([id, name, color, share]) => {
    const word = PRE_SOLVED && spot && !spot.pf ? Math.round(share * 100) + "%" : share === 1 ? "תמיד" : share === 0 ? "אף פעם" : "לפעמים";
    return `<div class="srow ${id === chosen ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${share * 100}%;background:var(${color})"></i></div><em>${word}</em></div>`;
  }).join("");
}
function answer(choice) {
  if (answered) return; answered = true;
  if (spot.hand) { handAnswer(+choice); return; }
  if (spot.post) { postAnswer(+choice); return; }
  const vs = spot.vs;
  let allowed, rows, best, reason, evText = "";
  if (spot.pf) {
    const ev = pfEV(spot.role, spot.stack, spot.key), act = spot.role === "push" ? "אול-אין" : "קול";
    allowed = Math.abs(ev) < PF_CLOSE ? ["A", "F"] : ev > 0 ? ["A"] : ["F"];
    const on = ev > 0 ? 1 : 0, mix = allowed.length > 1;
    rows = [["A", act, spot.role === "push" ? "--raise" : "--call", mix ? 0.5 : on], ["F", "פולד", "--fold", mix ? 0.5 : 1 - on]];
    best = mix ? `${act} או פולד` : ev > 0 ? act : "פולד";
    const pctR = Math.round(pfPct(spot.role, spot.stack));
    reason = spot.role === "push"
      ? `עם ${spot.stack}bb בסמול בליינד, החישוב אומר ללכת אול-אין עם בערך ${pctR}% מהידיים.`
      : `עם ${spot.stack}bb בביג בליינד, החישוב אומר לעשות קול לאול-אין עם בערך ${pctR}% מהידיים.`;
    const diff = Math.abs(ev).toFixed(2);
    evText = mix ? `שני המהלכים מרוויחים בערך אותו דבר: ההפרש הוא רק ${diff}bb.`
      : `${ev > 0 ? act : "פולד"} מרוויח <span class="pos">${diff}bb יותר</span> מ${ev > 0 ? "פולד" : spot.role === "push" ? "אול-אין" : "קול"}, בממוצע.`;
  } else if (vs) {
    const a = vsAction(vs, spot.key), fq = VS_FREQ[vs] && VS_FREQ[vs][spot.key];
    allowed = a.split("");
    const share = x => fq ? fq["3CF".indexOf(x)] / 100 : a.includes(x) ? 1 / a.length : 0;
    rows = [["3", reName(vs), "--raise", share("3")], ["C", "קול", "--call", share("C")], ["F", "פולד", "--fold", share("F")]];
    best = allowed.map(x => ({ "3": reName(vs), C: "קול", F: "פולד" })[x]).join(" או ");
    // why this hand plays this way first; the spot in words after it, numbers only in the bars
    reason = (fq ? `<b>${spot.key}:</b> ${handWhy(spot.key, fq)} ` : "") + `<span class="spotwhy">${vsContext(vs)}</span>`;
  } else if (RFI_FREQ[spot.pos]) {
    const fq = RFI_FREQ[spot.pos][spot.key], L = mixLetters(fq, ["R", "L", "F"]);
    allowed = L.split("");
    const name = { R: "רייז", L: "לימפ", F: "פולד" };
    rows = [["R", "רייז", "--raise", fq[0] / 100]].concat(limpsFrom(spot.pos) ? [["L", "לימפ", "--call", fq[1] / 100]] : []).concat([["F", "פולד", "--fold", fq[2] / 100]]);
    best = allowed.map(x => name[x]).join(" או ");
    const st = rangeStats(spot.pos);
    reason = (L === "R" ? `היד ${spot.key} חזקה מספיק כדי לפתוח מ${SEAT_NAME[spot.pos]}.`
      : L === "F" ? `היד ${spot.key} חלשה מדי כדי לשחק מ${SEAT_NAME[spot.pos]}.`
      : L === "L" ? `היד ${spot.key} היא לימפ מ${SEAT_NAME[spot.pos]}: היא רוצה לראות פלופ זול מול הביג בליינד.`
      : `היד ${spot.key} היא מקרה גבולי מ${SEAT_NAME[spot.pos]}: משחק מושלם מערבב אותה.`)
      + ` מ-${spot.pos}, משחק מושלם עושה רייז עם בערך ${Math.round(st.pct)}% מהידיים` + (st.limpPct >= 1 ? ` ולימפ עם בערך ${Math.round(st.limpPct)}%.` : ".");
  } else {
    const a = actionOf(spot.pos, spot.key);
    allowed = a === "M" ? ["R", "F"] : [a];
    const r = a === "R" ? 1 : a === "M" ? 0.5 : 0;
    rows = [["R", "רייז", "--raise", r], ["F", "פולד", "--fold", 1 - r]];
    best = a === "R" ? "רייז" : a === "F" ? "פולד" : "רייז או פולד";
    const pct = Math.round(rangeStats(spot.pos).pct);
    reason = (a === "R" ? `היד ${spot.key} חזקה מספיק כדי לפתוח מ${SEAT_NAME[spot.pos]}.`
      : a === "F" ? `היד ${spot.key} חלשה מדי כדי לפתוח מ${SEAT_NAME[spot.pos]}.`
      : `היד ${spot.key} היא מקרה גבולי מ${SEAT_NAME[spot.pos]}. שחקנים טובים עושים איתה רייז לפעמים ופולד לפעמים.`)
      + ` מ-${spot.pos} אתה פותח בערך ${pct}% מהידיים.`;
  }
  const ok = allowed.includes(choice);
  bump(S.stats.pre, ok); bump(spot.pf ? S.stats.pf[spot.stack] : vs ? S.stats.vs[vs] : S.stats.pos[spot.pos], ok); bump(session, ok); drillTick(ok);
  if (!ok) {
    const mk = (spot.pf ? `PF${spot.role}${spot.stack}` : vs || spot.pos) + "|" + spot.key; S.stats.miss[mk] = (S.stats.miss[mk] || 0) + 1;
    const q = { pos: spot.pos, vs, pf: spot.pf, role: spot.role, stack: spot.stack, key: spot.key, due: handNo + 4 };
    reviewQ.push(q);
  }
  save();
  const chosenId = choice === "R" && vs ? "3" : choice, mine = rows.find(r => r[0] === chosenId), top = rows.reduce((a, r) => (r[3] > a[3] ? r : a), rows[0]);
  if (spot.pf) {
    const ev = pfEV(spot.role, spot.stack, spot.key), diff = Math.abs(ev).toFixed(2), mix = allowed.length > 1;
    kstats([{ big: `<span dir="ltr">${ok ? (mix ? `≈ ${diff}bb` : `+${diff}bb`) : `−${diff}bb`}</span>`, label: mix ? "ההפרש בין שני המהלכים: כמעט כלום" : ok ? "הרווחת מול המהלך השני" : "ויתרת על", tone: ok ? (mix ? "close" : "good") : "bad" },
      { big: best, label: "משחק מושלם" }]);
    evText = "";
  } else {
    const pc = Math.round(mine[3] * 100);
    kstats([{ big: `${pc}%`, label: "באיזו תדירות משחק מושלם עושה את זה", tone: ok ? "good" : "bad" },
      { big: top[1], label: `הבחירה של משחק מושלם · ${Math.round(top[3] * 100)}%` }]);
  }
  $("#evline").hidden = !evText; $("#evline").innerHTML = evText;
  $("#result").className = "result " + (ok ? "good" : "bad");
  $("#vIcon").textContent = ok ? "✓" : "✕";
  $("#vTitle").textContent = ok ? "נכון" : "לא המהלך הכי טוב";
  $("#vSub").textContent = !(allowed.length > 1) ? "" : spot.pf
    ? `${spot.role === "push" ? "אול-אין" : "קול"} ופולד מרוויחים כמעט אותו דבר כאן (הפרש של ${Math.abs(pfEV(spot.role, spot.stack, spot.key)).toFixed(2)}bb). שניהם נחשבים נכונים.`
    : "שני המהלכים בסדר כאן.";
  $("#reason").innerHTML = reason + (ok ? "" : " תראה את היד הזאת שוב בקרוב.");
  if (spot.pf && allowed.length > 1) $("#reason").innerHTML += " " + pfEdge(spot.role, spot.stack, spot.key);
  $("#strat").innerHTML = stratRows(rows, choice === "R" && vs ? "3" : choice);
  $("#fbChart").innerHTML = spot.pf ? pfGridHTML(spot.role, spot.stack, spot.key) + legendHTML("pf", spot.role) : gridHTML(spot.pos, spot.key, vs) + legendHTML(vs ? "vs" : "rfi", vs ? vs : !vs && limpsFrom(spot.pos) ? "limp" : "");
  const showNow = !!spot.daily;
  $("#fbChart").hidden = !showNow; $("#chartToggle").textContent = showNow ? "להסתיר את הטבלה" : "להציג את הטבלה למצב הזה";
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  if (spot.daily) markDailyDone();
  renderTop();
  $("#nextBtn").focus({ preventScroll: true });
  showResult();
}
// Today's hand: count the streak once a day, say so, and offer the way back (never straight into a drill)
function markDailyDone() {
  const first = S.daily.last !== dayStr();
  if (first) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    S.daily.streak = S.daily.last === dayStr(y) ? S.daily.streak + 1 : 1;
    S.daily.best = Math.max(S.daily.best, S.daily.streak); S.daily.last = dayStr(); save();
  }
  const n = S.daily.streak, box = $("#suggest");
  box.innerHTML = `<b>${first ? "היד של היום: הושלמה ✓" : "כבר שיחקת את היד של היום"}</b>רצף: ${n} ${n === 1 ? "יום" : "ימים"} (שיא ${S.daily.best}). יד חדשה תגיע מחר.`;
  box.hidden = false;
  const d = (window.DRILLS || []).find(x => x.id === S.drill);
  $("#nextBtn").textContent = d ? `חזרה אל ${d.name}` : "חזרה לתרגילים";
  renderDailyCard();
}
function leaveDaily() {
  $("#suggest").hidden = true;
  if (S.drill) nextSpot(); else showPicker();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
// Bring the result into view above the tab bar: all of it when it fits, else its top
function showResult() {
  const r = $("#result"), fits = r.offsetHeight + 150 < innerHeight;
  r.scrollIntoView({ block: fits ? "nearest" : "start", behavior: "smooth" });
}
$("#chartToggle").onclick = () => {
  const h = !$("#fbChart").hidden; $("#fbChart").hidden = h;
  $("#chartToggle").textContent = h ? "להציג את הטבלה למצב הזה" : "להסתיר את הטבלה";
};
$("#nextBtn").onclick = () => {
  if (spot && spot.hand && hand && !hand.finished) return;   // a full hand moves on by itself
  if (spot && spot.daily) { leaveDaily(); return; }
  nextSpot(); window.scrollTo({ top: 0, behavior: "smooth" });
};

function gridHTML(pos, mark, vs) {
  let h = '<div class="grid" dir="ltr" role="img" aria-label="טבלה של כל ידי ההתחלה">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), cls = vs ? "v" + vsAction(vs, k) : actionOf(pos, k);
    h += `<div class="cell ${cls}${k === mark ? " mark" : ""}">${k}</div>`;
  }
  return h + "</div>";
}
function pfGridHTML(role, st, mark) {
  let h = '<div class="grid" dir="ltr" role="img" aria-label="טבלת סטאק קצר">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), ev = pfEV(role, st, k);
    const cls = Math.abs(ev) < PF_CLOSE ? "pM" : ev > 0 ? "pR" : "F";
    h += `<div class="cell ${cls}${k === mark ? " mark" : ""}">${k}</div>`;
  }
  return h + "</div>";
}
function legendHTML(kind, role) {
  const either = `<span><i class="lg-m"></i>שני צבעים = שני המהלכים טובים</span>`;
  return `<div class="legend">` + (kind === "vs"
    ? `<span><i class="lg-r"></i>${role ? reName(role) : "3-בט"}</span><span><i class="lg-c"></i>קול</span><span><i class="lg-f"></i>פולד</span>${either}`
    : kind === "pf" ? `<span><i class="lg-r"></i>${role === "push" ? "אול-אין" : "קול"}</span><span><i class="lg-f"></i>פולד</span>${either}`
    : `<span><i class="lg-r"></i>רייז</span>${role === "limp" ? `<span><i class="lg-c"></i>לימפ</span>` : ""}<span><i class="lg-f"></i>פולד</span>${either}`) + `</div>`;
}

// ===== After the flop (TexasSolver data in POST) =====
// Each flop: { b: board, spot, pot, stack, exploit, n: { path: node }, R: [IP weights, OOP weights] }.
// A path is the flop action so far, out-of-position player first, joined by "/": "" = OOP to act,
// "CHECK" = IP after a check, "CHECK/BET 2.000000" = OOP facing that bet, and so on.
// A node is { a: actions, p: 0 (IP) or 1 (OOP) to act, s: {combo: [freq %]}, e: {combo: [EV]} }.
// post_data.js is stored compactly (compact() in solver/process.py) and expanded here on load;
// EVs come back as minus the loss against the best play, so differences between actions are exact.
// pot and stacks come with each flop (from the solver input); "pre" describes the preflop action
const POST_SPOTS = {
  BTN_BB:    { name: "BTN מול BB", ip: "BTN", oop: "BB", pot: 5.5, stack: 97.5, pre: f => `הבאטן עשה רייז ל-${(f.pot - 0.5) / 2}bb והביג בליינד עשה קול.` },
  CO_BB:     { name: "CO מול BB", ip: "CO", oop: "BB", pot: 5.5, stack: 97.5, pre: f => `הקאטאוף עשה רייז ל-${(f.pot - 0.5) / 2}bb והביג בליינד עשה קול.` },
  SB_BB:     { name: "SB מול BB", ip: "BB", oop: "SB", pot: 6, stack: 97, pre: f => `הסמול בליינד עשה רייז ל-${f.pot / 2}bb והביג בליינד עשה קול.` },
  SB_BB_L:   { name: "קופה עם לימפ", ip: "BB", oop: "SB", pot: 2, stack: 99, pre: () => "הסמול בליינד עשה לימפ והביג בליינד עשה צ'ק." },
  SB_BB_LR:  { name: "לימפ ואז רייז", ip: "BB", oop: "SB", pot: 5, stack: 97.5, pre: f => `הסמול בליינד עשה לימפ, הביג בליינד עשה רייז ל-${f.pot / 2}bb והסמול בליינד עשה קול.` },
  BTN_BB_3B: { name: "קופה עם 3-בט", ip: "BTN", oop: "BB", pot: 22.5, stack: 89, pre: f => `הבאטן עשה רייז, הביג בליינד עשה 3-בט ל-${(f.pot - 0.5) / 2}bb והבאטן עשה קול.` },
};
function expandPost(f) {
  let r;
  if (f.H) {                                            // compact format
    const lists = f.H.map(h => h.match(/..../g));
    const node = n => {
      const hands = lists[n.h], k = n.a.length, s = {}, e = n.e ? {} : null;
      hands.forEach((c, j) => {
        s[c] = n.s.slice(j * k, j * k + k);
        if (e) { const l = n.e.slice(j * k, j * k + k); e[c] = l[0] < 0 ? l.map(() => null) : l.map(x => -x / 100); }
      });
      return e ? { a: n.a, p: n.p, s, e } : { a: n.a, p: n.p, s };
    };
    r = { b: f.b, spot: f.spot, pot: f.pot, stack: f.stack, exploit: f.exploit, R: f.R, n: {} };
    for (const path in f.n) r.n[path] = node(f.n[path]);
  } else if (f.n) r = f;
  else {                                                // first format: BTN vs BB, { ip, vsBet, vsRaise }
    r = { b: f.b, exploit: f.exploit, n: {} };
    if (f.ip) r.n.CHECK = Object.assign({ p: 0 }, f.ip);
    for (const k in f.vsBet || {}) r.n["CHECK/" + k] = Object.assign({ p: 1 }, f.vsBet[k]);
    for (const k in f.vsRaise || {}) r.n["CHECK/" + k.replace("|", "/")] = Object.assign({ p: 0 }, f.vsRaise[k]);
  }
  r.spot = r.spot || "BTN_BB";
  const m = POST_SPOTS[r.spot] || {};
  r.pot = r.pot || m.pot || 5.5; r.stack = r.stack || m.stack || 97.5;
  return r;
}
// Flops are fetched when needed from post/<SPOT>/<board>.json (written by solver/process.py) and listed
// in POST_INDEX, which is embedded: [{s: spot, b: board, k: [node kinds]}]. POST[i] holds flop i of the
// index once loaded (null while loading); a pool of loaded flops feeds the drills, topped up every hand.
const POST_LIST = typeof POST_INDEX !== "undefined" ? POST_INDEX : [];
const POST = [];
const HAS_POST = POST_LIST.length > 0;
const POST_POOL = 12, POST_KEEP = 40;
let postLoading = 0, postLoadError = "";
const postPending = new Set();                          // flop loads in flight, so a second caller can wait for them
const postWanted = i => S.postSpots.includes(POST_LIST[i].s) && POST_LIST[i].k.some(k => S.postKinds.includes(k));
// One flop's JSON. The itch.io build (scripts/itch_build.py) packs POST_SHARD flops per file to stay under its
// file-count limit and sets window.POST_SHARD; the website serves one file per flop.
const postShards = new Map();
function fetchFlop(i) {
  const json = url => fetch(url).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  const per = window.POST_SHARD;
  if (!per) return json(`post/${POST_LIST[i].s}/${POST_LIST[i].b}.json`);
  const n = Math.floor(i / per);
  if (!postShards.has(n)) {
    postShards.set(n, json(`post/shard-${n}.json`).catch(e => { postShards.delete(n); throw e; }));
    if (postShards.size > 8) postShards.delete(postShards.keys().next().value);   // keep memory bounded
  }
  return postShards.get(n).then(list => list[i % per]);
}
function loadFlop(i) {
  if (POST[i] !== undefined) return Promise.resolve(POST[i]);
  POST[i] = null; postLoading++;
  const job = fetchFlop(i)
    .then(f => { POST[i] = expandPost(f); postLoadError = ""; return POST[i]; })
    .catch(() => {
      delete POST[i];
      postLoadError = location.protocol === "file:" ? "יש לפתוח את RangeLab מהכתובת שלו באתר (ולא כקובץ שמור) כדי לטעון את הפלופים."
        : "לא הצלחנו לטעון את נתוני הפלופ. בדקו את החיבור ונסו שוב.";
    })
    .finally(() => { postLoading--; postPending.delete(job); });
  postPending.add(job);
  return job;
}
const loadedWanted = () => POST.map((f, i) => (f ? i : -1)).filter(i => i >= 0 && postWanted(i));
function topUpPool(extra = 0) {
  // forget the oldest flops beyond POST_KEEP, except the current one and those waiting for a second try
  const loaded = POST.map((f, i) => (f ? i : -1)).filter(i => i >= 0);
  const pinned = new Set(reviewQ.filter(q => q.post).map(q => q.flop).concat(spot && spot.post ? [spot.flop] : []));
  for (const i of loaded.slice(0, Math.max(0, loaded.length - POST_KEEP))) if (!pinned.has(i)) delete POST[i];
  const want = Math.max(0, POST_POOL - loadedWanted().length - postLoading) + extra;
  const cand = POST_LIST.map((x, i) => i).filter(i => POST[i] === undefined && postWanted(i));
  const jobs = [];
  // spot first, then a flop of it: BTN vs BB has far more solved flops than the other spots
  for (let n = 0; n < want && cand.length; n++) {
    const spots = [...new Set(cand.map(i => POST_LIST[i].s))], sp = spots[Math.floor(Math.random() * spots.length)];
    const mine = cand.filter(i => POST_LIST[i].s === sp), pick = mine[Math.floor(Math.random() * mine.length)];
    cand.splice(cand.indexOf(pick), 1); jobs.push(loadFlop(pick));
  }
  // nothing new to fetch: wait for the loads already in flight; with none either, say so ("idle"), so callers
  // don't loop straight back here (showPostLoading -> nextSpot -> showPostLoading froze the page)
  if (!jobs.length) return postPending.size ? Promise.all([...postPending]) : Promise.resolve("idle");
  return Promise.all(jobs);
}
const spotMeta = f => POST_SPOTS[f.spot] || { name: f.spot, ip: "BTN", oop: "BB" };
const seatOf = (f, p) => p === 0 ? spotMeta(f).ip : spotMeta(f).oop;
const cardOf = s => RANKS.indexOf(s[0]) * 4 + "shdc".indexOf(s[1]);
const comboCards = c => [cardOf(c.slice(0, 2)), cardOf(c.slice(2, 4))];
const boardCards = b => [0, 2, 4].map(i => cardOf(b.slice(i, i + 2)));
function comboKey(c) {
  const [a, b] = comboCards(c), ra = a >> 2, rb = b >> 2;
  if (ra === rb) return RANKS[ra] + RANKS[rb];
  return RANKS[Math.max(ra, rb)] + RANKS[Math.min(ra, rb)] + ((a & 3) === (b & 3) ? "s" : "o");
}
// preflop weight of a hand in the range of player p (from the solver input; first data: the app charts)
function weightOf(f, p, combo) {
  const k = comboKey(combo);
  if (f.R) { const w = f.R[p][k]; return w === undefined ? 1 : w; }
  return p === 0 ? ({ R: 1, M: 0.5 })[actionOf("BTN", k)] || 0 : ({ C: 1, CF: 0.5, "3C": 0.5 })[vsAction("BB_vs_BTN", k)] || 0;
}
const pathActs = path => path ? path.split("/") : [];
const amtOf = a => +a.split(" ")[1];
// chips each player has put in on the flop so far: [IP, OOP]; RAISE amounts are "raise to" totals
function streetCommits(path) {
  const c = [0, 0]; let actor = 1;
  for (const a of pathActs(path)) {
    const w = a.split(" ")[0];
    if (w === "BET" || w === "RAISE") c[actor] = amtOf(a);
    else if (w === "CALL") c[actor] = c[1 - actor];
    actor = 1 - actor;
  }
  return c;
}
const toCallAt = (path, p) => { const c = streetCommits(path); return Math.max(0, c[1 - p] - c[p]); };
const potAt = (f, path) => { const c = streetCommits(path); return f.pot + c[0] + c[1]; };
function nodeKind(path) {
  const acts = pathActs(path);
  if (!acts.length) return "first";
  const w = acts[acts.length - 1].split(" ")[0];
  return w === "CHECK" ? "vsCheck" : w === "BET" ? "vsBet" : "vsRaise";
}
const KIND_NAME = { first: "הראשון לפעול", vsCheck: "אחרי צ'ק", vsBet: "מול הימור", vsRaise: "מול רייז" };
const KINDS = ["first", "vsCheck", "vsBet", "vsRaise"];
const postPaths = f => Object.keys(f.n).filter(k => f.n[k].a.length > 1);
const POST_KINDS_PRESENT = KINDS.filter(k => POST_LIST.some(x => x.k.includes(k)));
const POST_SPOTS_PRESENT = [...new Set(POST_LIST.map(x => x.s))];
if (HAS_POST) {
  S.postKinds = (S.postKinds || []).filter(k => POST_KINDS_PRESENT.includes(k));
  if (!S.postKinds.length) S.postKinds = POST_KINDS_PRESENT.slice();
  S.postSpots = (S.postSpots || []).filter(k => POST_SPOTS_PRESENT.includes(k));
  if (!S.postSpots.length) S.postSpots = POST_SPOTS_PRESENT.slice();
}
const postStatKey = (f, path) => `${f.spot}:${nodeKind(path)}`;
const postStatName = key => { const [s, k] = key.split(":"), name = KIND_NAME[k];
  return POST_SPOTS_PRESENT.length > 1 ? `${(POST_SPOTS[s] || { name: s }).name}: ${KIND_NAME[k]}` : name; };
function actLabel(a, f, path, p) {
  const w = a.split(" ")[0], amt = amtOf(a);
  if (w === "CHECK") return ["צ'ק", "", "--call"];
  if (w === "FOLD") return ["פולד", "", "--fold"];
  if (w === "CALL") return ["קול", `עוד ${+toCallAt(path, p).toFixed(2)}bb`, "--call"];
  if (w === "BET" && amt >= f.stack - 0.01) return ["אול-אין", `${amt}bb`, "--raise"];
  if (w === "BET") { const pot = potAt(f, path); return [`בט ${amt}bb`, `${Math.round(amt / pot * 100)}% מהקופה`, amt / pot < 0.5 ? "--close" : "--raise"]; }
  if (amt >= f.stack - 0.01) return ["אול-אין", `${amt}bb`, "--raise"];
  return [`רייז ל-${amt}bb`, "", "--raise"];
}
// "The Big Blind checked. You bet 2bb. The Big Blind raised to 7bb."
function narrate(f, path, p) {
  const m = spotMeta(f), seats = [m.ip, m.oop], out = []; let actor = 1;
  for (const a of pathActs(path)) {
    const w = a.split(" ")[0], me = actor === p, who = me ? "" : seatWho(seats[actor]) + " ";
    if (w === "CHECK") out.push(`${who}${me ? "עשית" : "עשה"} צ'ק.`);
    else if (w === "BET") out.push(`${who}${me ? "הימרת" : "הימר"} ${amtOf(a)}bb.`);
    else if (w === "RAISE") out.push(`${who}${me ? "עשית" : "עשה"} רייז ל-${amtOf(a)}bb.`);
    actor = 1 - actor;
  }
  return out.join(" ");
}
function samplePost() {
  const pool = loadedWanted();
  if (!pool.length) return null;                      // nothing loaded yet: the caller shows "Loading"
  for (let tries = 0; tries < 40; tries++) {
    const fi = pool[Math.floor(Math.random() * pool.length)], f = POST[fi];
    // pick the kind of decision first (evenly), then a node of that kind: a full-tree flop has more
    // raise nodes than anything else, and picking nodes directly would make most hands raise spots
    const byKind = {};
    for (const k of postPaths(f)) if (S.postKinds.includes(nodeKind(k))) (byKind[nodeKind(k)] = byKind[nodeKind(k)] || []).push(k);
    const kinds = Object.keys(byKind);
    if (!kinds.length) continue;
    const paths = byKind[kinds[Math.floor(Math.random() * kinds.length)]];
    const path = paths[Math.floor(Math.random() * paths.length)], node = f.n[path];
    let combos = Object.keys(node.s).filter(c => weightOf(f, node.p, c) > 0);
    if (!combos.length) continue;
    if (Math.random() < 0.5) { const mixed = combos.filter(c => Math.max(...node.s[c]) < 85); if (mixed.length) combos = mixed; }
    let tot = 0; const w = combos.map(c => (tot += weightOf(f, node.p, c)));
    const x = Math.random() * tot, combo = combos[w.findIndex(v => v >= x)] || combos[0];
    return { post: true, flop: fi, path, combo, key: comboKey(combo), pos: seatOf(f, node.p) };
  }
  return null;
}
function showPostLoading() {
  $("#table").innerHTML = `<div class="oval"></div>`;
  $("#situation").textContent = postLoadError || "טוען פלופים…";
  $("#actionsWrap").hidden = true; $("#result").hidden = true; $("#tip").hidden = true; $("#reviewTag").hidden = true;
  if (postLoadError && !postLoading) return;
  topUpPool().then(r => { if (r !== "idle" && S.mode === "post" && (!spot || !spot.post)) nextSpot(); });
}
// With EVs: grade by bb lost against the best play (a mixed play the solver uses 40%+ is always fine).
// Without: by how often the solver picks the play.
// In equilibrium every play the solver mixes in has the same EV, but TexasSolver's per-action EVs come from
// its current iteration, not the averaged strategy we show, so they are noisy for plays it does use. So:
// a play used IN_MIX % or more is part of the solver's mix (correct; 40%+ or its top play, otherwise okay
// without EVs); a play it rarely uses is graded by how many bb it gives up, which is where EVs are informative.
// A rare play is never called "correct", even when it costs almost nothing: at best it is "okay".
const EV_OK = 0.05, EV_CLOSE = 0.25, IN_MIX = 15;   // bb; 0.25bb is about 5% of a 5.5bb pot
const evOf = ev => ev && ev.every(x => x !== null) ? ev : null;
function postGrade(freqs, i, ev) {
  const f = freqs[i], top = Math.max(...freqs);
  ev = evOf(ev);
  if (ev) {
    if (f >= IN_MIX || f === top) return "good";
    const loss = Math.max(...ev) - ev[i];
    return loss <= EV_CLOSE ? "close" : "bad";
  }
  return f >= 40 || f === top ? "good" : f >= IN_MIX ? "close" : "bad";
}
// share of the actor's range (weighted by preflop weight) that takes each action at a node
function rangeShares(f, node) {
  const sums = node.a.map(() => 0); let tot = 0;
  for (const [c, fr] of Object.entries(node.s)) { const w = weightOf(f, node.p, c); tot += w; fr.forEach((x, i) => sums[i] += x * w); }
  return sums.map(s => tot ? s / tot : 0);
}

// plain-English name for two hole cards on a flop
// noDraws: leave the draw words out (hand.js uses this on the river). DRAW_TAIL_RE matches the draw part of the result.
const DRAW_TAIL_RE = /(^| עם )(פלאש דרו|סטרייט דרו אופן-אנדד|סטרייט דרו גאטשוט).*$/;
function describeHand(hole, board, noDraws) {
  const all = [...hole, ...board], R = c => c >> 2, S = c => c & 3;
  const rc = new Array(13).fill(0); all.forEach(c => rc[R(c)]++);
  const br = board.map(R).sort((a, b) => b - a), [h1, h2] = hole.map(R).sort((a, b) => b - a);
  const N = r => RANK_NAME[RANKS[r]], P = r => RANK_PLURAL[RANKS[r]];
  const sc = [0, 0, 0, 0]; all.forEach(c => sc[S(c)]++);
  const heroSuit = s => hole.some(c => S(c) === s);
  let made = null;
  const mask = all.reduce((m, c) => m | 1 << R(c), 0);
  const st = straightHigh(mask);
  const fl = sc.findIndex(n => n >= 5);
  const cnt = hole.map(c => rc[R(c)]);
  if (fl >= 0) made = "פלאש";
  else if (st >= 0 && (straightHigh(board.reduce((m, c) => m | 1 << R(c), 0)) < 0)) made = "סטרייט";
  if (!made) {
    if (cnt.includes(4)) made = "רביעייה";
    else if (rc.filter(n => n >= 3).length && rc.filter(n => n >= 2).length >= 2) made = "פול האוס";
    else if (h1 === h2 && rc[h1] === 3) made = `סט של ${P(h1)}`;
    else if (cnt.includes(3)) made = `שלישייה של ${P(hole.map(R).find(r => rc[r] === 3))}`;
    else if (h1 !== h2 && rc[h1] === 2 && rc[h2] === 2) made = "שני זוגות";
    else if (h1 === h2 && h1 > br[0]) made = `אוברפייר (${P(h1)})`;
    else if (h1 === h2) made = `זוג ביד מתחת לקלף הגבוה בבורד (${P(h1)})`;
    else {
      const pr = [h1, h2].find(r => rc[r] === 2);
      if (pr !== undefined) {
        const kick = pr === h1 ? h2 : h1;
        made = pr === br[0] ? `טופ פייר (${P(pr)}) עם קיקר ${N(kick)}` : pr === br[1] ? `זוג שני (${P(pr)})` : `זוג תחתון (${P(pr)})`;
      }
    }
  }
  const draws = [];
  if (fl < 0) { const s4 = sc.findIndex(n => n === 4); if (s4 >= 0 && heroSuit(s4)) draws.push("פלאש דרו"); }
  if (st < 0) {
    // ranks that would complete a straight; with 3 board cards any straight must use a hole card
    let outs = 0;
    for (let r = 0; r < 13; r++) if (!(mask & 1 << r) && straightHigh(mask | 1 << r) >= 0) outs++;
    if (outs >= 2) draws.push("סטרייט דרו אופן-אנדד"); else if (outs === 1) draws.push("סטרייט דרו גאטשוט");
  }
  if (!made && h1 > br[0] && h2 > br[0]) made = "שני אוברקארדים";
  if (!made) made = draws.length ? null : `קלף גבוה ${N(h1)}, עדיין כלום`;
  if (noDraws) return made || "";
  return [made, draws.join(" ו")].filter(Boolean).join(" עם ");
}
function postTableHTML(f, path, combo) {
  const m = spotMeta(f), hero = f.n[path].p, hi = SEATS.indexOf(seatOf(f, hero)), c = streetCommits(path);
  // each player's last flop action, and whether it was a check-raise
  const last = [null, null], checked = [false, false]; let actor = 1;
  for (const a of pathActs(path)) { const w = a.split(" ")[0]; if (w === "CHECK") checked[actor] = true; last[actor] = w; actor = 1 - actor; }
  let html = `<div class="oval"></div>`;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6], isHero = i === hi, pl = s === m.ip ? 0 : s === m.oop ? 1 : -1, active = pl >= 0;
    const w = active ? last[pl] : null, aggr = w === "BET" || w === "RAISE";
    const state = isHero ? "hero" : active ? (aggr ? "opener" : "") : "folded";
    const label = isHero ? "אתה" : !active ? "פולד" : w === "CHECK" ? "צ'ק" : w === "BET" ? "בט" : w === "RAISE" ? (checked[pl] ? "צ'ק-רייז" : "רייז") : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${f.stack}bb</small></div><span class="st">${label}</span></div>`;
    if (s === "BTN") html += dealerHTML(slot);
    if (active && c[pl] > 0) { const p = chipPos(slot); html += `<div class="bet ${aggr ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${c[pl]}</div>`; }
  });
  html += `<div class="pot post">קופה<b>${f.pot}bb</b></div>`;
  html += `<div class="board" dir="ltr">${boardCards(f.b).map(cardHTML).join("")}</div>`;
  html += `<div class="herocards post-hero" dir="ltr">${comboCards(combo).map(cardHTML).join("")}</div>`;
  return html;
}
function postTipHTML(f, path) {
  const m = spotMeta(f), p = f.n[path].p, kind = nodeKind(path), call = toCallAt(path, p), pot = potAt(f, path);
  let h = `<p><b>אחרי הפלופ</b>: ${m.pre ? m.pre(f) : ""} ${narrate(f, path, p)}</p>`;
  if (kind === "first") h += `<p>אתה פועל ראשון. עשית רייז לפני הפלופ, ולכן בט עכשיו הוא ${T("c-bet")}; צ'ק שומר על קופה קטנה.</p>`;
  else if (kind === "vsCheck") h += `<p>בט עכשיו הוא ${T("c-bet")}. הימורים קטנים עובדים על בורדים יבשים, והימורים גדולים עם ידיים חזקות ועם ${T("draw")} טוב.</p>`;
  else if (kind === "vsRaise" && pathActs(path).filter(a => a === "CHECK").length) h += `<p>${T("check-raise")} אומר לרוב יד חזקה או ${T("draw")} גדול. קול עולה עוד ${+call.toFixed(2)}bb.</p>`;
  if (call > 0) h += `<p>${T("pot odds")}: צריך לנצח בערך ב-${Math.round(call / (pot + call) * 100)}% מהמקרים כדי שקול ישתלם.</p>`;
  return h;
}
function postRows(f, node, path, fr, chosen, ev) {
  const best = ev ? Math.max(...ev) : 0;
  return postOrder(node.a).map(i => {
    const a = node.a[i], [name, , color] = actLabel(a, f, path, node.p);
    return `<div class="srow ${i === chosen ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${fr[i]}%;background:var(${color})"></i></div><em>${fr[i]}%</em></div>`;
  }).join("");
}
// 13x13 chart: each cell split by action share, averaged over the hand's suit combos in the range
function postGridHTML(f, node, path, markKey) {
  const per = {};
  for (const [c, fr] of Object.entries(node.s)) if (weightOf(f, node.p, c) > 0) { const k = comboKey(c); (per[k] = per[k] || []).push(fr); }
  const colors = node.a.map(a => actLabel(a, f, path, node.p)[2]);
  let h = '<div class="grid postgrid" dir="ltr" role="img" aria-label="האסטרטגיה של הסולבר לכל יד התחלתית">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), list = per[k];
    if (!list) { h += `<div class="cell F out${k === markKey ? " mark" : ""}">${k}</div>`; continue; }
    const avg = node.a.map((_, i) => list.reduce((s, fr) => s + fr[i], 0) / list.length);
    let at = 0; const stops = avg.map((x, i) => { const a = at; at += x; return `var(${colors[i]}) ${a}% ${at}%`; });
    h += `<div class="cell${k === markKey ? " mark" : ""}" style="background:linear-gradient(to right,${stops.join(",")})">${k}</div>`;
  }
  return h + "</div>" + `<div class="legend">${node.a.map((a, i) => `<span><i style="background:var(${colors[i]})"></i>${actLabel(a, f, path, node.p)[0]}</span>`).join("")}</div>`;
}
// the opponent's range at this point of the After the flop drill: their starting range, thinned by what they did
function oppRangeAt(f, path, opp) {
  const acts = pathActs(path), nd0 = Object.values(f.n).find(n => n.p === opp); if (!nd0) return {};
  const w = {}; for (const c in nd0.s) w[c] = weightOf(f, opp, c);
  acts.forEach((a, i) => {
    const nd = f.n[acts.slice(0, i).join("/")]; if (!nd || nd.p !== opp) return;
    const j = nd.a.indexOf(a); if (j < 0) return;
    for (const c in w) w[c] *= nd.s[c] ? nd.s[c][j] / 100 : 0;
  });
  return w;
}
// "You have top pair. You win about 72% against the hands they can have here: bet so worse hands pay you."
function postWhyDrill(f, node, path, top) {
  const hc = comboCards(spot.combo), board = boardCards(f.b), words = describeHand(hc, board);
  let eq = null; try { eq = equityVsRange(hc, board, oppRangeAt(f, path, 1 - node.p), 400); } catch (e) {}
  return whyFromEq({ words, eq, w: node.a[top].split(" ")[0], call: toCallAt(path, node.p), pot: potAt(f, path), river: false }).text;
}
function postAnswer(i) {
  const f = POST[spot.flop], path = spot.path, node = f.n[path], fr = node.s[spot.combo];
  const ev = node.e && node.e[spot.combo], hasEv = !!evOf(ev);
  const grade = postGrade(fr, i, ev), ok = grade !== "bad";
  const label = a => actLabel(a, f, path, node.p)[0];
  const sk = postStatKey(f, path);
  if (!S.stats.post[sk]) S.stats.post[sk] = { n: 0, c: 0 };
  bump(S.stats.pre, ok); bump(S.stats.post[sk], ok); bump(session, ok); drillTick(ok);
  if (!ok) {
    const mk = `POST${spot.flop}:${path}|${spot.combo}`; S.stats.miss[mk] = (S.stats.miss[mk] || 0) + 1;
    reviewQ.push({ post: true, flop: spot.flop, path, combo: spot.combo, key: spot.key, pos: spot.pos, due: handNo + 4 });
  }
  save();
  const top = fr.indexOf(Math.max(...fr)), topName = label(node.a[top]);
  $("#result").className = "result " + grade;
  $("#vIcon").textContent = grade === "good" ? "✓" : grade === "close" ? "≈" : "✕";
  $("#vTitle").textContent = grade === "good" ? "נכון" : grade === "close" ? "בסדר" : "טעות";
  const loss = hasEv ? Math.max(...ev) - ev[i] : null;
  kstats([{ big: `${fr[i]}%`, label: "באיזו תדירות משחק מושלם עושה את זה", tone: grade },
    hasEv ? { big: loss < 0.005 ? "0bb" : `<span dir="ltr">−${loss.toFixed(2)}bb</span>`, label: loss < 0.005 ? "הפסד מול המהלך הטוב ביותר: אין" : "הפסד מול המהלך הטוב ביותר (0 הוא מושלם)", tone: loss <= EV_OK ? "good" : loss <= EV_CLOSE ? "close" : "bad" }
      : { big: topName, label: `הבחירה של משחק מושלם · ${fr[top]}%` }]);
  $("#vSub").textContent = grade === "good" && fr[i] < 90 ? "משחק מושלם מערבב כאן." : "";
  $("#reason").innerHTML = postWhyDrill(f, node, path, top) + (ok ? "" : " תראה את היד הזאת שוב בקרוב.");
  $("#strat").innerHTML = postRows(f, node, path, fr, i, hasEv ? ev : null);
  $("#evline").hidden = true; $("#evline").innerHTML = "";
  $("#fbChart").innerHTML = postGridHTML(f, node, path, spot.key);
  $("#fbChart").hidden = true; $("#chartToggle").textContent = "להציג את הטבלה למצב הזה";
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  renderTop();
  $("#nextBtn").focus({ preventScroll: true });
  showResult();
}

// ===== Math tab =====
function renderMath() {
  document.querySelectorAll("#mathSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.mathMode));
  const m = S.mathMode;
  $("#mathEq").hidden = m !== "eq"; $("#mathOdds").hidden = m !== "odds"; $("#mathDec").hidden = m !== "dec";
  $("#mathTitle").textContent = { eq: "מי מנצח?", odds: "סיכויי קופה ואאוטים", dec: "קול או פולד?" }[m];
  $("#mathSub").textContent = { eq: "שני השחקנים הולכים אול-אין עכשיו. נחשו באיזה אחוז מהמקרים היד שלכם מנצחת.", odds: "המספרים שמראים מתי קול משתלם.",
    dec: "יש לכם דרו ומולכם הימור. האם המחיר משתלם?" }[m];
}
$("#mathSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; S.mathMode = b.dataset.m; save(); renderMath(); });

// ===== Who wins =====
let eqSpot = null, eqDone = false;
const EQ_POOL = ALL_KEYS.filter(k => actionOf("BTN", k) !== "F");
function newEquity() {
  let h1, h2;
  do { h1 = cardsForKey(EQ_POOL[Math.floor(Math.random() * EQ_POOL.length)]); h2 = cardsForKey(EQ_POOL[Math.floor(Math.random() * EQ_POOL.length)]); }
  while (new Set([...h1, ...h2]).size < 4);
  eqSpot = { h1, h2 }; eqDone = false;
  $("#eqHero").dir = $("#eqVil").dir = "ltr";
  $("#eqHero").innerHTML = h1.map(cardHTML).join(""); $("#eqVil").innerHTML = h2.map(cardHTML).join("");
  $("#eqSlider").value = 50; $("#eqVal").textContent = "50%"; $("#eqSlider").disabled = false;
  $("#eqResult").hidden = true; $("#eqCheck").hidden = false;
}
$("#eqSlider").oninput = e => $("#eqVal").textContent = e.target.value + "%";
$("#eqCheck").onclick = () => {
  if (eqDone) return; eqDone = true;
  const guess = +$("#eqSlider").value, real = equity(eqSpot.h1, eqSpot.h2, 12000), diff = Math.abs(real - guess);
  const ok = diff <= 4; bump(S.stats.eq, ok); save();
  $("#eqSlider").disabled = true;
  $("#eqResult").className = "result " + (ok ? "good" : diff <= 8 ? "close" : "bad");
  $("#eqIcon").textContent = ok ? "✓" : diff <= 8 ? "≈" : "✕";
  $("#eqTitle").textContent = `אתה מנצח ב-${Math.round(real)}% מהמקרים`;
  $("#eqSub").textContent = ok ? `הניחוש שלך: ${guess}%. בול.` : `הניחוש שלך: ${guess}%. פספוס של ${Math.round(diff)}.`;
  $("#eqBar").style.width = real + "%"; $("#eqMark").style.left = guess + "%";
  $("#eqCheck").hidden = true; $("#eqResult").hidden = false; $("#eqNext").focus({ preventScroll: true });
};
$("#eqNext").onclick = newEquity;

// ===== Math as pictures: the cards, the outs in the deck, the price as a bar =====
const mathCards = ex => `<div class="mcards"><div><small>היד שלך</small><div class="mrow" dir="ltr">${ex.hand.map(cardHTML).join("")}</div></div><div><small>בורד</small><div class="mrow" dir="ltr">${ex.board.map(cardHTML).join("")}</div></div></div>`;
// all 52 cards, one row per suit: outs lit, cards in sight crossed out
function deckHTML(ex) {
  const out = new Set(ex.outs), seen = new Set([...ex.hand, ...ex.board]);
  return `<div class="mdeck" aria-label="${ex.outs.length} אאוטים">` + [0, 1, 2, 3].map(su => `<div class="mdr ${SUIT_CLS[su]}" dir="ltr">` + [...RANKS].reverse().map(r => {
    const c = RANKS.indexOf(r) * 4 + su;
    return `<span class="${out.has(c) ? "out" : seen.has(c) ? "seen" : ""}">${r === "T" ? "10" : r}${SUIT_CH[su]}</span>`; }).join("") + "</div>").join("")
    + `<small><i class="out"></i> ${ex.outs.length} אאוטים <i class="seen"></i> כבר גלויים</small></div>`;
}
// the price: your call against everything you can win, as one bar; hit = your chance, as a marker
function priceBar(bet, pot, hit) {
  const total = pot + 2 * bet, need = bet / total * 100;
  return `<div class="mprice"><div class="mpbar"><i class="you" style="width:${need}%"></i><i class="win" style="width:${100 - need}%"></i>${hit !== undefined ? `<b class="hit" style="left:${Math.min(hit, 100)}%"></b>` : ""}</div>`
    + `<small><span><i class="you"></i> הקול שלך ${bet}bb</span><span><i class="win"></i> הקופה + ההימור שלו ${Math.round((pot + bet) * 10) / 10}bb</span>${hit !== undefined ? `<span><b class="hit"></b> הסיכוי לפגוע ${Math.round(hit)}%</span>` : ""}</small></div>`;
}

// a bet size as a number: "½ קופה", "⅔ קופה", "קופה ×1", "קופה ×1.5"
const SIZE_FRAC = { 0.25: "¼", 0.33: "⅓", 0.5: "½", 0.66: "⅔", 0.75: "¾" };
const sizeTxt = f => SIZE_FRAC[f] ? SIZE_FRAC[f] + " קופה" : `קופה ×${f}`;
// the price table: bet size → how often a call must win. "on" marks the row of this question.
function priceTableHTML(on) {
  return `<div class="ptable" aria-label="המחיר של קול לפי גודל ההימור">` + [[0.25, "¼ קופה"], [0.33, "⅓"], [0.5, "½"], [0.66, "⅔"], [0.75, "¾"], [1, "קופה ×1"]]
    .map(([f, l]) => `<span${f === on ? ' class="on"' : ""}><b>${l}</b>${PRICE(f)}%</span>`).join("") + `</div>`;
}

// ===== Quick math =====
let oq = null, oDone = false;
function newOdds() {
  oq = freshQuestion(oddsQuestion, S.mathMem); oDone = false;
  if (oq.type === "outs") oq.ex = outsExample(oq.outs, oq.flop ? 2 : 1);
  $("#oQ").innerHTML = oq.type === "pot"
    ? `קופה: <b>${oq.pot}bb</b><br>היריב מהמר <b>${sizeTxt(oq.frac)}</b>: ${oq.bet}bb.<br>באיזה אחוז מהמקרים חייבים לנצח כדי שקול ישתלם?`
    : `${mathCards(oq.ex)}יש לך ${oq.label}: <b>${oq.outs} ${T("outs")}</b>.<br>${oq.flop ? "עוד שני קלפים יבואו." : "עוד קלף אחד יבוא."}<br>מה הסיכוי שלך לפגוע?`;
  $("#oOpts").innerHTML = oq.options.map(o => `<button class="opt" data-v="${o}">${o}%</button>`).join("");
  $("#oResult").hidden = true;
}
$("#oOpts").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b || oDone) return; oDone = true;
  const ok = +b.dataset.v === oq.answer; bump(S.stats.odds, ok); rememberQuestion(S.mathMem, oq.key, ok); save();   // free practice: the math stage counts call or fold only
  [...$("#oOpts").children].forEach(x => { if (+x.dataset.v === oq.answer) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); x.disabled = true; });
  $("#oResult").className = "result " + (ok ? "good" : "bad");
  $("#oIcon").textContent = ok ? "✓" : "✕";
  $("#oTitle").textContent = ok ? "נכון" : `זה ${oq.answer}%`;
  if (oq.type === "pot") {
    const total = Math.round((oq.pot + oq.bet * 2) * 10) / 10;
    $("#oSub").textContent = "כדאי לזכור לפי גודל ההימור:";
    $("#oWhy").innerHTML = priceBar(oq.bet, oq.pot) + priceTableHTML(oq.frac <= 1 ? oq.frac : null)
      + `הימור של ${sizeTxt(oq.frac)} דורש <b>${oq.answer}%</b> (<span dir="ltr">${oq.bet} ÷ ${total}</span>, בלי קשר לגודל הקופה). אם אתה מנצח בתדירות גבוהה מזה, עושים קול.`;
  } else {
    $("#oSub").textContent = "דרך מהירה לחשב:";
    $("#oWhy").innerHTML = deckHTML(oq.ex) + `${oq.outs} אאוטים: <span dir="ltr">${oq.outs} × ${oq.flop ? 4 : 2} = ${oq.rule}%</span>. המספר המדויק הוא ${oq.answer}%. קרוב מספיק לשולחן.`;
  }
  $("#oResult").hidden = false; $("#oNext").focus({ preventScroll: true });
});
$("#oNext").onclick = newOdds;

// ===== Call or fold: chance to hit vs. the price =====
let dq = null, dDone = false;
function newDecision() {
  dq = freshQuestion(decisionQuestion, S.mathMem); dDone = false;
  dq.ex = outsExample(dq.outs, dq.street === "turn" ? 1 : 2);
  const when = dq.allin ? "היריב הלך <b>אול-אין</b>, ולכן תראה גם את הטרן וגם את הריבר."
    : dq.street === "flop" ? "על ה<b>פלופ</b>. תראה עוד קלף אחד לפני ההימור הבא." : "על ה<b>טרן</b>. עוד קלף אחד יבוא.";
  $("#dQ").innerHTML = `${mathCards(dq.ex)}קופה: <b>${dq.pot}bb</b><br>היריב מהמר <b>${sizeTxt(dq.frac)}</b>: ${dq.bet}bb.<br>יש לך ${dq.label}: <b>${dq.outs} ${T("outs")}</b>.<br>${when}`;
  [...$("#dOpts").children].forEach(x => { x.classList.remove("right", "wrong"); x.disabled = false; });
  $("#dResult").hidden = true;
}
$("#dOpts").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b || dDone) return; dDone = true;
  const ok = b.dataset.v === dq.answer; bump(S.stats.dec, ok); rememberQuestion(S.mathMem, dq.key, ok); save(); if (window.PATH_READY) pathMathAnswer(ok);
  [...$("#dOpts").children].forEach(x => { if (x.dataset.v === dq.answer) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); x.disabled = true; });
  $("#dResult").className = "result " + (ok ? "good" : "bad");
  $("#dIcon").textContent = ok ? "✓" : "✕";
  $("#dTitle").textContent = (ok ? "נכון: " : "עדיף: ") + (dq.answer === "call" ? "קול" : "פולד");
  $("#dSub").textContent = "הסיכוי לפגוע מול המחיר:";
  const total = Math.round((dq.pot + dq.bet * 2) * 10) / 10;
  $("#dWhy").innerHTML = priceBar(dq.bet, dq.pot, dq.rule) + priceTableHTML(dq.frac) + deckHTML(dq.ex) + `צריך: הימור של ${sizeTxt(dq.frac)} ← <b>${dq.need}%</b> (<span dir="ltr">${dq.bet} ÷ ${total}</span>).<br>`
    + `פוגעים: ${dq.outs} אאוטים, <span dir="ltr">${dq.outs} × ${dq.allin ? 4 : 2} ≈ <b>${dq.rule}%</b></span> (בדיוק ${dq.hit}%).<br>`
    + (dq.answer === "call" ? `אתה פוגע בתדירות גבוהה מהנדרש, ולכן הקול משתלם.` : `אתה פוגע בתדירות נמוכה מהנדרש, ולכן הקול מפסיד כסף.`)
    + (!dq.allin && dq.street === "flop" ? `<br>הכפלה ב-4 נכונה רק כשבטוח שתראה את שני הקלפים. כאן עוד הימור יכול לבוא על הטרן, ולכן משתמשים בהכפלה ב-2.` : "");
  $("#dResult").hidden = false; $("#dNext").focus({ preventScroll: true });
});
$("#dNext").onclick = newDecision;

// ===== Charts =====
function renderCharts() {
  if (PRE_SOLVED) $("#chartSource").textContent = `שני סוגי הטבלאות הראשונים מגיעים מפתרון פריפלופ (GTOpen, ${PRE_DATA.meta.players}-max, ${PRE_DATA.meta.stack}bb, ${PRE_DATA.meta.rake_pct ? "רייק " + PRE_DATA.meta.rake_pct + "%" : "בלי רייק"}). תא עם שני צבעים הוא יד שהסולבר מערבב, או כזו שההבדל בין שני מהלכים קטן כל כך ששניהם בסדר.`;
  document.querySelectorAll("#chartSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.chartMode));
  if (S.chartMode === "pf") {
    const c = (g, v, l, on) => `<button class="chip ${on ? "on" : ""}" data-g="${g}" data-p="${v}" aria-pressed="${on}">${l}</button>`;
    $("#chartChips").innerHTML = c("chartPf", "push", "SB אול-אין", S.chartPf === "push") + c("chartPf", "call", "BB קול", S.chartPf === "call")
      + PF_STACKS.map(x => c("chartStack", x, x + "bb", S.chartStack === x)).join("");
    $("#chartGrid").innerHTML = pfGridHTML(S.chartPf, S.chartStack);
    $("#chartLegend").outerHTML = legendHTML("pf", S.chartPf).replace('<div class="legend">', '<div class="legend" id="chartLegend">');
    $("#chartInfo").textContent = S.chartPf === "push"
      ? `סמול בליינד עם ${S.chartStack}bb, כולם עשו פולד: הולכים אול-אין עם בערך ${Math.round(pfPct("push", S.chartStack))}% מהידיים.`
      : `ביג בליינד עם ${S.chartStack}bb, מול אול-אין של הסמול בליינד: עושים קול עם בערך ${Math.round(pfPct("call", S.chartStack))}% מהידיים.`;
    return;
  }
  const vs = S.chartMode === "vs";
  const list = vs ? VS_SPOTS.map(x => x.id) : POSITIONS, cur = vs ? S.chartVs : S.chartPos;
  $("#chartChips").innerHTML = list.map(p => `<button class="chip ${cur === p ? "on" : ""}" data-p="${p}" aria-pressed="${cur === p}">${vs ? spotLabel(p) : p}</button>`).join("");
  $("#chartGrid").innerHTML = vs ? gridHTML(VS[cur].hero, null, cur) : gridHTML(cur);
  $("#chartLegend").outerHTML = legendHTML(vs ? "vs" : "rfi", vs ? cur : limpsFrom(cur) ? "limp" : "").replace('<div class="legend">', '<div class="legend" id="chartLegend">');
  if (vs) { const st = vsStats(cur); $("#chartInfo").textContent = isRe(cur) || isRe4(cur) ? vsReason(cur) : VS_REASON[cur] ? `${VS_REASON[cur]} אתה עושה 3-בט בערך ב-${Math.round(st.three)}% מהידיים וקול בערך ב-${Math.round(st.call)}%.` : vsReason(cur); }
  else { $("#chartInfo").textContent = `${cur}: ${SEAT_TIP[cur]} אתה פותח בערך ${Math.round(rangeStats(cur).pct)}% מהידיים.`; }
}
$("#chartChips").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return;
  if (b.dataset.g === "chartPf") { S.chartPf = b.dataset.p; save(); renderCharts(); return; }
  if (b.dataset.g === "chartStack") { S.chartStack = +b.dataset.p; save(); renderCharts(); return; }
  if (S.chartMode === "vs") S.chartVs = b.dataset.p; else S.chartPos = b.dataset.p; save(); renderCharts(); });
$("#chartSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; S.chartMode = b.dataset.m; save(); renderCharts(); });

// ===== Build the range =====
let paint = {}, painting = false, checked = false, showingAnswer = false, brush = "R", focusKey = ALL_KEYS[0];
const bId = () => S.buildMode === "vs" ? S.buildVs : S.buildPos;
const bTruth = k => S.buildMode === "vs" ? vsAction(S.buildVs, k)
  : RFI_FREQ[S.buildPos] ? mixLetters(RFI_FREQ[S.buildPos][k], ["R", "L", "F"]) : ({ R: "R", M: "RF", F: "F" })[actionOf(S.buildPos, k)];
const bCls = a => S.buildMode === "vs" ? "v" + a : ({ R: "R", F: "F", L: "L" })[a] || "M";
function resetPaint() { paint = {}; ALL_KEYS.forEach(k => paint[k] = "F"); checked = false; showingAnswer = false; $("#buildResult").hidden = true; }
function renderBuild() {
  document.querySelectorAll("#buildSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.buildMode));
  const vs = S.buildMode === "vs", cur = bId();
  $("#buildChips").innerHTML = `<span>מצב:</span>` + (vs ? openIds() : POSITIONS).map(p =>
    `<button class="chip ${cur === p ? "on" : ""}" data-p="${p}" aria-pressed="${cur === p}">${vs ? spotLabel(p) : p}</button>`).join("");
  const bs = vs ? [["3", "3-בט", "r"], ["C", "קול", "c"], ["F", "פולד", "f"]]
    : [["R", "רייז", "r"]].concat(limpsFrom(S.buildPos) ? [["L", "לימפ", "c"]] : []).concat([["F", "פולד", "f"]]);
  if (!bs.some(b => b[0] === brush)) brush = bs[0][0];
  $("#brushes").innerHTML = `<span class="note" style="margin:0">מברשת:</span>` + bs.map(([a, l, c]) => `<button class="brush ${c}" data-b="${a}" aria-pressed="${brush === a}">${l}</button>`).join("");
  drawBuildGrid();
  $("#buildLegend").innerHTML = legendHTML(vs ? "vs" : "rfi", !vs && limpsFrom(S.buildPos) ? "limp" : "");
}
function drawBuildGrid() {
  let h = `<div class="grid paint" id="paintGrid" dir="ltr" role="grid" aria-label="גע או גרור כדי לצבוע ידיים. במקלדת: החיצים מזיזים, רווח צובע במברשת הנוכחית">`;
  ALL_KEYS.forEach(k => {
    const truth = bTruth(k);
    const a = showingAnswer ? truth : paint[k];
    const cls = showingAnswer ? bCls(truth) : S.buildMode === "vs" ? "v" + a : a;
    const wrong = checked && !showingAnswer && !truth.includes(paint[k]);
    const name = S.buildMode === "vs" ? ({ "3": "3-בט", C: "קול", F: "פולד" })[a] || "מעורב" : ({ R: "רייז", F: "פולד", L: "לימפ", RF: "רייז או פולד" })[a];
    h += `<div class="cell ${cls}${wrong ? " wrong" : ""}" data-k="${k}" role="gridcell" tabindex="${k === focusKey ? 0 : -1}" aria-label="${k}: ${name}${wrong ? ", שגוי" : ""}">${k}</div>`;
  });
  const hadFocus = document.activeElement && document.activeElement.closest && document.activeElement.closest("#paintGrid");
  $("#buildGrid").innerHTML = h + "</div>";
  if (hadFocus) $(`#paintGrid [data-k="${focusKey}"]`).focus();
}
function paintAt(x, y) {
  const el = document.elementFromPoint(x, y), c = el && el.closest && el.closest("#paintGrid .cell");
  if (!c || paint[c.dataset.k] === brush) return;
  paint[c.dataset.k] = brush;
  c.className = "cell " + (S.buildMode === "vs" ? "v" + brush : brush);
}
$("#buildGrid").addEventListener("pointerdown", e => {
  if (!e.target.closest("#paintGrid")) return;
  if (showingAnswer || checked) { checked = false; showingAnswer = false; $("#buildResult").hidden = true; drawBuildGrid(); }
  painting = true; paintAt(e.clientX, e.clientY); e.preventDefault();
});
window.addEventListener("pointermove", e => { if (painting) paintAt(e.clientX, e.clientY); });
$("#buildGrid").addEventListener("keydown", e => {
  const c = e.target.closest && e.target.closest("#paintGrid .cell"); if (!c) return;
  const i = ALL_KEYS.indexOf(c.dataset.k), r = Math.floor(i / 13), col = i % 13;
  const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (move) {
    e.preventDefault();
    const nr = Math.min(12, Math.max(0, r + move[0])), nc = Math.min(12, Math.max(0, col + move[1]));
    c.tabIndex = -1; focusKey = ALL_KEYS[nr * 13 + nc];
    const n = $(`#paintGrid [data-k="${focusKey}"]`); n.tabIndex = 0; n.focus();
  } else if (e.key === " " || e.key === "Enter") {
    e.preventDefault(); focusKey = c.dataset.k;
    if (showingAnswer || checked) { checked = false; showingAnswer = false; $("#buildResult").hidden = true; }
    paint[focusKey] = brush; drawBuildGrid();
  }
});
$("#buildGrid").addEventListener("focusin", e => { const c = e.target.closest && e.target.closest("#paintGrid .cell"); if (c) focusKey = c.dataset.k; });
window.addEventListener("pointerup", () => painting = false);
window.addEventListener("pointercancel", () => painting = false);
$("#brushes").addEventListener("click", e => { const b = e.target.closest("[data-b]"); if (!b) return; brush = b.dataset.b; renderBuild(); });
$("#buildSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b || b.dataset.m === S.buildMode) return; S.buildMode = b.dataset.m; save(); resetPaint(); renderBuild(); });
$("#buildChips").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return;
  if (S.buildMode === "vs") S.buildVs = b.dataset.p; else S.buildPos = b.dataset.p; save(); resetPaint(); renderBuild(); });
$("#bClear").onclick = () => { resetPaint(); drawBuildGrid(); };
$("#bCheck").onclick = () => {
  let union = 0, right = 0, missing = 0, extra = 0, wrongAct = 0;
  ALL_KEYS.forEach(k => {
    const t = bTruth(k), p = paint[k], w = combosOf(k);
    if (p === "F" && (t === "F" || t.includes("F"))) return; // folding a fold or a borderline hand: neutral
    union += w;
    if (t.includes(p)) right += w;
    else if (p === "F") missing++; else if (t === "F") extra++; else wrongAct++;
  });
  const score = union ? Math.round(right / union * 100) : 0;
  checked = true; showingAnswer = false; drawBuildGrid();
  const id = bId(); S.buildBest[id] = Math.max(S.buildBest[id] || 0, score); save();
  $("#buildResult").className = "result " + (score >= 85 ? "good" : score >= 65 ? "close" : "bad");
  $("#bIcon").textContent = score >= 85 ? "✓" : score >= 65 ? "≈" : "✕";
  $("#bTitle").textContent = `${score}% נכון`;
  $("#bSub").textContent = `השיא שלך: ${S.buildBest[id]}%`;
  const parts = [];
  if (missing) parts.push(missing > 1 ? `חסרות ${missing} ידיים שצריך לשחק` : "חסרה יד אחת שצריך לשחק");
  if (extra) parts.push(extra > 1 ? `${extra} ידיים חלשות מדי לשחק` : "יד אחת חלשה מדי לשחק");
  if (wrongAct) parts.push(wrongAct > 1 ? `${wrongAct} ידיים עם פעולה שגויה` : "יד אחת עם פעולה שגויה");
  $("#bWhy").textContent = parts.length ? parts.join(", ") + ". תאים שגויים מסומנים בפסים." : "מושלם. כל הידיים נכונות.";
  $("#bAnswer").textContent = "להציג את התשובה הנכונה";
  $("#buildResult").hidden = false;
};
$("#bAnswer").onclick = () => {
  showingAnswer = !showingAnswer; drawBuildGrid();
  $("#bAnswer").textContent = showingAnswer ? "חזרה לריינג' שלי" : "להציג את התשובה הנכונה";
};

// ===== Progress =====
const pct = b => b.n ? Math.round(b.c / b.n * 100) : null;
function bars(entries) {
  return entries.map(([name, b]) => { const v = pct(b);
    return `<div class="bar"><span>${name}</span><div class="track"><div class="fill" style="width:${v || 0}%"></div></div><b>${v === null ? "–" : v + "%"}</b></div>`; }).join("");
}
function renderStats() {
  const st = S.stats;
  const tile = (n, b) => `<div class="tile"><span>${n}</span><b>${pct(b) === null ? "–" : pct(b) + "%"}</b><small>${b.n} בוצעו</small></div>`;
  $("#tiles").innerHTML = tile("אימון", st.pre) + tile("מי מנצח", st.eq) + tile("סיכויי קופה", st.odds) + tile("קול או פולד", st.dec)
    + `<div class="tile"><span>רצף יומי</span><b>${S.daily.streak}</b><small>שיא ${S.daily.best}</small></div>`;
  $("#pfBars").innerHTML = bars(PF_STACKS.map(x => [x + "bb", st.pf[x]]));
  $("#postStats").hidden = !HAS_POST;
  const postKeys = [...new Set(POST_LIST.flatMap(x => x.k.map(k => `${x.s}:${k}`)))].sort();
  $("#postBars").innerHTML = bars(postKeys.map(x => [postStatName(x), st.post[x] || { n: 0, c: 0 }]));
  const hs = st.handStreet || {};
  $("#handStats").hidden = !(st.hand && st.hand.n) && !(window.FH && FH.index);
  $("#handBars").innerHTML = bars([["פלופ", hs.flop], ["טרן", hs.turn], ["ריבר", hs.river]].map(([n, b]) => [n, b || { n: 0, c: 0 }]));
  const bb = Object.entries(S.buildBest);
  $("#buildBars").innerHTML = bb.length ? bb.map(([id, v]) => `<div class="bar"><span>${id.includes("_vs_") ? spotLabel(id) : id}</span><div class="track"><div class="fill" style="width:${v}%"></div></div><b>${v}%</b></div>`).join("")
    : `<p class="note" style="margin:0">עוד לא ניסית. אפשר להתחיל בלשונית הבנייה.</p>`;
  $("#posBars").innerHTML = bars(POSITIONS.map(p => [p, st.pos[p]]));
  $("#vsBars").innerHTML = bars(VS_SPOTS.map(x => [spotLabel(x.id), st.vs[x.id]]));
  const miss = Object.entries(st.miss).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $("#missList").innerHTML = miss.length ? miss.map(([k, n]) => {
    const [p, h] = k.split("|"), vs = p.includes("_vs_");
    if (p.startsWith("POST")) {
      const ci = p.indexOf(":"), fi = +p.slice(4, ci), path = p.slice(ci + 1), x = POST_LIST[fi];
      if (!x) return "";
      const f = POST[fi], node = f && f.n[path], fr = node && node.s[h];
      const best = fr ? ` <span>הכי טוב: ${actLabel(node.a[fr.indexOf(Math.max(...fr))], f, path, node.p)[0]}</span>` : "";
      return `<li><b dir="ltr">${comboCards(h).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join("")}</b> על <span dir="ltr">${x.b.replace(/(..)(?=.)/g, "$1 ")}</span>, ${(POST_SPOTS[x.s] || { name: x.s }).name}, ${KIND_NAME[nodeKind(path)]}${best}<em>${n}×</em></li>`;
    }
    if (p.startsWith("PF")) {
      const role = p.slice(2, 6), stk = +p.slice(6), ev = pfEV(role, stk, h);
      return `<li><b>${h}</b> ${stk}bb ${role === "push" ? "SB" : "BB"} <span>הכי טוב: ${Math.abs(ev) < PF_CLOSE ? "שניהם" : ev > 0 ? (role === "push" ? "אול-אין" : "קול") : "פולד"}</span><em>${n}×</em></li>`;
    }
    const best = vs ? vsAction(p, h).split("").map(x => ({ "3": reName(p), C: "קול", F: "פולד" })[x]).join(" או ") : ({ R: "רייז", M: "רייז או פולד", F: "פולד" })[actionOf(p, h)];
    return `<li><b>${h}</b> ${vs ? spotLabel(p) : "מ-" + p} <span>הכי טוב: ${best}</span><em>${n}×</em></li>`;
  }).join("") : `<li class="empty">אין טעויות עדיין. אפשר להתחיל בלשונית האימון.</li>`;
}
$("#resetBtn").onclick = () => { if (!confirm("לאפס את כל ההתקדמות?")) return; S.stats = freshStats(); save(); renderStats(); };

// ===== Routing, keys, theme =====
const VIEWS = ["train", "build", "math", "learn", "charts", "stats"];
function route() {
  const h = location.hash.slice(1).split("/")[0], v = VIEWS.includes(h) ? h : "train", tab = v === "charts" ? "learn" : v;
  document.querySelectorAll(".view").forEach(el => el.hidden = el.dataset.view !== v);
  document.querySelectorAll(".tabs a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + tab ? "page" : "false"));
  if (v === "learn" && window.LESSONS) renderLearn();
  if (v === "charts") renderCharts();
  if (v === "build") renderBuild();
  if (v === "math") renderMath();
  if (v === "stats") { renderStats(); renderOffline(); }
  try { window.scrollTo(0, 0); } catch (e) {}
}
window.addEventListener("hashchange", route);
// back on Train with the landing showing: redraw the path card (progress may have changed on Math or in a lesson)
window.addEventListener("hashchange", () => { if ((location.hash.slice(1) || "train").split("/")[0] === "train" && window.PATH_READY && trainView().classList.contains("picking")) renderPathCard(); });
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl/Cmd+F, +R, +C are browser shortcuts, not answers
  if ($("#gloss").open || $("#welcome").open || (location.hash.slice(1) || "train") !== "train") return;
  if (document.querySelector('.view[data-view="train"]').classList.contains("picking")) return;   // no answers on the picker
  const k = e.key.toLowerCase();
  if (!answered && spot && spot.hand) {
    if (hand && hand.ord && +k >= 1 && +k <= hand.ord.length) answer(String(hand.ord[+k - 1]));
  } else if (!answered && spot.post) {
    const ord = postOrder(POST[spot.flop].n[spot.path].a);
    if (+k >= 1 && +k <= ord.length) answer(String(ord[+k - 1]));
  } else if (!answered) {
    if (k === "f") answer("F");
    else if (k === "l" && !spot.vs && !spot.pf && limpsFrom(spot.pos)) answer("L");
    else if (spot.pf) { if (k === "a" || k === "c" || k === "r") answer("A"); }
    else if (k === "r") answer(spot.vs ? "3" : "R");
    else if (k === "c" && spot.vs) answer("C");
  } else if (e.key === " " || e.key === "Enter") {
    if (e.target.closest && e.target.closest("button, a, input, [tabindex]")) return; // let the focused control handle it
    e.preventDefault(); $("#nextBtn").onclick();
  }
});
$("#themeBtn").onclick = () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = S.theme = dark ? "light" : "dark";
  save();
};
if (S.theme) document.documentElement.dataset.theme = S.theme;

if (!HAS_POST) { if (S.mode === "post") S.mode = "rfi"; if (S.drill === "post") S.drill = "rfi"; }
renderGlossary(); resetPaint(); nextSpot(); newEquity(); newOdds(); newDecision(); route();
if (!S.welcomed) $("#welcome").showModal();

// Offline + "Add to Home Screen" when served over http(s) (#11). Opening the file directly still works, just without this.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
