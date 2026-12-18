// ===== Listen: lesson audio =====
// Every lesson can be read aloud by a pre-recorded voice, one file per paragraph ("reading unit"). The same
// functions decide what a unit is, what the voice says for it, and the file name (a hash of the spoken text),
// here in the app and in the recording script (scripts/lesson_audio.py drives them through a browser), so the
// two always agree. Design: docs/superpowers/specs/2026-12-07-lesson-audio-design.md

// ---- what the voice says (pronunciation; the screen text is unchanged). The voice speaks Hebrew. ----
const SAY_RANK = { A: "אס", K: "מלך", Q: "מלכה", J: "נסיך", T: "עשר", "10": "עשר", 9: "תשע", 8: "שמונה", 7: "שבע", 6: "שש", 5: "חמש", 4: "ארבע", 3: "שלוש", 2: "שתיים" };
const SAY_RANKS = { A: "אסים", K: "מלכים", Q: "מלכות", J: "נסיכים", T: "עשרות", 9: "תשיעיות", 8: "שמיניות", 7: "שביעיות", 6: "שישיות", 5: "חמישיות", 4: "רביעיות", 3: "שלישיות", 2: "שתיות" };
const SAY_SUIT = { "♠": "עלה", "♥": "לב", "♦": "יהלום", "♣": "תלתן" };
const SAY_SEAT = { UTG: "אנדר דה גאן", HJ: "הייג'ק", CO: "קאטאוף", BTN: "באטון", SB: "סמול בליינד", BB: "ביג בליינד" };

