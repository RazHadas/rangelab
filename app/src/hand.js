
// ===== Full hand (#12): play a whole hand, from before the flop to the river, against perfect play =====
// Before the flop you get any two cards; the decisions there use the preflop solve (RFI_FREQ, VS_FREQ) and the
// opponent answers by sampling the same charts. A line that reaches a solved flop goes on: flop and turn
// strategies are precomputed (solver/fullhand/pack.py -> fh/<SPOT>/<board>.json.gz, listed in fh/index.json);
// the river is solved live in a Web Worker (river/worker.js) from the ranges the flop and turn play left.
// The hand moves on by itself after each of your decisions; every decision is graded and explained at the end.
// var, not const/let: ui.js runs first and may ask for a hand before this part of the script has run
var FH = { index: null, cache: new Map(), worker: null, wid: 0, failed: "" };
var hand = null;
const cardStr = c => RANKS[c >> 2] + "shdc"[c & 3];
const handKey = c => { const [a, b] = comboCards(c); return a < b ? a + "," + b : b + "," + a; };
const RIVER_SIZES = [0.66], RIVER_ITERS = 150;
const STREET_NAME = { pre: "פריפלופ", flop: "פלופ", turn: "טרן", river: "ריבר" };
// what the seat label under a player shows; the keys stay English because the code tests them (/Raised|bet/, "Folded")
const ACT_HE = { Folded: "פולד", Limped: "לימפ", Raised: "רייז", Called: "קול", Checked: "צ'ק", "3-bet": "3-בט", "4-bet": "4-בט", "5-bet": "5-בט" };
// a row of cards always reads left to right
const cardsLtr = (list, sep = "") => `<span dir="ltr">${list.map(cardInline).join(sep)}</span>`;

// random numbers for dealing and for the opponent's choices; today's hand uses a fixed seed, so everyone
// who makes the same plays gets the same hand
let handRng = Math.random;
const hr = () => handRng();
function seededRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function fhInit() {
  fetch("fh/index.json").then(r => (r.ok ? r.json() : null)).then(ix => {
    if (!Array.isArray(ix) || !ix.length) throw new Error("no index");
    FH.index = ix;
    renderOffline();                                   // the "Play offline" list on the Progress tab gains the full-hand packs
    const spots = [...new Set(ix.map(x => x.s))].filter(s => !/_LR?$/.test(s));   // limped pots ride along with SB vs BB
    S.handSpots = (S.handSpots || []).filter(s => spots.includes(s));
    if (!S.handSpots.length) S.handSpots = spots.slice();
    if (document.querySelector('.view[data-view="train"]').classList.contains("picking")) renderPicker();
    if (S.mode === "hand" && !(spot && spot.daily)) { renderTop(); nextSpot(); }
  }).catch(() => {
    FH.failed = "ידיים מלאות לא זמינות כרגע.";
    if (S.mode === "hand") { S.mode = HAS_POST ? "post" : "rfi"; S.drill = ""; save(); showPicker(); }
  });
}

// the full-hand flops in the phone's data cache ("BTN_BB/Ks7h2d"), or null without caches
async function fhSaved() {
  try {
    if (!window.caches) return null;
    const c = await caches.open("rangelab-data"), out = new Set();
    for (const r of await c.keys()) { const m = /\/fh\/([^/]+)\/([^/]+)\.json\.gz$/.exec(r.url); if (m) out.add(m[1] + "/" + m[2]); }
    return out;
  } catch (e) { return null; }
}
// Full hands work offline: while online, keep a few flops of each spot on the phone (about 0.4 MB each), so a
// stage of 10 hands can be played with no connection. Once, quietly, after the first full hand starts.
let fhWarmed = false;
async function fhWarm() {
  if (fhWarmed || !window.caches || navigator.onLine === false || !FH.index || !/^http/.test(location.protocol)) return;
  fhWarmed = true;
  try {
    const saved = await fhSaved() || new Set(), c = await caches.open("rangelab-data");
    for (const sp of [...new Set(FH.index.map(x => x.s))]) {
      const list = FH.index.filter(x => x.s === sp), have = list.filter(x => saved.has(sp + "/" + x.b)).length;
      for (const x of list.filter(x => !saved.has(sp + "/" + x.b)).slice(0, Math.max(0, FH_WARM - have))) {
        const u = `fh/${x.s}/${x.b}.json.gz`, r = await fetch(u);
        if (r.ok) await c.put(new URL(u, location.href).href, r);
      }
    }
  } catch (e) {}
}
const FH_WARM = 4;
async function fhLoad(s, b) {
  const key = s + "/" + b;
  if (FH.cache.has(key)) return FH.cache.get(key);
  const r = await fetch(`fh/${s}/${b}.json.gz`);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const buf = new Uint8Array(await r.arrayBuffer());
  // stored gzipped; a server may already have unpacked it (Content-Encoding), so check the gzip magic bytes
  const text = buf[0] === 0x1f && buf[1] === 0x8b
    ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
    : new TextDecoder().decode(buf);
  const raw = JSON.parse(text), lists = raw.H.map(h => h.match(/..../g));
  const node = n => {
    const hands = lists[n.h], k = n.a.length, s = {}, e = n.e ? {} : null;
    hands.forEach((c, j) => {
      s[c] = n.s.slice(j * k, j * k + k);
      if (e) { const l = n.e.slice(j * k, j * k + k); e[c] = l[0] < 0 ? null : l.map(x => -x / 100); }
    });
    return { a: n.a, p: n.p, s, e };
  };
  const f = { b: raw.b, spot: raw.spot, pot: raw.pot, stack: raw.stack, R: raw.R, exploit: raw.exploit, n: {} };
  for (const p in raw.n) f.n[p] = node(raw.n[p]);
  f.turn = (line, card, path) => { const n = ((raw.t[line] || {})[card] || {})[path]; return n ? node(n) : null; };
  FH.cache.set(key, f);
  if (FH.cache.size > 4) FH.cache.delete(FH.cache.keys().next().value);
  return f;
}