function speakable(text) {
  let s = " " + text + " ";
  // cards with a suit, alone or in a row: "K♠ 7♥ 2♦" -> "מלך עלה, שבע לב, שתיים יהלום"
  s = s.replace(/(?:10|[AKQJT2-9])[♠♥♦♣](?:\s*(?:10|[AKQJT2-9])[♠♥♦♣])*/g,
    run => run.match(/(?:10|[AKQJT2-9])[♠♥♦♣]/g).map(c => `${SAY_RANK[c.slice(0, -1)]} ${SAY_SUIT[c.slice(-1)]}`).join(", "));
  // boards written with dashes: "K-7-2" -> "מלך, שבע, שתיים"
  s = s.replace(/(^|[^\w-])([AKQJT2-9](?:-[AKQJT2-9]){2,})(?![\w-])/g, (m, pre, b) => pre + b.split("-").map(r => SAY_RANK[r]).join(", "));
  // hand names: AKs, KTo, Q5s, AQ, 88, AA (two digits only as a pair, and not a number like 22bb or 33%)
  s = s.replace(/(^|[^\w.])([AKQJT2-9])([AKQJT2-9])([so])?(?![\w.%])/g, (m, pre, a, b, so) => {
    const digits = /\d/.test(a) && /\d/.test(b);
    if (a === b) return `${pre}זוג ${SAY_RANKS[a]}`;
    if (!so && digits) return m;
    return `${pre}${SAY_RANK[a]} ${SAY_RANK[b]}${so === "s" ? " סוטד" : so === "o" ? " אופסוט" : ""}`;
  });
  s = s.replace(/(^|[^A-Za-z])(UTG|HJ|CO|BTN|SB|BB)(?![A-Za-z])/g, (m, pre, p) => pre + SAY_SEAT[p]);
  s = s.replace(/(\d+(?:\.\d+)?)bb\b/g, (m, n) => `${n} ביג בליינד`).replace(/(^|[^A-Za-z])bb(?![A-Za-z])/g, "$1בי בי");
  s = s.replace(/\bEV\b/g, "אי וי").replace(/\bGTO\b/g, "ג'י טי או").replace(/RangeLab/g, "ריינג' לאב");
  s = s.replace(/\+(?=\d)/g, " פלוס ").replace(/−/g, " מינוס ").replace(/×/g, " כפול ").replace(/÷/g, " חלקי ").replace(/ = /g, " שווה ");
  s = s.replace(/%/g, " אחוז").replace(/ \? /g, " סימן שאלה ");
  s = s.replace(/\b([345])-ב(ט|טים)/g, (m, n, t) => ({ 3: "תְרִי", 4: "פוֹר", 5: "פַייב" })[n] + " ב" + t);
  s = s.replace(/(^|[\s(])([ושכלבמה]{1,3})-(?=[א-ת])/g, "$1$2");   // "ב-קאטאוף" -> "בקאטאוף", "שב-ריינג'" -> "שבריינג'"
  s = s.replace(/\s*\([A-Za-z][A-Za-z\s'-]*\)/g, "");   // the English gloss after a term, "פלופ (flop)", is for the eye only
  return s.replace(/\s+/g, " ").replace(/ ([,.:;)])/g, "$1").trim();
}

// cyrb53 (public domain), as 16 hex characters: short, stable file names without Web Crypto
function hashText(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

// ---- reading units: the lesson's visible text in screen order, one unit per title, heading, paragraph, list item
// and worked-hand header. Bars, charts, card pictures and buttons are skipped; dotted glossary words keep their text.
function sayUnits(root) {
  const els = [...root.querySelectorAll("#learnTitle, .lesson h3, .lesson p, .lesson li, .lesson .ex-head")]
    .filter(el => !el.classList.contains("note") && !el.closest(".strat, .pbars"));
  const units = [];
  for (const el of els) {
    let text;
    if (el.classList.contains("ex-head")) text = [...el.querySelectorAll("b, small")].map(e => e.textContent.trim()).join(". ");
    else {
      const c = el.cloneNode(true);
      c.querySelectorAll(".card, .ex-cards, svg, button:not(.term)").forEach(e => e.remove());
      text = c.textContent;
    }
    text = text.replace(/\s+/g, " ").trim();
    if (!text) { delete el.dataset.say; continue; }
    el.dataset.say = units.length;
    units.push({ el, text });
  }
  return units;
}
const lessonHashes = root => sayUnits(root).map(u => hashText(speakable(u.text)));
// true once every worked example of the open lesson has loaded (they fill in after their data arrives)
const lessonReady = root => !root.querySelector(".lesson .ex .note");

// ---- the player ----
// Listen shows only when every unit of the open lesson matches the recorded list (audio/lessons/index.json), so the
// voice never says something the screen doesn't. One <audio> plays, a second preloads the next paragraph.
var LA = null, listenManifest = null;
const listenRoot = () => document.querySelector('.view[data-view="learn"]');
function listenState() {
  if (!LA) {
    LA = { a: new Audio(), pre: new Audio(), id: "", hs: [], units: [], i: 0, fails: 0, on: false, userScroll: 0, autoScroll: 0 };
    LA.a.addEventListener("ended", () => { if (LA.on) listenGo(LA.i + 1); });
    // a missing file (offline, not saved): skip it; two misses in a row means the lesson isn't saved, so wait here
    LA.a.addEventListener("error", () => { if (!LA.on || !LA.a.getAttribute("src")) return;
      if (++LA.fails >= 2) { LA.a.pause(); $("#lsNote").textContent = "אודיו השיעור לא שמור לשימוש בלי חיבור. אפשר לשמור אותו בהתקדמות."; listenButtons(); return; }
      $("#lsNote").textContent = "חלק מהקטעים לא שמורים לשימוש בלי חיבור."; listenGo(LA.i + 1); });
    LA.a.addEventListener("playing", () => { LA.fails = 0; });
    LA.a.addEventListener("play", () => listenButtons());
    LA.a.addEventListener("pause", () => listenButtons());
    addEventListener("scroll", () => { if (Date.now() > LA.autoScroll) LA.userScroll = Date.now(); }, { passive: true });
  }
  return LA;
}
var listenAudioList = null;   // every recorded paragraph, for the "Lesson audio" offline pack
const listenLoadManifest = () => listenManifest || (listenManifest = fetch("audio/lessons/index.json")
  .then(r => (r.ok ? r.json() : null)).catch(() => null)
  .then(m => { if (m && m.lessons) { listenAudioList = [...new Set([...Object.values(m.lessons), ...Object.values(m.rake0 || {})].flat())]; if (typeof renderOffline === "function") renderOffline(); } return m; }));
if (typeof location !== "undefined" && location.protocol.startsWith("http")) listenLoadManifest();

// called after a lesson is drawn: decide whether this lesson can be listened to
async function listenLesson() {
  listenStop();
  document.querySelectorAll("#listenBtn").forEach(b => b.remove());
  const id = location.hash.split("/")[1], lesson = id && window.LESSONS && LESSONS.find(l => l.id === id && l.body);
  const art = document.querySelector("#learnBody .lesson");
  if (!lesson || !art) return;
  const m = await listenLoadManifest(), want = m && m.lessons && ((S.rake === "0" && m.rake0 && m.rake0[id]) || m.lessons[id]);   // rake off: some lessons quote other numbers
  if (!want) return;
  const root = listenRoot();
  for (let k = 0; k < 150 && !lessonReady(root); k++) await new Promise(r => setTimeout(r, 100));
  if (location.hash.split("/")[1] !== id || !art.isConnected) return;
  const units = sayUnits(root), hs = units.map(u => hashText(speakable(u.text)));
  if (hs.length !== want.length || hs.some((h, k) => h !== want[k])) return;   // text changed since the recording: no Listen
  art.insertAdjacentHTML("beforebegin", `<button class="ghost listenbtn" id="listenBtn" type="button" aria-label="להאזין לשיעור הזה">▶ האזנה</button>`);
  $("#listenBtn").onclick = () => { const s = listenState(); Object.assign(s, { id, hs, units }); listenGo(0); };
}

function listenGo(i) {
  const s = listenState();
  if (i < 0) i = 0;
  if (i >= s.units.length) { listenStop(); return; }
  s.on = true; s.i = i;
  $("#listenBar").hidden = false; document.body.classList.add("listening");
  document.querySelectorAll(".saying").forEach(e => e.classList.remove("saying"));
  const el = s.units[i].el;
  // a lesson in steps: open the steps up to this paragraph, as "Next step" would
  for (let k = 0; k < 20 && el.closest(".lstep[hidden]") && $(".lesson .lnext"); k++) $(".lesson .lnext").click();
  el.classList.add("saying");
  if (Date.now() - s.userScroll > 3000) {
    const r = el.getBoundingClientRect(), bar = $("#listenBar").getBoundingClientRect().top;
    if (r.top < 70 || r.bottom > bar - 10) { s.autoScroll = Date.now() + 900; el.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }
  s.a.src = `audio/lessons/${s.hs[i]}.mp3`;
  s.a.playbackRate = S.audioRate;
  s.a.play().catch(() => {});
  if (s.hs[i + 1]) { s.pre.src = `audio/lessons/${s.hs[i + 1]}.mp3`; s.pre.preload = "auto"; }
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: $("#learnTitle").textContent, artist: "RangeLab" });
    navigator.mediaSession.setActionHandler("previoustrack", () => listenGo(LA.i - 1));
    navigator.mediaSession.setActionHandler("nexttrack", () => listenGo(LA.i + 1));
  }
}

function listenStop() {
  if (!LA) return;
  LA.on = false;
  LA.a.pause(); LA.a.removeAttribute("src"); LA.a.load();
  document.querySelectorAll(".saying").forEach(e => e.classList.remove("saying"));
  const bar = $("#listenBar"); if (bar) bar.hidden = true;
  document.body.classList.remove("listening");
  const note = $("#lsNote"); if (note) note.textContent = "";
}

function listenButtons() {
  const p = $("#lsPlay"); if (!p || !LA) return;
  const playing = !LA.a.paused;
  p.textContent = playing ? "⏸" : "▶"; p.setAttribute("aria-label", playing ? "השהיה" : "ניגון");
  $("#lsRate").textContent = S.audioRate + "×";
}

// wiring to the page (skipped when the unit tests load this file in Node)
if (typeof document !== "undefined") {
  $("#lsPlay").onclick = () => { const s = listenState(); s.a.paused ? s.a.play().catch(() => {}) : s.a.pause(); };
  $("#lsPrev").onclick = () => listenGo(listenState().i - 1);
  $("#lsNext").onclick = () => listenGo(listenState().i + 1);
  $("#lsClose").onclick = () => listenStop();
  $("#lsRate").onclick = () => {
    S.audioRate = { 1: 1.25, 1.25: 1.5, 1.5: 1 }[S.audioRate] || 1; save();
    if (LA) LA.a.playbackRate = S.audioRate; listenButtons();
  };
  // tap a paragraph while listening: the voice jumps there (glossary words, links and buttons keep their own job)
  $("#learnBody").addEventListener("click", e => {
    if (!LA || !LA.on || e.target.closest("button, a")) return;
    const u = e.target.closest("[data-say]"); if (u) listenGo(+u.dataset.say);
  });
  // leaving the lesson stops the voice
  addEventListener("hashchange", () => { if (LA && LA.on && location.hash.split("/")[1] !== LA.id) listenStop(); });
  const listenRenderLearn = renderLearn;
  renderLearn = function () { listenRenderLearn(); listenLesson(); };
  if (location.hash.startsWith("#learn/")) listenLesson();   // a lesson opened directly was drawn before this wrapper
}

if (typeof module !== "undefined") module.exports = { speakable, hashText };