// ---- before the flop ----
// Each line: who opens, the preflop chart ids along the way, and the solved flop spot each ending leads to.
const PRE_LINES = {
  BTN: { opener: "BTN", open: "BB_vs_BTN", re: "BTN_vs_BB_3B", re4: "BB_vs_BTN_4B", flat: "BTN_BB", three: "BTN_BB_3B" },
  CO:  { opener: "CO",  open: "BB_vs_CO",  re: "CO_vs_BB_3B",  re4: "BB_vs_CO_4B",  flat: "CO_BB",  three: "" },
  SB:  { opener: "SB",  open: "BB_vs_SB",  re: "SB_vs_BB_3B",  re4: "BB_vs_SB_4B",  flat: "SB_BB",  three: "",
         limp: "SB_BB_L", limpR: "SB_BB_LR" },   // the Small Blind limps; the Big Blind checks (L) or raises and is called (LR)
};
const lineOfSpot = s => Object.keys(PRE_LINES).find(k => [PRE_LINES[k].flat, PRE_LINES[k].three, PRE_LINES[k].limp, PRE_LINES[k].limpR].includes(s));
const hasFlops = s => !!s && FH.index.some(x => x.s === s);
const openTo = pos => (PRE_SOLVED && PRE_DATA.rfi[pos] && PRE_DATA.rfi[pos].open) || (pos === "SB" ? 3 : 2.5);
// how often perfect play takes each action with a hand: [raise, limp, fold] when opening, [raise, call, fold] otherwise
const openFreq = (pos, k) => RFI_FREQ[pos] ? RFI_FREQ[pos][k] : ({ R: [100, 0, 0], M: [50, 0, 50], F: [0, 0, 100] })[actionOf(pos, k)];
// after the Small Blind's limp (PREFLOP.limp, solver/preflop/to_app.py): BB [raise, check, 0],
// SB_vs_R the limper facing a raise and BB_vs_RR the Big Blind facing the re-raise, both [raise, call, fold]
const LIMP = () => (PRE_SOLVED && PRE_DATA.limp && PRE_DATA.limp.BB && PRE_DATA.limp.SB_vs_R) ? PRE_DATA.limp : null;
const limpFreq = (t, k) => (LIMP() && LIMP()[t] && LIMP()[t].hands[k]) || (t === "BB" ? [0, 100, 0] : [0, 0, 100]);
const limpTo = t => LIMP()[t].raiseTo;
function vsFreq(id, k) {
  if (!VS[id]) return null;
  if (VS_FREQ[id] && VS_FREQ[id][k]) return VS_FREQ[id][k];
  const a = vsAction(id, k);
  return ["3", "C", "F"].map(x => a.includes(x) ? Math.round(100 / a.length) : 0);
}
// the opponent's answer: pick an action in proportion to how much of its range takes it
function rangeAction(weight, freq) {
  const s = [0, 0, 0];
  for (const k of ALL_KEYS) { const w = combosOf(k) * weight(k); if (!w) continue; const f = freq(k); if (f) f.forEach((x, i) => s[i] += w * x); }
  const tot = s[0] + s[1] + s[2];
  if (!tot) return 2;
  let x = hr() * tot, i = 0;
  while (i < 2 && (x -= s[i]) > 0) i++;
  return i;
}

function handLoading(text) {
  $("#table").innerHTML = `<div class="oval"></div>`;
  $("#situation").textContent = text;
  $("#actionsWrap").hidden = true; $("#result").hidden = true; $("#tip").hidden = true; $("#reviewTag").hidden = true;
}
function handNew(opts = {}) {
  const daily = !!opts.daily;
  spot = { hand: true, daily }; answered = false; hand = null;
  if (!FH || !FH.index) { handLoading((FH && FH.failed) || "טוען ידיים מלאות…"); renderTop(); return; }
  handRng = daily ? seededRng(+dayStr().replace(/-/g, "") * 31 + 7) : Math.random;
  const spots = daily ? [...new Set(FH.index.map(x => x.s))] : S.handSpots;
  const lines = [...new Set(spots.map(lineOfSpot).filter(Boolean))].filter(k => hasFlops(PRE_LINES[k].flat) || hasFlops(PRE_LINES[k].three));
  const lk = lines.length ? lines[Math.floor(hr() * lines.length)] : "BTN", L = PRE_LINES[lk];
  const heroSeat = hr() < 0.5 ? L.opener : "BB", vilSeat = heroSeat === "BB" ? L.opener : "BB";
  const hc = []; while (hc.length < 2) { const c = Math.floor(hr() * 52); if (!hc.includes(c)) hc.push(c); }
  hand = { pre: true, daily, L, heroSeat, vilSeat, hc, key: comboKey(cardStr(hc[0]) + cardStr(hc[1])), used: new Set(hc),
    pc: { SB: 0.5, BB: 1 }, acted: {}, preLog: [], story: [], decisions: [], over: false, finished: false, mark: "" };
  spot = { hand: true, daily, key: hand.key, pos: heroSeat };
  const hi = SEATS.indexOf(heroSeat), oi = SEATS.indexOf(L.opener);
  SEATS.forEach((s, i) => { if (i < oi) hand.acted[s] = "Folded"; });
  if (heroSeat === L.opener) {
    hand.stage = "open";
    hand.preLog.push(hi === 0 ? `אתה הראשון לפעול, ב${seatWord(heroSeat)}.` : `כולם עשו פולד, ואתה ב${seatWord(heroSeat)}.`);
  } else if (L.limp && LIMP() && hasFlops(L.limp) && rangeAction(() => 1, k => { const f = openFreq(L.opener, k); return [f[0], f[1], 0]; }) === 1) {
    hand.pc[L.opener] = 1; hand.acted[L.opener] = "Limped";
    hand.stage = "vsLimp";
    hand.preLog.push(`אתה בביג בליינד. ה${seatWord(L.opener)} עשה לימפ (קול על 1bb).`);
  } else {
    hand.pc[L.opener] = openTo(L.opener); hand.acted[L.opener] = "Raised";
    SEATS.forEach((s, i) => { if (i > oi && s !== "BB") hand.acted[s] = "Folded"; });
    hand.stage = "vsOpen";
    hand.preLog.push(`אתה בביג בליינד. ה${seatWord(L.opener)} עשה רייז ל-${openTo(L.opener)}bb${L.opener === "SB" ? "" : " וכל השאר עשו פולד"}.`);
  }
  renderTop();
  preShow();
}
// the choices at the current preflop stage: [{ id, name, sub, color, f }] with f = how often perfect play does it
function preOptions() {
  const h = hand, L = h.L, k = h.key, opn = openTo(L.opener);
  if (h.stage === "open") {
    const f = openFreq(h.heroSeat, k);
    return [{ id: "F", name: "פולד", color: "--fold", f: f[2] }]
      .concat(limpsFrom(h.heroSeat) ? [{ id: "L", name: "לימפ", sub: "1bb", color: "--call", f: f[1] }] : [])
      .concat([{ id: "R", name: "רייז", sub: `ל-${opn}bb`, color: "--raise", f: f[0] }]);
  }
  if (h.stage === "vsLimp") {
    const f = limpFreq("BB", k);
    return [{ id: "K", name: "צ'ק", sub: "לראות פלופ", color: "--call", f: f[1] }, { id: "3", name: "רייז", sub: `ל-${limpTo("BB")}bb`, color: "--raise", f: f[0] }];
  }
  if (h.stage === "limpR" || h.stage === "limpRR") {
    const t = h.stage === "limpR" ? "SB_vs_R" : "BB_vs_RR", f = limpFreq(t, k), facing = LIMP()[t].facing;
    return [{ id: "F", name: "פולד", color: "--fold", f: f[2] },
      { id: "C", name: "קול", sub: `עוד ${+(facing - h.pc[h.heroSeat]).toFixed(2)}bb`, color: "--call", f: f[1] },
      { id: "3", name: "רייז", sub: `ל-${limpTo(t)}bb`, color: "--raise", f: f[0] }];
  }
  const id = h.stage === "vsOpen" ? L.open : h.stage === "vs3" ? L.re : L.re4, f = vsFreq(id, k), sp = VS[id];
  const mine = h.pc[h.heroSeat], facing = h.stage === "vsOpen" ? opn : sp.facing;
  const up = h.stage === "vsOpen" ? "3-בט" : h.stage === "vs3" ? "4-בט" : "5-בט";
  const raiseTo = h.stage === "vsOpen" ? sp.threeTo : sp.threeTo;
  return [{ id: "F", name: "פולד", color: "--fold", f: f[2] },
    { id: "C", name: "קול", sub: `עוד ${+(facing - mine).toFixed(2)}bb`, color: "--call", f: f[1] },
    { id: "3", name: raiseTo >= 99 ? "אול-אין" : up, sub: `ל-${raiseTo}bb`, color: "--raise", f: f[0] }];
}
function preShow() {
  const h = hand, opts = preOptions();
  h.opts = opts; h.ord = opts.map((_, i) => i); h.node = null; answered = false;
  $("#table").innerHTML = handPreTableHTML();
  $("#tip").innerHTML = handStoryHTML(); $("#tip").hidden = false; $("#reviewTag").hidden = true;
  setSituation("לפני הפלופ. התור שלך.");
  $("#actions").className = "actions" + (opts.length === 3 ? " three" : "");
  $("#actions").innerHTML = opts.map((o, i) => {
    const cls = o.color === "--fold" ? "fold" : o.color === "--call" ? "call" : "raise";
    return `<button class="act ${cls}" data-a="${i}">${o.name}${o.sub ? `<small>${o.sub}</small>` : ""}</button>`;
  }).join("");
  $("#keysHint").textContent = "מקשים: " + opts.map((o, i) => `${i + 1} ${o.name}`).join(", ");
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
}
function preWhy(o, opts) {
  const h = hand, top = opts.reduce((a, b) => (b.f > a.f ? b : a)), mix = opts.filter(x => x.f >= PRE_MIX);
  const k = h.key, where = `מ${seatWord(h.heroSeat)}`;
  if (h.stage === "open") {
    const st = rangeStats(h.heroSeat), pct = Math.round(st.pct);
    if (mix.length > 1) return `היד ${k} על הגבול ${where}: משחק מושלם מערבב ${mix.map(x => `${x.name} ${x.f}%`).join(" ו")}. משם עושים רייז בערך ב-${pct}% מהידיים.`;
    return top.id === "R" ? `${where} משחק מושלם עושה רייז בערך ב-${pct}% מהידיים, והיד ${k} אחת מהן.`
      : top.id === "L" ? `היד ${k} היא לימפ ${where}: היא רוצה פלופ זול מול הביג בליינד.`
      : `${where} משחק מושלם עושה רייז רק בערך ב-${pct}% מהידיים, והיד ${k} לא חזקה מספיק כדי להיות אחת מהן.`;
  }
  if (h.stage === "vsLimp" && mix.length < 2 && top.id === "K") return `היד ${k} לא חזקה מספיק לרייז אחרי הלימפ: משחק מושלם עושה צ'ק ורואה פלופ בחינם.`;
  const what = h.stage === "vsLimp" ? "אחרי הלימפ של הסמול בליינד" : h.stage === "limpR" ? "מול הרייז של הביג בליינד אחרי הלימפ שלך"
    : h.stage === "limpRR" ? "מול הרי-רייז של הסמול בליינד" : h.stage === "vsOpen" ? `מול הרייז של ה${seatWord(h.L.opener)}` : h.stage === "vs3" ? "מול ה-3-בט" : "מול ה-4-בט";
  if (mix.length > 1) return `היד ${k} על הגבול ${what}: משחק מושלם מערבב ${mix.map(x => `${x.name} ${x.f}%`).join(" ו")}.`;
  return top.id === "F" ? `היד ${k} חלשה מדי כדי להמשיך ${what}.`
    : top.id === "C" ? `היד ${k} מספיק טובה כדי להמשיך ${what}, אבל לא כדי לעשות רייז שוב: משחק מושלם עושה קול.`
    : `היד ${k} חזקה מספיק כדי לעשות רייז שוב ${what}: משחק מושלם עושה ${top.name}.`;
}
function preAnswer(i) {
  const h = hand, opts = h.opts, o = opts[i], f = opts.map(x => x.f), top = opts.reduce((a, b) => (b.f > a.f ? b : a));
  const grade = o.f >= PRE_MIX || o.f === top.f ? "good" : "bad";
  const mix = opts.filter(x => x.f >= PRE_MIX);
  record({ street: "pre", play: o.name, grade, rows: opts.map(x => [x.name, x.f, x.color]), chosen: i, top: `${top.name} (${top.f}%)`,
    best: top.name, facts: mix.length > 1 ? `<b>מעורב:</b> ${mix.map(x => `${x.name} ${x.f}%`).join(" / ")}` : "",
    line: preWhy(o, opts), why: "", loss: null });
  const L = h.L, hero = h.heroSeat, vil = h.vilSeat;
  const fold = () => { h.acted[hero] = "Folded"; h.preLog.push("עשית פולד."); preEnd("fold"); };
  if (o.id === "F") return fold();
  if (h.stage === "open") {
    if (o.id === "L") {
      h.pc[hero] = 1; h.acted[hero] = "Limped"; h.preLog.push("עשית לימפ.");
      SEATS.forEach(s => { if (!h.acted[s] && s !== hero && s !== "BB") h.acted[s] = "Folded"; });
      if (!L.limp || !LIMP() || !hasFlops(L.limp)) return preEnd("nodata", "קופות עם לימפ עדיין לא בנתוני היד.");
      if (rangeAction(() => 1, k => limpFreq("BB", k)) === 1) { h.acted.BB = "Checked"; h.preLog.push("הביג בליינד עשה צ'ק."); return goFlop(L.limp); }
      h.pc.BB = limpTo("BB"); h.acted.BB = "Raised"; h.preLog.push(`הביג בליינד עשה רייז ל-${limpTo("BB")}bb.`);
      h.stage = "limpR"; return preShow();
    }
    h.pc[hero] = openTo(hero); h.acted[hero] = "Raised"; h.preLog.push(`עשית רייז ל-${openTo(hero)}bb.`);
    SEATS.forEach(s => { if (!h.acted[s] && s !== hero && s !== "BB") h.acted[s] = "Folded"; });
    const a = rangeAction(() => 1, k => vsFreq(L.open, k));
    if (a === 2) { h.acted.BB = "Folded"; h.preLog.push("הביג בליינד עשה פולד."); return preEnd("won"); }
    if (a === 1) { h.pc.BB = openTo(hero); h.acted.BB = "Called"; h.preLog.push("הביג בליינד עשה קול."); return goFlop(L.flat); }
    if (!VS[L.re]) { h.pc.BB = VS[L.open].threeTo; h.acted.BB = "3-bet"; h.preLog.push(`הביג בליינד עשה 3-בט ל-${VS[L.open].threeTo}bb.`); return preEnd("nodata", "עדיין אין טבלה למצב של מול ה-3-בט הזה."); }
    h.pc.BB = VS[L.re].facing; h.acted.BB = "3-bet"; h.preLog.push(`הביג בליינד עשה 3-בט ל-${VS[L.re].facing}bb.`);
    h.stage = "vs3"; return preShow();
  }
  if (h.stage === "vsOpen") {
    if (o.id === "C") { h.pc.BB = openTo(vil); h.acted.BB = "Called"; h.preLog.push("עשית קול."); return goFlop(L.flat); }
    const to = VS[L.open].threeTo; h.pc.BB = to; h.acted.BB = "3-bet"; h.preLog.push(`עשית 3-בט ל-${to}bb.`);
    if (!VS[L.re]) return preEnd("nodata", "עדיין אין כאן טבלה לפותח שעומד מול 3-בט.");
    const a = rangeAction(k => openFreq(vil, k)[0] / 100, k => vsFreq(L.re, k));
    if (a === 2) { h.acted[vil] = "Folded"; h.preLog.push(`ה${seatWord(vil)} עשה פולד.`); return preEnd("won"); }
    if (a === 1) {
      h.pc[vil] = to; h.acted[vil] = "Called"; h.preLog.push(`ה${seatWord(vil)} עשה קול.`);
      return hasFlops(L.three) ? goFlop(L.three) : preEnd("nodata", `קופות 3-בט מול ה${seatWord(vil)} עדיין לא בנתוני היד.`);
    }
    const four = VS[L.re].threeTo; h.pc[vil] = four; h.acted[vil] = "4-bet"; h.preLog.push(`ה${seatWord(vil)} עשה 4-בט ל-${four}bb.`);
    if (!VS[L.re4]) return preEnd("nodata", "קופות 4-בט עדיין לא בנתוני היד.");
    h.stage = "vs4"; return preShow();
  }
  if (h.stage === "vsLimp") {                           // you are the Big Blind, the Small Blind limped
    if (o.id === "K") { h.acted.BB = "Checked"; h.preLog.push("עשית צ'ק."); return goFlop(L.limp); }
    h.pc.BB = limpTo("BB"); h.acted.BB = "Raised"; h.preLog.push(`עשית רייז ל-${limpTo("BB")}bb.`);
    const a = rangeAction(k => openFreq(vil, k)[1] / 100, k => limpFreq("SB_vs_R", k));
    if (a === 2) { h.acted[vil] = "Folded"; h.preLog.push(`ה${seatWord(vil)} עשה פולד.`); return preEnd("won"); }
    if (a === 1) { h.pc[vil] = LIMP().SB_vs_R.facing; h.acted[vil] = "Called"; h.preLog.push(`ה${seatWord(vil)} עשה קול.`); return limpRaisedFlop(); }
    h.pc[vil] = limpTo("SB_vs_R"); h.acted[vil] = "Raised"; h.preLog.push(`ה${seatWord(vil)} עשה רי-רייז ל-${limpTo("SB_vs_R")}bb.`);
    h.stage = "limpRR"; return preShow();
  }
  if (h.stage === "limpR") {                            // you limped from the Small Blind and the Big Blind raised
    if (o.id === "C") { h.pc[hero] = LIMP().SB_vs_R.facing; h.acted[hero] = "Called"; h.preLog.push("עשית קול."); return limpRaisedFlop(); }
    h.pc[hero] = limpTo("SB_vs_R"); h.acted[hero] = "Raised"; h.preLog.push(`עשית רי-רייז ל-${limpTo("SB_vs_R")}bb.`);
    const a = rangeAction(k => limpFreq("BB", k)[0] / 100, k => limpFreq("BB_vs_RR", k));
    if (a === 2) { h.acted.BB = "Folded"; h.preLog.push("הביג בליינד עשה פולד."); return preEnd("won"); }
    if (a === 1) { h.pc.BB = LIMP().BB_vs_RR.facing; h.acted.BB = "Called"; h.preLog.push("הביג בליינד עשה קול."); }
    else { h.pc.BB = limpTo("BB_vs_RR"); h.acted.BB = "Raised"; h.preLog.push(`הביג בליינד עשה רייז שוב, ל-${limpTo("BB_vs_RR")}bb.`); }
    return preEnd("nodata", "קופות עם רי-רייז אחרי לימפ עדיין לא בנתוני היד.");
  }
  if (h.stage === "limpRR") {                           // you raised the limp and the Small Blind re-raised
    h.acted[hero] = o.id === "C" ? "Called" : "Raised";
    h.preLog.push(o.id === "C" ? "עשית קול." : `עשית רייז שוב, ל-${limpTo("BB_vs_RR")}bb.`);
    return preEnd("nodata", "קופות עם רי-רייז אחרי לימפ עדיין לא בנתוני היד.");
  }
  if (h.stage === "vs3") {
    if (o.id === "C") {
      h.pc[hero] = VS[L.re].facing; h.acted[hero] = "Called"; h.preLog.push("עשית קול.");
      return hasFlops(L.three) ? goFlop(L.three) : preEnd("nodata", `קופות 3-בט מ${seatWord(hero)} עדיין לא בנתוני היד.`);
    }
    h.pc[hero] = VS[L.re].threeTo; h.acted[hero] = "4-bet"; h.preLog.push(`עשית 4-בט ל-${VS[L.re].threeTo}bb.`);
    return preEnd("nodata", "קופות 4-בט עדיין לא בנתוני היד.");
  }
  // facing a 4-bet
  h.preLog.push(o.id === "C" ? "עשית קול." : `עלית ל-${VS[L.re4].threeTo}bb.`);
  h.acted[hero] = o.id === "C" ? "Called" : "5-bet";
  return preEnd("nodata", "קופות 4-בט עדיין לא בנתוני היד.");
}
const limpRaisedFlop = () => hasFlops(hand.L.limpR) ? goFlop(hand.L.limpR) : preEnd("nodata", "קופות שבהן הביג בליינד עושה רייז אחרי לימפ עדיין לא בנתוני היד.");
function preEnd(how, note) {
  const h = hand; h.preResult = how; h.preNote = note || ""; h.over = true;
  handEnd();
}
// a line reached a solved flop: pick a board that fits the cards, deal the opponent a hand from its range there
async function goFlop(s) {
  const h = hand, me = h;
  handLoading("מחלקים את הפלופ…");
  $("#table").innerHTML = handPreTableHTML();
  const fits = FH.index.filter(x => x.s === s && !boardCards(x.b).some(c => h.used.has(c)));
  // offline: only the flops already on the phone (played before, or saved on the Progress tab)
  const saved = await fhSaved();
  const boards = navigator.onLine === false && saved ? fits.filter(x => saved.has(x.s + "/" + x.b)) : fits;
  let f = null;
  for (let tries = 0; tries < 3 && !f && boards.length; tries++) {
    const pick = boards[Math.floor(hr() * boards.length)];
    try { f = await fhLoad(pick.s, pick.b); } catch (e) { f = null; }
  }
  if (!f && saved) for (const x of fits.filter(x => saved.has(x.s + "/" + x.b))) {   // the connection dropped: a saved flop
    try { f = await fhLoad(x.s, x.b); break; } catch (e) { f = null; }
  }
  if (hand !== me || !spot || !spot.hand) return;      // you moved on while it loaded
  if (!f) { h.broken = true; return preEnd("nodata", "לא הצלחנו לטעון את נתוני הפלופ. בדקו את החיבור ונסו שוב."); }
  setTimeout(fhWarm, 3000);
  const rangeOf = p => { const nd = Object.values(f.n).find(n => n.p === p); return nd ? Object.keys(nd.s) : []; };
  const W = [0, 1].map(p => Object.fromEntries(rangeOf(p).map(c => [c, f.R && f.R[p][comboKey(c)] !== undefined ? f.R[p][comboKey(c)] : 1])));
  const m = spotMeta(f), hero = m.ip === h.heroSeat ? 0 : 1, board = boardCards(f.b);
  board.forEach(c => h.used.add(c));
  const mine = [cardStr(h.hc[0]) + cardStr(h.hc[1]), cardStr(h.hc[1]) + cardStr(h.hc[0])].find(c => W[hero][c] > 0);
  if (!mine) return preEnd("nodata", `משחק מושלם אף פעם לא מגיע לפלופ הזה עם ${h.key} בדרך הזו, ולכן אין נתוני פלופ ליד הזו.`);
  let tot = 0; const list = [];
  for (const c in W[1 - hero]) { if (W[1 - hero][c] <= 0 || comboCards(c).some(x => h.used.has(x))) continue; tot += W[1 - hero][c]; list.push([c, tot]); }
  if (!list.length) return preEnd("nodata", "בפלופ הזה לא נשארו ליריב ידיים אפשריות.");
  const x = hr() * tot, vil = (list.find(l => l[1] >= x) || list[0])[0];
  comboCards(vil).forEach(c => h.used.add(c));
  const combos = []; combos[hero] = mine; combos[1 - hero] = vil;
  Object.assign(h, { pre: false, f, hero, combos, W, board, street: "flop", path: "", tok: "", line: null, turnCard: null,
    streetPot: f.pot, streetStack: f.stack, riv: null, solving: false });
  handAdvance();
}

// ---- walking the tree after the flop ----
const handCtx = () => ({ pot: hand.streetPot, stack: hand.streetStack, spot: hand.f.spot });
function riverNode() {
  const h = hand, key = h.tok || "root";
  for (let pl = 0; pl < 2; pl++) {                      // solver player 0 acts first = out of position (our p 1)
    const prof = h.riv.players[pl].profile[key];
    if (!prof) continue;
    const p = pl === 0 ? 1 : 0, c = streetCommits(h.path), toCall = Math.max(0, c[1 - p] - c[p]);
    const a = prof.actions.map(t => t === "f" ? "FOLD" : t === "c" ? (toCall > 0 ? "CALL" : "CHECK")
      : t[0] === "b" ? `BET ${+(+t.slice(1) / 100).toFixed(1)}` : `RAISE ${+(c[1 - p] + +t.slice(1) / 100).toFixed(1)}`);
    const s = {};
    h.riv.players[pl].hands.forEach((hs, i) => { s[handKey(hs)] = prof.strategy[i].map(x => Math.round(x * 100)); });
    return { a, p, s, tokens: prof.actions, river: true };
  }
  return null;
}
function curNode() {
  const h = hand;
  if (h.street === "flop") return h.f.n[h.path] || null;
  if (h.street === "turn") return h.f.turn(h.line, h.turnCard, h.path);
  return riverNode();
}
const stratOf = (node, combo) => node.river ? node.s[handKey(combo)] : node.s[combo];
function handAdvance() {
  const h = hand;
  for (let guard = 0; guard < 30; guard++) {
    if (h.over) { handEnd(); return; }
    if (h.street === "river" && !h.riv) { solveRiver(); return; }
    const node = curNode();
    if (!node) {
      // single-action nodes are not stored: the only one is the out-of-position player's forced check
      if (h.path === "" && h.street !== "river") { handApply(1, "CHECK", null, 0); continue; }
      h.over = true; h.broken = true; continue;
    }
    const fr = stratOf(node, h.combos[node.p]);
    if (!fr) { h.over = true; h.broken = true; continue; }
    if (node.p === h.hero) { handShowDecision(node); return; }
    let x = hr() * fr.reduce((a, b) => a + b, 0), ai = 0;
    while (ai < fr.length - 1 && (x -= fr[ai]) > 0) ai++;
    handApply(node.p, node.a[ai], node, ai);
  }
}
function dealCard() {
  const h = hand; let c;
  do c = Math.floor(hr() * 52); while (h.used.has(c));
  h.used.add(c); h.board.push(c); return c;
}
function handApply(p, a, node, ai) {
  const h = hand, w0 = a.split(" ")[0], prev = h.path;
  if (node) {                                           // narrow the actor's range by what this action says
    // a play perfect play never makes with any hand says nothing about the range: keep it as it was
    // (otherwise the range is empty and the river can't be solved)
    const w = h.W[p], nw = {};
    let any = false;
    for (const c in w) { const fr = stratOf(node, c); nw[c] = fr ? w[c] * fr[ai] / 100 : 0; if (nw[c] > 0) any = true; }
    if (any) Object.assign(w, nw);
  }
  h.path = prev ? prev + "/" + a : a;
  if (node && node.river) h.tok = h.tok ? h.tok + "/" + node.tokens[ai] : node.tokens[ai];
  if (w0 === "FOLD") { h.over = true; h.winner = 1 - p; h.foldBy = p; return; }
  if (w0 === "CALL" || (w0 === "CHECK" && prev !== "")) handEndStreet();
}
function streetStory(h) {
  const m = spotMeta(h.f), seats = [m.ip, m.oop], out = []; let actor = 1;
  for (const a of pathActs(h.path)) {
    const w = a.split(" ")[0], you = actor === h.hero, who = you ? "" : `ה${seatWord(seats[actor])} `, did = you ? "עשית" : "עשה";
    out.push(w === "CHECK" ? `${who}${did} צ'ק` : w === "BET" ? `${who}${did} בט של ${amtOf(a)}bb` : w === "RAISE" ? `${who}${did} רייז ל-${amtOf(a)}bb`
      : w === "CALL" ? `${who}${did} קול` : `${who}${did} פולד`);
    actor = 1 - actor;
  }
  return out.join(", ");
}
function handEndStreet() {
  const h = hand, c = streetCommits(h.path);
  h.story.push(`<b>${STREET_NAME[h.street]}</b> ${cardsLtr(streetCards(h))}: ${streetStory(h)}.`);
  h.streetPot += c[0] + c[1]; h.streetStack -= Math.max(c[0], c[1]);
  if (h.street === "flop") { h.line = h.path; h.turnCard = cardStr(dealCard()); h.street = "turn"; }
  else if (h.street === "turn") { dealCard(); h.street = "river"; h.riv = null; }
  else { h.over = true; h.showdown = true; }
  h.path = ""; h.tok = "";
  if (!h.over && h.streetStack <= 0.01) {               // all in: run out the board
    while (h.board.length < 5) dealCard();
    h.over = true; h.showdown = true;
  }
}
const streetCards = h => h.street === "flop" ? h.board.slice(0, 3) : h.street === "turn" ? h.board.slice(3, 4) : h.board.slice(4, 5);
const cardInline = c => `<span class="ci ${SUIT_CLS[c & 3]}">${RANKS[c >> 2] === "T" ? "10" : RANKS[c >> 2]}${SUIT_CH[c & 3]}</span>`;

// ---- the river, solved in the browser ----
function solveRiver() {
  const h = hand;
  h.solving = true;
  handRender();
  setSituation("הריבר חולק. מחשבים משחק מושלם…");
  $("#actionsWrap").hidden = true; $("#result").hidden = true;
  const blocked = new Set(h.board);
  const players = [1, 0].map(p => {                     // solver order: out of position first
    const w = h.W[p], keep = [];
    let max = 0;
    for (const c in w) if (!comboCards(c).some(x => blocked.has(x))) { keep.push(c); max = Math.max(max, w[c]); }
    const hands = [], weights = [];
    for (const c of keep) {
      let x = w[c];
      if (c === h.combos[p]) x = Math.max(x, max * 0.001); // your cards stay in, even after a play the solver never makes
      if (x < max * 0.002 && c !== h.combos[p]) continue;
      hands.push(c); weights.push(+x.toPrecision(4));
    }
    return { hands, weights };
  });
  const config = { board: h.board.map(cardStr), pot: Math.round(h.streetPot * 100), stack: Math.round(h.streetStack * 100),
    bet_sizes: RIVER_SIZES, include_all_in: true, max_raises: 2, players };
  if (!FH.worker) FH.worker = new Worker("river/worker.js", { type: "module" });
  const id = ++FH.wid, me = h;
  FH.worker.onmessage = e => {
    if (e.data.id !== FH.wid || hand !== me || !spot || !spot.hand) return;
    h.solving = false;
    if (e.data.error) { h.over = true; h.broken = true; h.riverError = e.data.error; handAdvance(); return; }
    h.riv = e.data; h.riverMs = e.data.ms;
    handAdvance();
  };
  FH.worker.postMessage({ id, config, iters: RIVER_ITERS });
}

// ---- why: your chance to win against the hands the opponent can still have ----
function equityVsRange(hc, board, w, n = 500) {
  const dead = new Set([...hc, ...board]), list = []; let tot = 0;
  for (const c in w) { if (!(w[c] > 0)) continue; const cc = comboCards(c); if (cc.some(x => dead.has(x))) continue; tot += w[c]; list.push([cc, tot]); }
  if (!list.length) return null;
  let win = 0;
  for (let it = 0; it < n; it++) {
    const x = Math.random() * tot; let lo = 0, hi = list.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid][1] >= x) hi = mid; else lo = mid + 1; }
    const vc = list[lo][0], b = board.slice(), used = new Set([...dead, ...vc]);
    while (b.length < 5) { const c = Math.floor(Math.random() * 52); if (!used.has(c)) { used.add(c); b.push(c); } }
    const a = eval7([...hc, ...b]), v = eval7([...vc, ...b]);
    win += a > v ? 1 : a === v ? 0.5 : 0;
  }
  return Math.round(win / n * 100);
}
// the explanation in parts: facts (hand, what a call needs, how often you win), line (one sentence on the best
// play), yours (what was wrong with your play, when it was) and full (the longer reasoning, behind "Why")
function postWhy(node, fr, top, ctx, mine) {
  const full = postWhyFull(node, fr, top, ctx), h = hand, river = h.street === "river";
  const words = full.words, eq = full.eq, w = node.a[top].split(" ")[0], u = node.a[mine].split(" ")[0];
  const c = streetCommits(h.path), call = Math.max(0, c[1 - node.p] - c[node.p]), pot = h.streetPot + c[0] + c[1];
  const need = call > 0 ? Math.round(call / (pot + call) * 100) : null, draw = /draw|דרו|אופן-אנדד|גאטשוט/.test(words) && !river;
  const out = { facts: `<b>${words[0].toUpperCase() + words.slice(1)}</b>`, line: "", yours: "", full: full.text };
  if (eq === null) return out;
  out.facts += need !== null ? ` · צריך <b>${need}%</b>, הסיכוי שלך <b>${eq}%</b>` : ` · הסיכוי שלך <b>${eq}%</b>`;
  const bet = x => x === "BET" || x === "RAISE";
  out.line = need !== null
    ? (w === "FOLD" ? (eq < need ? "לא מספיק לקול." : river ? "קרוב, ומשחק מושלם עושה פולד." : "קרוב: יהיו עוד הימורים בהמשך, והיד הזו מפסידה את הקופות הגדולות.")
      : w === "CALL" ? (eq >= need ? "מספיק לקול." : river ? "קרוב, ומשחק מושלם עושה קול." : "הקלפים הבאים יכולים לשפר את היד ולהרוויח יותר בהמשך.")
      : eq >= 60 ? "היד מובילה: רייז בשביל ערך." : "רייז כבלוף: ידיים טובות יותר יעשו פולד.")
    : (bet(w) ? (eq >= 60 ? "היד מובילה: בט כדי שידיים חלשות יותר ישלמו." : draw ? "בט עם הדרו: אפשר לנצח עכשיו, או לקלוע אם יש קול." : eq >= 35 ? "ידיים חלשות יותר יעשו קול על בט, וחלק מהידיים הטובות יותר יעשו פולד." : "בלוף: רוצים שידיים טובות יותר יעשו פולד.")
      : eq >= 65 ? "יד חזקה, אבל צ'ק משאיר בקופה ידיים חלשות יותר." : eq >= 35 ? "צ'ק כדי לשמור על קופה קטנה: על בט משלמות בעיקר ידיים טובות יותר." : "יד חלשה, ובט כמעט לא יגרום לידיים טובות יותר לעשות פולד.");
  if (u !== w && !(bet(u) && bet(w))) {
    const y = u === "FOLD" ? (need !== null && eq >= need ? `פולד מוותר על קופה שמנצחים בה ב-${eq}% מהמקרים.` : "")
      : u === "CALL" ? (need !== null && eq < need ? `קול עולה ${need}% בשביל סיכוי של ${eq}%.` : "קול בסדר לפי הסיכויים, אבל רייז מרוויח יותר.")
      : bet(u) ? (eq >= 60 ? "בט כאן גורם לידיים חלשות יותר לעשות פולד." : eq < 35 ? "ידיים טובות יותר עושות קול, וידיים חלשות יותר עושות פולד." : "עושות עליו קול בעיקר ידיים טובות יותר.")
      : bet(w) ? (eq >= 60 ? "צ'ק נותן לידיים חלשות יותר לראות קלף בחינם." : "צ'ק מוותר על קופה שבט לרוב מנצח.") : "";
    if (y) out.yours = `<em>המהלך שלך:</em> ${y}`;
  }
  return out;
}
// why perfect play does what it does, from your hand, your chance to win against their range, and the price
// (shared by full hands and the After the flop drill)
function whyFromEq({ words, eq, w, call, pot, river }) {
  const draw = /draw/.test(words) && !river;
  const vs = call > 0 ? "מול הידיים שמהמרות ככה" : "מול הידיים שיכולות להיות ליריב כאן";
  const win = eq === null ? "" : `הסיכוי שלך לנצח הוא כ-${eq}% ${vs}`, Win = win;
  let r = `יש לך ${words}. `;
  if (eq === null) return { text: r, words, eq };
  // "you win X%" is the chance if all the cards came out now with no more betting; before the river,
  // the bets still to come explain why perfect play sometimes folds a hand that wins often enough, or calls one that doesn't
  if (call > 0) {
    const need = Math.round(call / (pot + call) * 100);
    r += w === "FOLD"
      ? (eq < need ? `קול צריך ${need}% כדי להשתלם, ו${win}. פולד.`
        : river ? `קול צריך ${need}% כדי להשתלם, ו${win}: זה קרוב, ומשחק מושלם עושה פולד.`
        : `${Win}, אם לא נכנסים עוד צ'יפים, וזה מעל ${need}% שקול צריך. אבל יהיו עוד הימורים בקלפים הבאים, והיד הזו מפסידה את רוב הקופות הגדולות: משחק מושלם עושה פולד.`)
      : w === "CALL"
      ? (eq >= need ? `קול צריך ${need}% כדי להשתלם, ו${win}. קול.`
        : river ? `קול צריך ${need}% כדי להשתלם, ו${win}: זה קרוב, ומשחק מושלם עושה קול.`
        : `${Win} כרגע, פחות מ-${need}% שקול צריך, אבל הקלפים הבאים יכולים לשפר את היד ולהרוויח יותר בהמשך: משחק מושלם עושה קול.`)
      : eq >= 60 ? `${Win}: רייז כדי להכניס יותר צ'יפים כל עוד מובילים.`
      : `רייז כאן עובד כבלוף: ${win} אם יש קול, אבל הוא גורם לידיים טובות יותר לעשות פולד${draw ? ", והדרו עדיין יכול לקלוע" : ""}.`;
  } else {
    r += w === "BET" || w === "RAISE"
      ? (eq >= 60 ? `${Win}: בט כדי שידיים חלשות יותר ישלמו.`
        : draw ? `בט עם הדרו: אפשר לנצח בקופה עכשיו, ועדיין לקלוע אם יש קול (${win}).`
        : eq >= 35 ? `יד בינונית (${win}): על בט יעשו קול חלק מהידיים החלשות יותר, וחלק מהידיים הטובות יותר יעשו פולד.`
        : `בט כאן עובד כבלוף: ${win} אם מגיעים לשואודאון, ולכן רוצים שידיים טובות יותר יעשו פולד.`)
      : eq >= 65 ? `יד חזקה (${win}), אבל משחק מושלם עושה כאן צ'ק כדי להשאיר בקופה ידיים חלשות יותר.`
      : eq >= 35 ? `יד בינונית (${win}): צ'ק כדי לשמור על קופה קטנה. על בט עושות קול בעיקר ידיים טובות יותר.`
      : `יד חלשה (${win}), ובט כמעט לא יגרום לידיים טובות יותר לעשות פולד: צ'ק.`;
  }
  return { text: r, words, eq };
}
function postWhyFull(node, fr, top, ctx) {
  const h = hand, hc = comboCards(h.combos[h.hero]), river = h.street === "river";
  // on the river there is nothing left to draw to
  const words = river ? (describeHand(hc, h.board, true)
    || `קלף גבוה ${RANK_NAME[RANKS[Math.max(...hc.map(x => x >> 2))]]}, עדיין כלום`) : describeHand(hc, h.board);
  const eq = equityVsRange(hc, h.board, h.W[1 - h.hero]), w = node.a[top].split(" ")[0];
  const c = streetCommits(h.path), call = Math.max(0, c[1 - node.p] - c[node.p]), pot = h.streetPot + c[0] + c[1];
  return whyFromEq({ words, eq, w, call, pot, river });
}

// ---- screen ----
function setSituation(text) {
  const h = hand;
  $("#situation").innerHTML = (h && h.mark ? h.mark : "") + text;
}
function handPreTableHTML() {
  const h = hand, hi = SEATS.indexOf(h.heroSeat);
  let html = `<div class="oval"></div>`, pot = 0;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6], isHero = s === h.heroSeat, lab = h.acted[s] || "", bet = h.pc[s] || 0;
    const aggr = /Raised|bet/.test(lab), folded = lab === "Folded";
    const state = isHero ? "hero" : folded ? "folded" : aggr ? "opener" : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${+(100 - bet).toFixed(2)}bb</small></div><span class="st">${isHero ? "אתה" : ACT_HE[lab] || lab}</span></div>`;
    if (bet) { pot += bet; const p = chipPos(slot); html += `<div class="bet ${aggr ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${bet}</div>`; }
    if (s === "BTN") html += dealerHTML(slot);
  });
  html += `<div class="pot">קופה<b>${+pot.toFixed(2)}bb</b></div>`;
  html += `<div class="herocards" dir="ltr">${h.hc.map(cardHTML).join("")}</div>`;
  return html;
}
function handTableHTML() {
  const h = hand, f = h.f, m = spotMeta(f), hi = SEATS.indexOf(seatOf(f, h.hero)), c = streetCommits(h.path);
  const last = [null, null]; let actor = 1;
  for (const a of pathActs(h.path)) { last[actor] = a.split(" ")[0]; actor = 1 - actor; }
  let html = `<div class="oval"></div>`;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6], isHero = i === hi, pl = s === m.ip ? 0 : s === m.oop ? 1 : -1, active = pl >= 0;
    const w = active ? last[pl] : null, aggr = w === "BET" || w === "RAISE";
    const folded = !active || (h.over && h.foldBy === pl);
    const state = isHero ? "hero" : folded ? "folded" : aggr ? "opener" : "";
    const label = isHero ? "אתה" : !active ? "פולד" : h.foldBy === pl ? "פולד" : w === "CHECK" ? "צ'ק" : w === "BET" ? "בט" : w === "RAISE" ? "רייז" : w === "CALL" ? "קול" : "";
    const stack = active ? +(h.streetStack - c[pl]).toFixed(2) : 100;
    // at showdown the opponent's cards go face up under its seat, in place of its last action
    const shown = h.over && h.showdown && !isHero && pl === 1 - h.hero;
    const under = shown ? `<span class="vcards" dir="ltr">${comboCards(h.combos[pl]).map(cardHTML).join("")}</span>` : `<span class="st">${label}</span>`;
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${stack}bb</small></div>${under}</div>`;
    if (s === "BTN") html += dealerHTML(slot);
    if (active && c[pl] > 0) { const p = chipPos(slot); html += `<div class="bet ${aggr ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${+c[pl].toFixed(2)}</div>`; }
  });
  html += `<div class="pot post">קופה<b>${+h.streetPot.toFixed(2)}bb</b></div>`;
  html += `<div class="board${h.board.length > 3 ? " wide" : ""}" dir="ltr">${h.board.map(cardHTML).join("")}</div>`;
  html += `<div class="herocards post-hero" dir="ltr">${comboCards(h.combos[h.hero]).map(cardHTML).join("")}</div>`;
  return html;
}
function handStoryHTML() {
  const h = hand;
  return [`<b>לפני הפלופ</b>: ${h.preLog.join(" ")}`].concat(h.story).map(l => `<p>${l}</p>`).join("");
}
function handRender() {
  $("#table").innerHTML = hand.pre ? handPreTableHTML() : handTableHTML();
  $("#tip").innerHTML = handStoryHTML(); $("#tip").hidden = false;
  $("#reviewTag").hidden = true;
}
function handShowDecision(node) {
  const h = hand, ord = postOrder(node.a), ctx = handCtx();
  h.node = node; h.ord = ord; answered = false;
  handRender();
  const t = streetStory(h);
  setSituation(`${STREET_NAME[h.street]}: ${t ? t + ". " : ""}התור שלך.`);
  $("#actions").className = "actions" + (node.a.length === 3 ? " three" : node.a.length >= 4 ? " four" : "");
  $("#actions").innerHTML = ord.map(i => {
    const [label, sub, color] = actLabel(node.a[i], ctx, h.path, node.p);
    const cls = color === "--fold" ? "fold" : color === "--call" ? "call" : color === "--close" ? "small" : "raise";
    return `<button class="act ${cls}" data-a="${i}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
  }).join("");
  // flop and turn data come from the simple tree (no raises), so facing a bet you can only call or fold: say why
  const noRaise = h.street !== "river" && node.a.some(a => a.startsWith("CALL")) && !node.a.some(a => a.startsWith("RAISE"));
  $("#keysHint").innerHTML = (noRaise ? `<span class="noraise">אין כאן אפשרות לרייז: בנתוני הפלופ והטרן עדיין אין רייזים (בריבר יש).</span>` : "")
    + "מקשים: " + ord.map((i, n) => `${n + 1} ${actLabel(node.a[i], ctx, h.path, node.p)[0]}`).join(", ");
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
  renderTop();
}
const GRADE_WORD = { good: "נכון", close: "בסדר", bad: "טעות" }, GRADE_ICON = { good: "✓", close: "≈", bad: "✕" };
// one graded decision: counted in the stats, shown as a short line while the hand goes on, explained at the end
function record(d) {
  const h = hand, ok = d.grade !== "bad";
  h.decisions.push(d);
  const hs = S.stats.handStreet = S.stats.handStreet || {};
  bump(session, ok); bump(S.stats.pre, ok); bump(S.stats.hand, ok); bump(hs[d.street] = hs[d.street] || { n: 0, c: 0 }, ok); save();
  h.mark = `<span class="hmark g-${d.grade}">${GRADE_ICON[d.grade]} ${STREET_NAME[d.street]}: ${d.play}, ${GRADE_WORD[d.grade].toLowerCase()}${costTxt(d)}${d.grade === "good" ? "" : `. הכי טוב: ${d.top}`}</span>`;
}
function handAnswer(i) {
  const h = hand;
  if (h.pre) { preAnswer(i); return; }
  const node = h.node, combo = h.combos[h.hero], fr = stratOf(node, combo), ctx = handCtx();
  const ev = !node.river && node.e ? node.e[combo] : null, hasEv = !!evOf(ev);
  const grade = postGrade(fr, i, hasEv ? ev : null);
  const label = a => actLabel(a, ctx, h.path, node.p)[0];
  const top = fr.indexOf(Math.max(...fr)), loss = hasEv ? Math.max(...ev) - ev[i] : null;
  const w = postWhy(node, fr, top, ctx, i), why = { facts: w.facts, line: w.line, yours: w.yours, why: w.full };
  record({ street: h.street, play: label(node.a[i]), grade, chosen: postOrder(node.a).indexOf(i),
    rows: postOrder(node.a).map(j => [label(node.a[j]), fr[j], actLabel(node.a[j], ctx, h.path, node.p)[2]]),
    top: `${label(node.a[top])} (${fr[top]}%)`, best: label(node.a[top]), ...why, loss, river: !!node.river });
  handApply(h.hero, node.a[i], node, i);
  handAdvance();
}
// what a play cost on average, when the solver knows it: " · −1.26bb"
const costTxt = d => d.loss !== null && d.loss !== undefined && d.grade !== "good" ? ` · <span dir="ltr">−${d.loss < 0.005 ? "0.00" : d.loss.toFixed(2)}bb</span>` : "";
// one decision: a correct one is a single line (details behind "Why"); a worse one leads with the best play,
// the numbers that decide it, one sentence, and what was wrong with yours
function reviewHTML(d) {
  const rows = d.rows.map(([name, f, color], j) => `<div class="srow ${j === d.chosen ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${f}%;background:var(${color})"></i></div><em>${f}%</em></div>`).join("");
  const head = `<div class="drev-h"><b>${STREET_NAME[d.street]}: ${d.play}</b><em class="g-${d.grade}">${GRADE_ICON[d.grade]} ${GRADE_WORD[d.grade]}${costTxt(d)}</em></div>`;
  const more = (txt, extra) => txt || extra ? `<details class="dwhy"><summary>למה</summary>${txt ? `<p>${txt}</p>` : ""}${extra || ""}</details>` : "";
  if (d.grade === "good") return `<div class="drev ok">${head}<p class="dsum">${d.facts || d.line}</p>${more(d.why || (d.facts ? d.line : ""), rows)}</div>`;
  return `<div class="drev">${head}<p class="dbest"><b>הכי טוב: ${d.best}</b></p>${d.facts ? `<p class="dfacts">${d.facts}</p>` : ""}`
    + `${d.line ? `<p>${d.line}</p>` : ""}${d.yours ? `<p>${d.yours}</p>` : ""}${rows}${more(d.why)}</div>`;
}
function handEnd() {
  const h = hand; h.finished = true; answered = true; h.mark = "";
  let title, sub, cls;
  if (h.pre) {
    const pot = +Object.values(h.pc).reduce((a, b) => a + b, 0).toFixed(2);
    if (h.preResult === "fold") { title = "עשית פולד"; sub = "לפני הפלופ."; cls = "close"; }
    else if (h.preResult === "won") { title = `זכית בקופה של ${pot}bb`; sub = `${h.preLog[h.preLog.length - 1]} אף אחד לא עשה קול על הרייז שלך, אז הקופה שלך בלי פלופ.`; cls = "good"; }
    else { title = "היד נגמרת מוקדם"; sub = `${h.preNote} המאמן עוצר איפה שהנתונים נגמרים. ההחלטה שלך עדיין נספרת.`; cls = "close"; }
    $("#table").innerHTML = handPreTableHTML();
  } else {
    if (h.path && !h.showdown) h.story.push(`<b>${STREET_NAME[h.street]}</b> ${cardsLtr(streetCards(h))}: ${streetStory(h)}.`);
    const c = streetCommits(h.path), pot = +(h.streetPot + (h.showdown ? 0 : 2 * Math.min(c[0], c[1]))).toFixed(2);
    const vil = 1 - h.hero, vc = comboCards(h.combos[vil]), hc = comboCards(h.combos[h.hero]);
    if (h.broken) { title = "היד נגמרת מוקדם"; sub = (h.riverError ? "סולבר הריבר נכשל במכשיר הזה." : "המסלול הזה עדיין לא בנתוני המאמן.") + " ההחלטות שלך עד כאן עדיין נספרות."; cls = "close"; }
    else if (!h.showdown) { const won = h.winner === h.hero; title = won ? `זכית בקופה של ${pot}bb` : "עשית פולד"; sub = won ? `ה${seatWord(spotMeta(h.f)[vil === 0 ? "ip" : "oop"])} עשה פולד, אז הקופה שלך בלי שואודאון.` : `הקופה הייתה ${pot}bb.`; cls = won ? "good" : "close"; }
    else {
      while (h.board.length < 5) dealCard();
      const a = eval7([...hc, ...h.board]), b = eval7([...vc, ...h.board]);
      title = a > b ? `זכית בקופה של ${pot}bb` : a < b ? `הפסדת בקופה של ${pot}bb` : `קופה מתחלקת (${pot}bb)`;
      sub = `שואודאון: ליריב היו ${cardsLtr(vc)}.`; cls = a > b ? "good" : a < b ? "bad" : "close";
    }
    handRender();
  }
  $("#tip").hidden = true;
  $("#situation").textContent = "היד נגמרה.";
  const good = h.decisions.filter(d => d.grade !== "bad").length, n = h.decisions.length;
  // the card's color grades your decisions, not the pot: a correct fold is green, a lucky win after a mistake is red
  if (n) cls = h.decisions.some(d => d.grade === "bad") ? "bad" : h.decisions.some(d => d.grade === "close") ? "close" : "good";
  $("#result").className = "result " + cls;
  $("#vIcon").textContent = cls === "good" ? "✓" : cls === "bad" ? "✕" : "•";
  $("#vTitle").textContent = title;
  $("#vSub").innerHTML = sub; kstats([]);
  const bad = h.decisions.filter(d => d.grade === "bad"), lost = bad.reduce((t, d) => t + (d.loss || 0), 0);
  $("#reason").innerHTML = n ? `<b>${good}/${n} נכון</b>${bad.length ? ` · ${bad.length} ${bad.length > 1 ? "טעויות" : "טעות"} (${bad.map(d => STREET_NAME[d.street]).join(", ")}${lost ? `, <span dir="ltr">−${lost.toFixed(2)}bb</span>` : ""})` : ""}. הניצחון בקופה הוא מזל; מה שנספר הן ההחלטות.` : "לא היו לך החלטות ביד הזו.";
  $("#strat").innerHTML = h.decisions.map(reviewHTML).join("");
  $("#evline").hidden = false; $("#evline").innerHTML = `<div class="story">${handStoryHTML()}</div>`;
  $("#chartToggle").hidden = true; $("#fbChart").hidden = true;
  $("#nextBtn").textContent = "היד הבאה";
  $("#actionsWrap").hidden = true; $("#result").hidden = false;
  const handOk = n > 0 && h.decisions.every(d => d.grade !== "bad");
  if (n) { S.stats.hands = S.stats.hands || { n: 0, c: 0 }; bump(S.stats.hands, handOk); drillTick(handOk); }   // a hand counts once, right if no mistakes
  if (h.daily) markDailyDone();
  renderTop(); save();
  $("#nextBtn").focus({ preventScroll: true });
  showResult();
}
fhInit();
