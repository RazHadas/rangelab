
// ===== Learn: short lessons with worked hands =====
// Every number in a lesson is read from the app's solver data when the lesson opens, so the lessons always
// agree with the drills. Each lesson ends with a button that opens the matching drill.
const fq = n => `${Math.round(n)}%`;
const PRE = () => (PRE_SOLVED ? PRE_DATA : null);
const rfiF = p => (PRE() && PRE().rfi[p] ? PRE().rfi[p].freq : { raise: rangeStats(p).pct, limp: 0 });
const vsF = id => (PRE() && PRE().vs[id] ? PRE().vs[id].freq : null);
const vs3F = id => (PRE() && PRE().vs3[id] ? PRE().vs3[id].freq : null);
const seatWord = p => SEAT_NAME[p].replace(/ \(.*\)/, "");
// the re-raise's name in Hebrew (the English name comes from reName in ui.js)
const reHe = id => (VS[id] && VS[id].re4 ? "5-בט" : VS[id] && VS[id].re ? "4-בט" : "3-בט");

// one worked hand: cards, the spot in words, the solver's mix as bars, then the explanation
function exHTML({ title, cards, spotText, rows, explain }) {
  const bars = rows.map(([name, color, v]) => `<div class="srow"><span>${name}</span><div class="sbar"><i style="width:${v}%;background:var(${color})"></i></div><em>${Math.round(v)}%</em></div>`).join("");
  return `<div class="ex"><div class="ex-head"><div class="ex-cards">${cards.map(cardHTML).join("")}</div><div><b>${title}</b><small>${spotText}</small></div></div>
    <div class="strat">${bars}</div><p>${explain}</p></div>`;
}
function rfiEx(pos, key, explain) {
  const f = RFI_FREQ[pos] ? RFI_FREQ[pos][key] : [actionOf(pos, key) === "R" ? 100 : 0, 0, actionOf(pos, key) === "R" ? 0 : 100];
  const rows = [["רייז", "--raise", f[0]]].concat(limpsFrom(pos) ? [["לימפ", "--call", f[1]]] : []).concat([["פולד", "--fold", f[2]]]);
  return exHTML({ title: `${key} ב-${pos}`, cards: cardsForKey(key), spotText: SEATS.indexOf(pos) === 0 ? "אתה הראשון לפעול." : "כולם לפניך עשו פולד.", rows, explain });
}
function vsEx(id, key, explain) {
  const sp = VS[id], f = VS_FREQ[id] ? VS_FREQ[id][key] : null;
  if (!sp || !f) return "";
  const spotText = sp.re ? `פתחת ל-${sp.openTo}bb; ה-${sp.opener} עשה 3-בט ל-${sp.facing}bb.` : `ה-${sp.opener} עשה רייז ל-2.5bb.`;
  return exHTML({ title: `${key} ב-${sp.hero}`, cards: cardsForKey(key), spotText,
    rows: [[reHe(id), "--raise", f[0]], ["קול", "--call", f[1]], ["פולד", "--fold", f[2]]], explain });
}
// a flop for a lesson, even when the drill is already loading it (loadFlop gives null while a load is running)
function lessonFlop(i) {
  if (POST[i]) return Promise.resolve(POST[i]);
  if (POST[i] === undefined) return loadFlop(i).then(f => f || POST[i]);
  return new Promise(res => { let n = 0; const t = setInterval(() => { if (POST[i] || ++n > 100) { clearInterval(t); res(POST[i] || null); } }, 100); });
}
// postflop examples load their flop file first; the box fills in when it arrives
function flopEx(spot, board, path, explain, opts = {}) {
  const id = "fx" + Math.random().toString(36).slice(2, 8);
  const i = POST_LIST.findIndex(x => x.s === spot && x.b === board);
  if (i < 0) return "";
  lessonFlop(i).then(f => {
    const el = document.getElementById(id); if (!el || !f || !f.n[path]) return;
    const node = f.n[path], sh = rangeShares(f, node), ord = postOrder(node.a);
    const rows = ord.map(j => { const [name, , color] = actLabel(node.a[j], f, path, node.p); return [name, color, sh[j]]; });
    const m = spotMeta(f), who = seatOf(f, node.p);
    el.outerHTML = exHTML({ title: `${m.name}, פלופ ${boardCards(f.b).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join(" ")}`,
      cards: boardCards(f.b), spotText: `${narrate(f, path, -1) || "הראשון לפעול."} כך משחק כל הריינג' של ה-${who}:`, rows, explain: explain(sh, node, f) });
  });
  return `<div class="ex" id="${id}"><p class="note">טוען את הפלופ של הסולבר…</p></div>`;
}
// one specific hand on a solved flop: the hand's own mix, not the whole range
function flopHandEx(spot, board, path, combo, explain) {
  const id = "fh" + Math.random().toString(36).slice(2, 8);
  const i = POST_LIST.findIndex(x => x.s === spot && x.b === board);
  if (i < 0) return "";
  lessonFlop(i).then(f => {
    const el = document.getElementById(id); if (!el || !f || !f.n[path]) return;
    const node = f.n[path], want = comboCards(combo).sort().join();
    const key = Object.keys(node.s).find(c => comboCards(c).sort().join() === want);
    if (!key) { el.remove(); return; }
    const fr = node.s[key], rows = postOrder(node.a).map(j => { const [name, , color] = actLabel(node.a[j], f, path, node.p); return [name, color, fr[j]]; });
    const bd = boardCards(f.b).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join(" ");
    el.outerHTML = exHTML({ title: `${comboCards(key).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join(" ")} על ${bd}`, cards: comboCards(key),
      spotText: `${spotMeta(f).name}. ${narrate(f, path, -1) || "הראשון לפעול."} יש לך ${describeHand(comboCards(key), boardCards(f.b))}.`, rows, explain });
  });
  return `<div class="ex" id="${id}"><p class="note">טוען את הפלופ של הסולבר…</p></div>`;
}
// how often a player bets the turn, card by card, after the flop was checked through (full-hand data);
// each hand is weighted by its preflop weight and by how often it took the flop line
function turnEx(spot, board, path, cards, title, explain) {
  const id = "tx" + Math.random().toString(36).slice(2, 8);
  // the full-hand list loads after the page; wait for it (up to 8 s) before deciding the example exists
  const ready = new Promise((res, rej) => { let n = 0; const t = setInterval(() => {
    if (window.FH && FH.index) { clearInterval(t); FH.index.some(x => x.s === spot && x.b === board) ? res() : rej(); }
    else if ((window.FH && FH.failed) || ++n > 80) { clearInterval(t); rej(); } }, 100); });
  ready.then(() => fhLoad(spot, board)).then(f => {
    const el = document.getElementById(id); if (!el) return;
    const flop = f.n.CHECK, ci = flop ? flop.a.indexOf("CHECK") : -1;
    const rows = cards.map(card => {
      const n = f.turn("CHECK/CHECK", card, path); if (!n) return null;
      let W = 0, B = 0;
      for (const c in n.s) {
        let w = f.R && f.R[n.p][comboKey(c)] !== undefined ? f.R[n.p][comboKey(c)] : 1;
        if (n.p === 0) { const fr = flop && flop.s[c]; w *= fr ? fr[ci] / 100 : 0; }
        W += w; n.a.forEach((a, i) => { if (a.startsWith("BET")) B += w * n.s[c][i]; });
      }
      return [`טרן ${RANKS.indexOf(card[0]) >= 0 ? (card[0] === "T" ? "10" : card[0]) : card[0]}${SUIT_CH["shdc".indexOf(card[1])]}`, "--raise", W ? B / W : 0];
    }).filter(Boolean);
    el.outerHTML = exHTML({ title, cards: boardCards(f.b), spotText: "הפלופ עבר בצ'קים. החלק מהריינג' שמהמר, לפי קלף הטרן:", rows, explain: explain(rows) });
  }).catch(() => { const el = document.getElementById(id); if (el) el.remove(); });
  return `<div class="ex" id="${id}"><p class="note">טוען את הטרן של הסולבר…</p></div>`;
}
const practice = (label, set) => `<button class="primary practice" data-set='${JSON.stringify(set)}'>${label}</button>`;

// ----- pictures for lessons: rules of thumb, numbers as bars, specific hands as cards -----
// The voice (listen.js) reads paragraphs and list items only, so the pictures below carry nothing the text doesn't say.
const thumb = t => `<p class="thumb"><b>כלל אצבע:</b> ${t}</p>`;
// numbers as bars: rows of [label, value 0-100, shown text (optional)]
const numBars = (rows, color = "--raise") => `<div class="pbars nbars">${rows.map(([l, v, t]) => `<div class="bar"><span>${l}</span><div class="track"><div class="fill" style="width:${Math.max(0, Math.min(100, v))}%;background:var(${color})"></div></div><b>${t || fq(v)}</b></div>`).join("")}</div>`;
// pot odds as one bar: what is in the middle, and the part you add
const potPic = (inPot, call) => { const tot = inPot + call, need = call / tot * 100;
  return `<div class="potpic"><div class="pp-bar"><i style="width:${100 - need}%">בקופה ${+inPot.toFixed(1)}bb</i><b style="width:${need}%">אתה ${+call.toFixed(1)}</b></div><small>אתה משלם ${+call.toFixed(1)} מתוך ${+tot.toFixed(1)}bb, אז צריך לנצח <b>${fq(need)}</b></small></div>`; };
// EV as two bars: the money you win when you win, against the money you lose when you lose
const evPic = (pWin, win, lose) => { const a = pWin * win, b = (1 - pWin) * lose, m = Math.max(a, b);
  return `<div class="pbars nbars"><div class="bar"><span>ניצחון ${fq(pWin * 100)} × ${win}</span><div class="track"><div class="fill" style="width:${a / m * 100}%;background:var(--good)"></div></div><b>+${a.toFixed(2)}</b></div>`
    + `<div class="bar"><span>הפסד ${fq((1 - pWin) * 100)} × ${lose}</span><div class="track"><div class="fill" style="width:${b / m * 100}%;background:var(--bad)"></div></div><b>−${b.toFixed(2)}</b></div></div>`; };
// specific hands as cards, each with what perfect play does most with it
const topIdx = f => f.reduce((j, v, i) => (v > f[j] ? i : j), 0);
const chipsHTML = (items, label) => `<div class="hrow">${label ? `<span class="hlab">${label}</span>` : ""}${items.map(([k, name, p, c]) =>
  `<span class="hchip"><span class="ex-cards inline">${cardsForKey(k).map(cardHTML).join("")}</span><b>${k}</b><em style="background:var(${c})">${name}${p < 99.5 ? " " + fq(p) : ""}</em></span>`).join("")}</div>`;
function rfiRow(pos, keys, label) {
  return chipsHTML(keys.map(k => { const f = RFI_FREQ[pos] ? RFI_FREQ[pos][k] : [actionOf(pos, k) === "R" ? 100 : 0, 0, actionOf(pos, k) === "R" ? 0 : 100], j = topIdx(f);
    return [k, ["רייז", "לימפ", "פולד"][j], f[j], ["--raise", "--call", "--fold"][j]]; }), label);
}
function vsRow(id, keys, label) {
  const F = VS_FREQ[id]; if (!F) return "";
  return chipsHTML(keys.filter(k => F[k]).map(k => { const f = F[k], j = topIdx(f); return [k, [reHe(id), "קול", "פולד"][j], f[j], ["--raise", "--call", "--fold"][j]]; }), label);
}
const pfRow = (st, keys, label) => chipsHTML(keys.map(k => { const p = pfEV("push", st, k) > 0; return [k, p ? "אול-אין" : "פולד", 100, p ? "--raise" : "--fold"]; }), label);

var LESSONS = [   // var: ui.js may route to #learn before this part of the script has run

  { id: "basics", title: "המילים של הפוקר", blurb: "מושבים, בליינדים, שמות של ידיים ומה אפשר לעשות. שתי הדקות הראשונות.",
    body: () => {
      const hand = k => `<span class="ex-cards inline">${cardsForKey(k).map(cardHTML).join("")}</span>`;
      return `<p>כל מה שב-RangeLab משתמש בכמה מילים קצרות. הנה הן, פעם אחת. תמיד אפשר ללחוץ על מילה עם קו מנוקד כדי לראות אותה שוב, או ללחוץ על ? לרשימה המלאה.</p>
      <h3>השולחן</h3>
      <p>שישה שחקנים יושבים ליד השולחן. לכל מושב יש שם קצר, לפי הסדר שבו פועלים לפני הפלופ (flop):
      ${T("UTG")}, ${T("HJ")}, ${T("CO")}, ${T("BTN", "BTN")} (באטון, ה-Button, מושב הדילר), ${T("SB")} ו-${T("BB")} (שני הבליינדים, blinds).
      הבאטון פועל אחרון אחרי הפלופ, ולכן זה המושב הכי טוב.</p>
      <h3>בליינדים וביג בליינדים</h3>
      <p>לפני שמחלקים קלפים, הסמול בליינד מכניס חצי צ'יפ והביג בליינד צ'יפ אחד, כדי שיהיה מה לנצח.
      כל ההימורים כאן נספרים בביג בליינדים, וכותבים אותם ${T("bb")}: "רייז ל-2.5bb" פירושו שניים וחצי ביג בליינדים. כולם מתחילים עם ${T("100bb")}: זה ה${T("stack", "סטאק (stack)")} שלך, הצ'יפים שנשארו לך.</p>
      <h3>שמות של ידיים</h3>
      <p>לשני הקלפים שלך יש שם קצר: שני הדרגות, הגבוהה קודם, ואחריהן <b>s</b> אם הם מאותה צורה (${T("suited", "סוטד")}) או <b>o</b> אם לא (${T("offsuit", "אופסוט")}).
      ${T("T")} פירושו עשר.</p>
      <ul class="basics-hands">
        <li>${hand("AKs")}<span><b>AKs</b>: אס ומלך מאותה צורה</span></li>
        <li>${hand("AKo")}<span><b>AKo</b>: אס ומלך מצורות שונות</span></li>
        <li>${hand("88")}<span><b>88</b>: זוג שמונות (לזוגות לא צריך אות)</span></li>
      </ul>
      <h3>מה אפשר לעשות</h3>
      <ul>
        <li><b>${T("fold", "פולד (fold)")}</b>: לוותר על היד.</li>
        <li><b>צ'ק (check)</b>: לעבור בלי להמר, כשאף אחד לא הימר.</li>
        <li><b>${T("call", "קול (call)")}</b>: להשוות להימור.</li>
        <li><b>בט / רייז (bet / raise)</b>: להכניס עוד. הרייז הראשון הוא ${T("open", "פתיחה (open)")}; רי-רייז לפני הפלופ הוא ${T("3-bet", "3-בט (3-bet)")}.</li>
      </ul>
      <h3>ארבעת הסבבים</h3>
      <p>${T("preflop", "פריפלופ (preflop)")} (רק שני הקלפים שלך), אחריו הפלופ (שלושה קלפים על השולחן), הטרן (turn, קלף נוסף) והריבר (river, האחרון). כל סבב נקרא גם ${T("street", "סבב (street)")}.
      נתחיל מהפריפלופ, שם מרוויחים ומפסידים את רוב הכסף, ונגיע לסבבים המאוחרים צעד אחר צעד.</p>
      <h3>סולבר וריינג'</h3>
      <p>התשובות ב-RangeLab באות מ${T("solver", "סולבר (solver)")}: תוכנה שמחשבת מה המשחק הכי טוב. היא לא מנחשת מה הקלפים המדויקים של היריב.
      היא חושבת על ה${T("range", "ריינג' (range)")} שלו: כל הידיים שיכולות להיות לו, לפי מה שעשה עד עכשיו.</p>`;
    } },

  { id: "raise-first", title: "לפתוח ברייז, לא בלימפ", blurb: "למה הסולבר פותח ברייז מכל מושב חוץ מהסמול בליינד.",
    body: () => {
      const seats = ["UTG", "HJ", "CO", "BTN"].map(p => `${p} ${fq(rfiF(p).raise)}`).join(", "), sb = rfiF("SB");
      return `<p>כולם עשו פולד עד אליך. אפשר לעשות פולד, ${T("limp", "לימפ (limp)")} (רק להשוות ל-1bb) או רייז.
      ${(() => { const m = Math.max(...["UTG", "HJ", "CO", "BTN"].map(p => rfiF(p).limp)); return m < 1 ? "מארבעת המושבים הראשונים הסולבר <b>אף פעם לא עושה לימפ</b>. הוא עושה רייז או פולד." : `מארבעת המושבים הראשונים הסולבר <b>כמעט אף פעם לא עושה לימפ</b> (לכל היותר ב-${fq(m)} מהידיים, ${PRE().meta.rake_pct ? "עם" : "בלי"} רייק). הוא עושה רייז או פולד.`; })()} הוא פותח ב-${seats} מהידיים.</p>
      ${rfiRow("CO", ["AA", "AJo", "KTo", "76s", "Q8o", "J4o"], "קאטאוף:")}
      <h3>למה רייז עדיף על לימפ</h3>
      <ul>
        <li><b>אפשר לנצח כבר עכשיו.</b> רייז ל-2.5bb ולרוב כולם מקפלים: לוקחים את 1.5bb של הבליינדים. לימפ כמעט אף פעם לא עושה את זה.</li>
        <li><b>נשארים עם היוזמה.</b> אחרי הפלופ, סי-בט (${T("c-bet", "c-bet")}) קטן של מי שעשה רייז מנצח הרבה קופות.</li>
        <li><b>אין פלופים זולים לאחרים.</b> לימפ נותן לשחקנים שמאחוריך להיכנס בזול, או לעשות לך רייז ולהוציא אותך מהיד.</li>
        <li><b>קופות גדולות עם ידיים טובות.</b> הידיים שאתה משחק טובות מהממוצע, אז אתה רוצה צ'יפים באמצע.</li>
      </ul>
      ${thumb("אף אחד עוד לא עשה רייז? רייז או פולד. בלי לימפ, חוץ מהסמול בליינד.")}
      <h3>היוצא מן הכלל: הסמול בליינד</h3>
      <p>נשאר רק הביג בליינד, והוא ${T("closes the action", "סוגר את הפעולה")}: אחריו אף אחד לא יכול לעשות רייז. כבר יש לך 0.5bb בפנים, אז לימפ עולה רק עוד 0.5bb.
      כאן הסולבר עושה לימפ בערך ב-${fq(sb.limp)} מהידיים ורייז בערך ב-${fq(sb.raise)}.</p>
      ${rfiRow("SB", ["AA", "KTo", "Q5s", "J7o", "93o"], "סמול בליינד:")}
      ${rfiEx("UTG", "A9o", `עוד חמישה שחקנים צריכים לפעול, אז הסולבר מערבב ב-A9o: בעיקר רייז, לפעמים פולד. אסים חלשים נהיים ${T("dominated", "נשלטים (dominated)")}: כששני השחקנים פוגעים באס, מי שהקלף השני שלו טוב יותר מנצח.`)}
      ${rfiEx("BTN", "Q5s", "בבאטון נשארו רק שני הבליינדים, ואחרי הפלופ תפעל אחרון. גם Q5s היא רייז.")}
      ${rfiEx("SB", "KTo", "מול הביג בליינד לבדו, KTo היא לעיתים קרובות לימפ: מספיק טובה כדי לראות פלופ, אבל לא חזקה מספיק לרייז כשהביג בליינד יכול לעשות לך 3-בט.")}
      ${practice("תרגול: עוד אין רייז", { mode: "rfi" })}`;
    } },
  { id: "position", title: "פוזישן: למה הבאטון משחק יותר ידיים", blurb: "ככל שפועלים מאוחר יותר, אפשר לשחק יותר ידיים.",
    body: () => `<p>${T("position", "פוזישן (position)")} פירושו לפעול אחרי היריב. הבאטון פועל אחרון בכל ${T("street", "סבב")} אחרי הפלופ: הוא רואה מה האחרים עושים
      לפני שהוא מחליט. זה שווה כל כך הרבה שהסולבר פותח הרבה יותר ידיים (${T("range", "ריינג'")} רחב יותר) בבאטון מאשר במושב הראשון:</p>
      <div class="pbars">${["UTG", "HJ", "CO", "BTN", "SB"].map(p => `<div class="bar"><span>${p}</span><div class="track"><div class="fill" style="width:${rfiF(p).raise + rfiF(p).limp}%"></div></div><b>${fq(rfiF(p).raise + rfiF(p).limp)}</b></div>`).join("")}</div>
      <p>וגם: נשארו מאחוריך פחות שחקנים, אז פחות מהם יכולים להחזיק יד גדולה.</p>
      <p>אותן ידיים, שני מושבים:</p>
      ${rfiRow("UTG", ["A5s", "KTo", "Q9s", "76s", "A8o"], "UTG:")}
      ${rfiRow("BTN", ["A5s", "KTo", "Q9s", "76s", "A8o"], "באטון:")}
      ${thumb(`ככל שהמושב מאוחר יותר, פותחים יותר ידיים. בערך ${fq(rfiF("UTG").raise)} מהמושב הראשון, בערך ${fq(rfiF("BTN").raise)} מהבאטון.`)}
      ${rfiEx("UTG", "KTo", "עוד חמישה שחקנים צריכים לפעול. כשאחד מהם מגיב ברייז, KTo בדרך כלל מפסידה למלך או לאס טובים יותר. פולד.")}
      ${rfiEx("CO", "KTo", "שני מושבים מאוחר יותר אותה יד היא רייז ברור: פחות שחקנים יכולים להיות לפניך, ולרוב יהיה לך פוזישן.")}
      ${practice("תרגול: לפתוח מכל מושב", { mode: "rfi" })}` },
  { id: "three-or-fold", title: "מול רייז: 3-בט או פולד", blurb: "למה הסולבר כמעט אף פעם לא רק עושה קול לפתיחה כשהוא לא בבליינדים.",
    body: () => {
      const btn = vsF("BTN_vs_CO"), bb = vsF("BB_vs_BTN"), sb = vsF("SB_vs_BTN");
      return `<p>מישהו פותח ואתה בהייג'ק (HJ), בקאטאוף (CO) או בבאטון. הסולבר כמעט אף פעם לא עושה קול.
      בבאטון מול פתיחה מהקאטאוף הוא עושה רי-רייז (${T("3-bet", "3-בט (3-bet)")}) ב-${btn ? fq(btn.threebet) : "בערך 10%"} מהידיים ו${btn && btn.call < 0.5 ? "אף פעם לא עושה קול" : `עושה קול רק ב-${btn ? fq(btn.call) : "מעט"}`}.</p>
      ${vsRow("BTN_vs_CO", ["AA", "AQs", "A5s", "77", "98s", "KJo"], "באטון:")}
      <h3>למה לא קול?</h3>
      <ul>
        <li><b>הבליינדים עדיין מאחוריך.</b> הם יכולים לעשות רייז נוסף (${T("squeeze", "סקוויז (squeeze)")}), והקול שלך הלך לפח.</li>
        <li><b>3-בט יכול לנצח כבר עכשיו.</b> הפותח מקפל הרבה ידיים מולו.</li>
        <li><b>${T("rake", "רייק (rake)")}.</b> הקזינו לוקח 5% מכל קופה (עד 3bb). החלק הזה הופך קולים קטנים וצמודים להפסדים.</li>
        <li><b>נשארים עם היוזמה</b> כשעושים 3-בט ומקבלים קול.</li>
      </ul>
      ${thumb("לא בבליינדים ומישהו עשה רייז? 3-בט או פולד. קול זה בשביל הביג בליינד.")}
      <h3>הבליינדים שונים</h3>
      <p>לביג בליינד כבר יש 1bb בפנים והוא ${T("closes the action", "סוגר את הפעולה")}: מחיר טוב, ואף אחד לא יכול לעשות סקוויז מאחוריו.
      מול פתיחה מהבאטון הוא עושה קול ב-${bb ? fq(bb.call) : "הרבה"} מהידיים ו-3-בט ב-${bb ? fq(bb.threebet) : "חלק"} מהן.
      הסמול בליינד עושה קול רק ב-${sb ? fq(sb.call) : "מעט"}: הביג בליינד עדיין יכול לעשות לו סקוויז.</p>
      ${vsRow("BB_vs_BTN", ["AQs", "K9o", "76s", "A2o", "J4s", "83o"], "ביג בליינד:")}
      ${vsEx("BTN_vs_CO", "77", "זוג בינוני בבאטון. קול נותן לבליינדים לעשות סקוויז; 3-בט לרוב לוקח את הקופה כבר שם.")}
      ${vsEx("BTN_vs_CO", "98s", "נעים לשחק, אבל חלשה מדי ל-3-בט, וקול הוא לא אפשרות כאן. פולד.")}
      ${vsEx("BB_vs_BTN", "K9o", "בביג בליינד אותו סוג של יד הוא קול קל: כבר שילמת 1bb ואתה סוגר את הפעולה.")}
      ${practice("תרגול: מול רייז", { mode: "vs" })}`;
    } },
  { id: "pot-odds", title: "סיכויי קופה: כמה צריך לנצח", blurb: "המחיר של קול, ולמה הביג בליינד מגן על כל כך הרבה ידיים.",
    body: () => `<p>${T("pot odds", "סיכויי קופה (pot odds)")} עונים על שאלה אחת: באיזו תדירות אני חייב לנצח כדי שהקול הזה ישתלם?
      <b>הקול שלך ÷ הקופה אחרי שעשית קול.</b></p>
      <h3>דוגמה: ביג בליינד מול פתיחה מהבאטון</h3>
      <p>הבאטון עושה רייז ל-2.5bb והסמול בליינד מקפל. בקופה: 2.5 + 0.5 + 1 = 4bb. אתה משלים עוד 1.5bb, אז הקופה נהיית 5.5bb.
      צריך 1.5 ÷ 5.5 = <b>27%</b>.</p>
      ${potPic(4, 1.5)}
      <p>מול ${T("range", "ריינג'")} רחב של באטון, לרוב הידיים יש יותר מ-27% ${T("equity", "אקוויטי (equity)")}: הסיכוי לנצח אם כל הקלפים היו מחולקים עכשיו. לכן הביג בליינד מגן על הרבה ידיים.
      הוא עדיין מקפל את הידיים החלשות מאוד: כשפועלים ראשונים אחרי הפלופ, הן מנצחות פחות ממה שהמספר הזה אומר.</p>
      ${vsRow("BB_vs_BTN", ["A2o", "K5s", "T7o", "J4s", "72o"], "ביג בליינד:")}
      <h3>דוגמה: הימור אחרי הפלופ</h3>
      <p>הקופה 24bb והיריב מהמר 16bb, שני שלישים מהקופה. באמצע עכשיו: 40bb. אתה משלים 16, אז הקופה נהיית 56bb. צריך 16 ÷ 56 = <b>29%</b>.</p>
      ${potPic(40, 16)}
      <h3>המחיר לפי גודל ההימור</h3>
      <p>רק ההימור ביחס לקופה קובע, לא גודל הקופה. חצי קופה דורש 25%, שני שלישים דורשים 29%, קופה שלמה דורשת 33%:</p>
      ${numBars([["¼ קופה", 17], ["⅓ קופה", 20], ["½ קופה", 25], ["⅔ קופה", 29], ["¾ קופה", 30], ["קופה שלמה", 33], ["פי 2 מהקופה", 40]], "--call")}
      ${thumb("הימור גדול יותר, מחיר גבוה יותר. מול חצי קופה צריך לנצח פעם ב-4. מול קופה שלמה, פעם ב-3.")}
      ${vsEx("BB_vs_BTN", "A2o", "אס חלש, אבל מול ריינג' רחב של באטון יש לו יותר מ-27% שהוא צריך. קול.")}
      ${vsEx("BB_vs_BTN", "J4s", "גם במחיר טוב, J4s מנצחת מעט מדי. הסולבר מקפל אותה ברוב המקרים.")}
      ${practice("תרגול: חידון סיכויי קופה", { tab: "math", mathMode: "odds" })}` },
  { id: "quick-math", title: "חישוב מהיר: קול או פולד עם דרו", blurb: "לספור אאוטים, להשתמש בכלל 4 ו-2 ולהשוות למחיר.",
    body: () => `<p>יש לך דרו (${T("draw", "דרו (draw)")}, יד שעוד מחכה לקלף) והיריב מהמר. משווים שני מספרים: באיזו תדירות אתה <b>פוגע</b>, ובאיזו תדירות אתה <b>צריך</b> לנצח.
      פוגע יותר ממה שצריך? קול. אם לא, פולד.</p>
      <h3>1. סופרים אאוטים</h3>
      <p>${T("outs", "אאוטים (outs)")} הם הקלפים שנשארו בחפיסה ומשלימים לך יד. עם 8♠7♠ על 9♠6♦2♠ יש לך פלאש דרו (כל עלה) וסטרייט דרו (כל 10 או 5).</p>
      <ul>
        <li>${T("gutshot", "גאטשוט (gutshot)")} (קלף אחד חסר באמצע, כמו 9-8-6-5 שצריך 7): <b>4</b> אאוטים</li>
        <li>סטרייט דרו ${T("open-ended", "אופן-אנדד (open-ended)")} (כמו 9-8-7-6): <b>8</b> אאוטים</li>
        <li>פלאש דרו: <b>9</b> אאוטים</li>
        <li>פלאש דרו ועוד סטרייט דרו אופן-אנדד: <b>15</b> אאוטים</li>
      </ul>
      <h3>2. מאאוטים לסיכוי לפגוע</h3>
      <p>${T("rule of 4 and 2", "כלל 4 ו-2")}: קלף אחד שנשאר, אאוטים × <b>2</b>. שני קלפים שנשארו, אאוטים × <b>4</b>.</p>
      ${numBars([["גאטשוט 4", 8, "8% · 16%"], ["אופן-אנדד 8", 16, "16% · 32%"], ["פלאש 9", 18, "18% · 36%"], ["קומבו 15", 30, "30% · 60%"]], "--good")}
      <p>כפול 4 נכון רק אם בטוח שתראה <i>את שני</i> הקלפים: כשהיריב באול-אין. אם הוא יכול להמר שוב בטרן, משתמשים בכפול 2.</p>
      <h3>3. המחיר</h3>
      <p>מהשיעור על סיכויי קופה: חצי קופה דורש 25%, שני שלישים 29%, קופה שלמה 33%.</p>
      <h3>דוגמאות</h3>
      <ul>
        <li><b>פלופ, פלאש דרו, הימור של חצי קופה.</b> צריך 25%, פוגעים ב-9 × 2 = 18%. פולד, לפי המספרים בלבד.</li>
        <li><b>אותו דבר, אבל ההימור הוא אול-אין.</b> שני הקלפים יגיעו: 9 × 4 = 36% מנצח את 25%. קול.</li>
        <li><b>טרן, פלאש דרו, הימור של רבע קופה.</b> צריך 17%, פוגעים ב-18%. קול.</li>
        <li><b>גאטשוט מול הימור של שני שלישים.</b> 8% מול 29%. פולד.</li>
      </ul>
      <p>כשפוגעים, אפשר לנצח עוד הימורים בהמשך: ${T("implied odds", "סיכויים עתידיים (implied odds)")}. בגלל זה הסולבר עושה קול עם חלק מהדרואים שחסר להם קצת.</p>
      ${thumb("אאוטים × 2 מול המחיר. כשנשאר קלף אחד, פלאש דרו משתלם מול הימור של בערך רבע קופה. מול הימורים גדולים יותר צריך סיכויים עתידיים או אול-אין.")}
      ${practice("תרגול: קול או פולד", { tab: "math", mathMode: "dec" })}` },
  { id: "ev", title: "תוחלת (EV)", blurb: "סיכוי כפול תוצאה, מחוברים: האם הקול הזה שווה את זה בממוצע?",
    body: () => `<p>${T("EV", "EV (expected value, תוחלת)")} היא מה שמהלך מרוויח <i>בממוצע</i>. לכל תוצאה: הסיכוי שלה × מה שמרוויחים או מפסידים. מחברים הכול.
      מעל אפס, המהלך מרוויח כסף לאורך זמן. מתחת לאפס, הוא מפסיד.</p>
      <h3>דוגמה: פלאש דרו, קלף אחד שנשאר</h3>
      <p>הקופה 16bb והיריב מהמר 8. אתה עושה קול על 8. אתה פוגע בערך ב-18% (9 אאוטים × 2) ומנצח 24bb: ה-16 שבקופה ועוד ה-8 שלו.
      ב-82% אתה מחטיא ומפסיד את ה-8 שלך.</p>
      ${evPic(0.18, 24, 8)}
      <p><b>EV = 0.18 × 24 − 0.82 × 8 = 4.32 − 6.56 = −2.24bb.</b> העמודה האדומה ארוכה יותר: פולד, לפי המספרים בלבד. (${T("implied odds", "סיכויים עתידיים (implied odds)")} יכולים לשנות את זה.)</p>
      <h3>אותו דרו, באול-אין</h3>
      <p>עכשיו רואים את שני הקלפים, אז פוגעים בערך ב-36%. <b>EV = 0.36 × 24 − 0.64 × 8 = 8.64 − 5.12 = +3.52bb.</b> קול.</p>
      ${evPic(0.36, 24, 8)}
      <h3>EV וסיכויי קופה הם אותו דבר</h3>
      <p>איזון פירושו EV = 0: סיכוי × 24 = (1 − סיכוי) × 8. יוצא 8 ÷ 32 = <b>25%</b>, בדיוק ה${T("pot odds", "סיכויי קופה")} שכבר מכירים.
      מנצחים בתדירות גבוהה מזה והקול הוא עם EV חיובי.</p>
      <h3>EV של בלוף</h3>
      <p>אתה מהמר 8 לתוך 12. אם הם מקפלים אתה מרוויח 12; אם הם עושים קול אתה מפסיד 8. <b>EV = אחוז הפולד × 12 − (1 − אחוז הפולד) × 8.</b> זה מאוזן כשהם מקפלים
      8 ÷ 20 = <b>40%</b> מהפעמים. באופן כללי, הימור של B לתוך קופה של P מאוזן כשהם מקפלים B ÷ (P + B) מהפעמים. השיעור על הגנה מול סי-בט משתמש באותה נוסחה מהצד השני.</p>
      <h3>EV חיובי, ובכל זאת הפסדת?</h3>
      <p>קח את הקול באול-אין מלמעלה ושחק אותו 100 פעמים. אתה מנצח 36 פעמים: 36 × 24 = 864bb. אתה מפסיד 64 פעמים: 64 × 8 = 512bb.
      בסך הכול <b>+352bb, שזה +3.52bb ליד.</b> כל יד בודדת יכולה להפסיד; מה שחשוב הוא הממוצע.</p>
      <h3>EV ב-RangeLab</h3>
      <p>אחרי הפלופ האפליקציה מראה כמה המהלך שלך עלה לך: <b>הפסד לעומת המשחק הטוב ביותר</b>. זה EV. −0.40bb אומר שהמהלך שלך מרוויח 0.40bb פחות, בממוצע, מהמהלך הטוב ביותר. 0 הוא משחק מושלם.</p>
      ${thumb("שופטים את ההחלטה, לא את התוצאה. קול טוב שהפסיד הוא עדיין קול טוב.")}
      ${practice("תרגול: קול או פולד", { tab: "math", mathMode: "dec" })}` },
  { id: "facing-3bet", title: "כשהפתיחה שלך מקבלת 3-בט", blurb: "4-בט, קול או פולד אחרי שפתחת ומישהו עושה רי-רייז.",
    body: () => {
      const a = vs3F("UTG_vs_BTN"), b = vs3F("BTN_vs_BB");
      return `<p>אתה פותח, ושחקן מאחוריך עושה 3-בט. הסולבר ממשיך לשחק בערך חצי מהידיים שפתח בהן:
      מהמושב הראשון מול 3-בט של הבאטון הוא עושה ${T("4-bet", "4-בט (4-bet)")} (רייז נוסף) ב-${a ? fq(a.fourbet) : "~15%"} וקול ב-${a ? fq(a.call) : "~50%"} מהידיים שפתח בהן.</p>
      ${vsRow("UTG_vs_BTN_3B", ["AA", "KK", "AKs", "QQ", "AKo", "TT", "A5s", "76s", "AJo", "KJo"], "UTG:")}
      <ul>
        <li><b>4-בט</b> עם הידיים הכי טובות: AA, KK, לעיתים QQ ו-AKs. הן רוצות קופה גדולה.</li>
        <li><b>קול</b> עם ידיים שמשחקות טוב אחרי הפלופ: אסים סוטד, ${T("suited connectors", "מחוברים סוטד (suited connectors)")} כמו 76s, זוגות בינוניים. כבר הכנסת 2.5bb, אז המחיר טוב.</li>
        <li><b>פולד</b> עם ידיים אופסוט חלשות כמו AJo ו-KJo. לעיתים קרובות הן ${T("dominated", "נשלטות (dominated)")}: למי שעשה 3-בט יש AQ או AK.</li>
      </ul>
      <p>הבאטון עושה קול ל-3-בט של הביג בליינד עם הרבה ידיים: יהיה לו פוזישן אחרי הפלופ.</p>
      ${thumb("מול 3-בט: 4-בט עם הידיים הכי טובות, קול עם ידיים סוטד וזוגות, פולד עם קלפים אופסוט חלשים.")}
      ${vsEx("UTG_vs_BTN_3B", "AKo", "חזקה, אבל מהמושב הראשון הסולבר ברוב המקרים עושה קול עם AKo ועושה 4-בט רק חלק מהזמן. כך ה-4-בטים שלו נשארים חזקים והריינג' של הקולים שלו מוגן.")}
      ${vsEx("UTG_vs_BTN_3B", "AJo", "יד פתיחה טובה שמשחקת רע מול 3-בט: לידיים שעושות 3-בט יש לעיתים קרובות AQ או AK. פולד.")}
      ${vsEx("BTN_vs_BB_3B", "76s", "עם פוזישן עד סוף היד, מחוברים סוטד זה קול טוב. היא עושה סטרייטים ופלאשים שמנצחים קופות גדולות.")}
      ${practice("תרגול: מול 3-בט", { mode: "vs3" })}`;
    } },
  { id: "mixing", title: "למה הסולבר מערבב", blurb: "יש ידיים שמשחקים בשתי דרכים. איך RangeLab נותן להן ציון.",
    body: () => `<p>${T("solver", "סולבר")} לפעמים משחק אותה יד בשתי דרכים: רייז ב-65% מהזמן ופולד ב-35%, למשל.
      זו ${T("mixed", "אסטרטגיה מעורבת (mixed strategy)")}. זה קורה כששני המהלכים מרוויחים כמעט אותו דבר, ואם היית משחק רק אחד מהם
      היית קל לקריאה.</p>
      <p>מבחינתך זה אומר ש<b>שני המהלכים בסדר</b>. RangeLab סופר כנכון כל מהלך שהסולבר משתמש בו לפחות ב-${PRE_MIX}% מהזמן.
      מהלכים שהסולבר משתמש בהם פחות מזה הם המקום של הטעויות האמיתיות.</p>
      <p>אחרי הפלופ, מהלך שהסולבר משתמש בו לפחות ב-${IN_MIX}% מהזמן, או המהלך הראשי שלו, נחשב נכון. מהלך נדיר יותר הוא "בסדר" כשהוא מוותר על ${EV_CLOSE}bb או פחות, וטעות כשהוא עולה יותר.</p>
      ${thumb(`אם משחק מושלם משתמש בו לפחות ב-${PRE_MIX}% מהזמן, זה בסדר. תשקיעו את תשומת הלב במהלכים שהוא אף פעם לא עושה.`)}
      ${rfiEx("UTG", "76s", "הסולבר עושה רייז עם 76s מהמושב הראשון בערך בשני שלישים מהזמן. רייז או פולד, שניהם נחשבים נכונים.")}
      ${rfiEx("UTG", "KTo", "כאן התערובת היא כמעט כולה פולד. רייז עם KTo מהמושב הראשון הוא טעות אמיתית.")}
      ${practice("תרגול: עוד אין רייז", { mode: "rfi" })}` },
  { id: "push-fold", title: "סטאק קצר: אול-אין או פולד", blurb: "עם 15bb או פחות, המהלך הטוב ביותר הוא לרוב אול-אין.",
    body: () => `<p>עם ${T("stack", "סטאק")} קצר, רייז רגיל כבר מחייב חלק גדול מהצ'יפים שלך. ${T("all-in", "אול-אין (all-in)")} מפעיל הכי הרבה לחץ על
      היריב, ואף אחד לא יכול לבלף אותך אחר כך. הטבלאות האלה מדויקות (${T("Nash", "נאש (Nash)")}): סמול בליינד נגד ביג בליינד, כל השאר עשו פולד.</p>
      <div class="pbars">${[5, 10, 15, 20].map(st => `<div class="bar"><span>${st}bb</span><div class="track"><div class="fill" style="width:${pfPct("push", st)}%"></div></div><b>${fq(pfPct("push", st))}</b></div>`).join("")}</div>
      <p>זו התדירות שבה הסמול בליינד הולך אול-אין בכל גודל סטאק. סטאק קצר יותר, יותר ידיים: עם 5bb הבליינדים הם פרס גדול לעומת מה שמסכנים.</p>
      ${pfRow(10, ["A2o", "K7o", "Q9o", "J8s", "T8o", "65s", "22", "93o"], "10bb:")}
      <p>הביג בליינד עושה קול עם פחות ידיים ממה שהסמול בליינד דוחף: מי שעושה קול מסכן את כל הסטאק ולא יכול לנצח את הבליינדים מיד.</p>
      ${thumb(`מהסמול בליינד עם 10bb, אול-אין עם בערך ${fq(pfPct("push", 10))} מהידיים: כל זוג, כל אס, כל מלך. קול לאול-אין עם פחות: בערך ${fq(pfPct("call", 10))}.`)}
      ${practice("תרגול: סטאק קצר", { mode: "pf" })}` },
  { id: "cbet", title: "הסי-בט בפלופ: מתי ובאיזה גודל", blurb: "הימורים קטנים על בורדים יבשים, יותר צ'קים והימורים גדולים על בורדים מחוברים.",
    body: () => `<p>מי שעשה רייז לפני הפלופ מהמר שוב בפלופ: ${T("c-bet", "סי-בט (c-bet, הימור המשך)")}. באיזו תדירות ובאיזה גודל, תלוי ב${T("flop texture", "בורד")} (board, הקלפים שעל השולחן).</p>
      <h3>בורדים יבשים וגבוהים: הימור קטן ותכוף</h3>
      <p>על K♠7♥2♦ למי שעשה רייז יש הרבה יותר מלכים וזוגות גדולים מאשר לביג בליינד, שהיה עושה להם 3-בט. הימור קטן מספיק כדי לקפל את הידיים החלשות.</p>
      ${flopEx("BTN_BB", "Ks7h2d", "CHECK", (sh, node) => `הבאטון מהמר בערך ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} מהריינג' שלו כאן, בעיקר בגודל הקטן.`)}
      <h3>בורדים מחוברים ובינוניים: יותר צ'קים, הימורים גדולים יותר</h3>
      <p>על 9♠8♥7♦ ריינג' הקולים של הביג בליינד פוגע חזק: סטרייטים, שני זוגות, דרואים. מי שעשה רייז עושה הרבה יותר צ'קים, ומהמר גדול עם הידיים החזקות מאוד והדרואים הטובים.</p>
      ${flopEx("BTN_BB", "9s8h7d", "CHECK", (sh, node) => `כאן הבאטון עושה צ'ק בערך עם ${fq(sh[node.a.indexOf("CHECK")])} מהריינג' שלו. השוו לבורד עם המלך למעלה.`)}
      ${thumb("בורד גבוה ויבש: הימור קטן, תכוף. בורד נמוך ומחובר: יותר צ'קים, ובהימור, הימור גדול.")}
      ${practice("תרגול: אחרי הפלופ", { mode: "post" })}` },
  { id: "defend", title: "מול סי-בט: כמה להגן", blurb: "אם מקפלים יותר מדי, כל הימור מנצח. הגנה מינימלית, מוסברת.", body: null },
  { id: "bet-size", title: "גודל הימור: קטן או גדול?", blurb: "למה הסולבר מהמר שליש קופה על חלק מהבורדים ושלושה רבעים על אחרים.",
    body: () => `<p>בתרגילי הפלופ מי שעשה רייז מקבל שני גדלים: בערך שליש מהקופה ובערך שלושה רבעים. הבחירה תלויה בכמה הריינג' כולו מקדים.</p>
      <ul>
        <li><b>הימורים קטנים</b> כשכל הריינג' שלך מקדים: מהמרים הרבה ידיים, בזול. בורדים: גבוהים, יבשים, עם זוג (K-7-2, K-K-5).</li>
        <li><b>הימורים גדולים</b> כשהריינג' שלך ${T("polarized", "פולריזד (polarized)")}: ידיים חזקות מאוד ודרואים מהמרים, ידיים בינוניות עושות צ'ק. בורדים: קלפים בינוניים מחוברים (8-7-4, 9-8-5).</li>
      </ul>
      ${flopEx("BTN_BB", "KsKh5s", "CHECK", (sh, node) => `על K-K-5 הבאטון מהמר בערך ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} מהריינג' שלו, בעיקר קטן: לביג בליינד רק לעיתים רחוקות יש כאן מלך.`)}
      ${flopEx("BTN_BB", "8s7h4d", "CHECK", (sh, node) => { const b = node.a.map((a, j) => [a, sh[j]]).filter(x => x[0].startsWith("BET")); return `על 8-7-4 הבאטון עושה צ'ק בערך ב-${fq(sh[node.a.indexOf("CHECK")])}. ההימורים שלו נוטים להיות גדולים: ${fq(b.length > 1 ? b[1][1] : 0)} מהריינג' מהמר גדול ו-${fq(b[0] ? b[0][1] : 0)} מהמר קטן.`; })}
      ${thumb("הרבה ידיים מהמרות: גודל קטן. מעט ידיים מהמרות, כולן חזקות או דרו: גודל גדול.")}
      ${practice("תרגול: אחרי צ'ק", { mode: "post", postKinds: ["vsCheck"] })}` },
  { id: "which-hands", title: "אילו ידיים מהמרות: ואליו, בלופים וצ'קים", blurb: "אותו בורד, ארבע ידיים, ארבע סיבות שונות.",
    body: () => `<p>בריינג' של הימור יש שני סוגי ידיים. ${T("value bet", "ואליו בט (value bet)")} רוצה קול מיד גרועה יותר. ${T("bluff", "בלוף (bluff)")} רוצה פולד מיד טובה יותר.
      הבלופים הכי טובים הם עם דרו (${T("semi-bluff", "סמי-בלוף (semi-bluff)")}): גם אם עושים להם קול, הם עוד יכולים להשתפר. ידיים בינוניות לרוב עושות צ'ק.</p>
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "KdQd", `טופ פייר עם ${T("kicker", "קיקר (kicker)")} טוב (המלכה, הקלף השני). מלכים ושבעות גרועים יותר יעשו קול, אז היא מהמרת בשביל ואליו, בעיקר קטן.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "JsTs", `בלי זוג, אבל שני ${T("overcard", "אוברקארדים (overcards)")} מעל השבע, סטרייט דרו ${T("backdoor draw", "בקדור (backdoor)")} ובזכות ה-K♠ שעל הבורד, גם פלאש דרו בקדור (לכל אחד צריך גם את הטרן וגם את הריבר). היא מהמרת כמעט תמיד: בלוף שעוד יכול להשתפר.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "AcQc", `אס גבוה מנצח הרבה מהידיים שהיו מקפלות להימור. משחק מושלם עושה בה צ'ק קצת יותר ממחצית מהזמן, כדי לשמור אותה כיד שיכולה לנצח ב${T("showdown", "שואודאון (showdown)")}, ומהמר קטן בשאר הזמן.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "5c4c", "סיכוי קטן לנצח בשואודאון וכמעט כלום לפגוע בו, אז היא עושה צ'ק ומוותרת. הבלופים באים מידיים עם דרואים בקדור, כמו J♠ T♠ למעלה.")}
      ${thumb("מהמרים ידיים שרוצות קול, וידיים שיכולות להשתפר. עושים צ'ק עם ידיים ששמחות לראות קלף חינם ושואודאון.")}
      ${practice("תרגול: אחרי צ'ק", { mode: "post", postKinds: ["vsCheck"] })}` },
  { id: "check-raise", title: "הצ'ק-רייז של הביג בליינד", blurb: "באיזו תדירות המגן נלחם בחזרה, ועל אילו בורדים.",
    body: () => `<p>הביג בליינד פועל ראשון אחרי הפלופ. הוא עושה צ'ק, מי שעשה רייז מהמר, ואז הוא יכול לקפל, לעשות קול או לעשות רייז: ${T("check-raise", "צ'ק-רייז (check-raise)")}.
      ידיים חזקות ודרואים טובים עושים רייז, ולכן מי שעשה רייז לא יכול להמר בחופשיות.</p>
      <p>הוא עושה הכי הרבה רייזים על <b>בורדים נמוכים ומחוברים</b> שפוגעים בריינג' הרחב שלו (שני זוגות, סטים, סטרייט דרו), והכי מעט על <b>בורדים גבוהים</b>, שבהם למי שעשה רייז יש את הזוגות הגדולים.</p>
      ${flopEx("BTN_BB", "6s5h2h", "CHECK/BET 2.000000", (sh, node) => `על 6-5-2 הביג בליינד עושה רייז בערך ב-${fq(sh[node.a.findIndex(a => a.startsWith("RAISE"))] || 0)} מהריינג' שלו מול ההימור הקטן.`)}
      ${flopEx("BTN_BB", "AsKh6d", "CHECK/BET 2.000000", (sh, node) => `על A-K-6 הוא עושה רייז רק בערך ב-${fq(sh[node.a.findIndex(a => a.startsWith("RAISE"))] || 0)}: לבאטון יש את רוב האסים והמלכים.`)}
      ${thumb("צ'ק-רייז על בורדים נמוכים ומחוברים. על בורדים עם אס או מלך גבוה, בעיקר קול או פולד.")}
      ${practice("תרגול: מול הימור", { mode: "post", postKinds: ["vsBet"] })}` },
  { id: "three-bet-pots", title: "קופות של 3-בט: מי שעשה 3-בט מוביל", blurb: "כשהביג בליינד עושה 3-בט ומקבל קול, הוא מהמר ראשון ולעיתים קרובות.",
    body: () => `<p>למי שעשה את הרייז האחרון לפני הפלופ יש את הריינג' החזק יותר, גם בלי פוזישן. כשהביג בליינד עושה 3-בט לבאטון ומקבל קול,
      הביג בליינד בדרך כלל מהמר בפלופ בעצמו.</p>
      <p>הקופה גדולה ביחס לסטאקים: בערך 22bb באמצע ובערך 89bb נשארו בכל ${T("stack", "סטאק")}. הימור קטן כבר יוצר לחץ.</p>
      ${numBars([["קופה", 22 / 111 * 100, "22bb"], ["כל סטאק", 89 / 111 * 100, "89bb"]], "--fold")}
      ${flopEx("BTN_BB_3B", "Ks7h3s", "", (sh, node) => `על K-7-3 הביג בליינד מהמר בערך ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} מהריינג' שלו.`)}
      ${flopEx("BTN_BB_3B", "9s8h5d", "", (sh, node) => `גם על 9-8-5, בורד שטוב יותר למי שעשה קול, הוא עדיין מהמר בערך ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))}, ולעיתים קרובות יותר בגודל הגדול.`)}
      ${thumb("עשית את הרייז האחרון לפני הפלופ? אתה מוביל: מהמר ראשון, ולעיתים קרובות.")}
      ${practice("תרגול: קופות של 3-בט", { mode: "post", postSpots: ["BTN_BB_3B"] })}` },
  { id: "textures", title: "בורדים עם זוג ובורדים בצורה אחת", blurb: "שני סוגי בורדים שמשנים הרבה את הסי-בט.",
    body: () => `<p><b>בורדים עם זוג</b> לעיתים רחוקות עוזרים לאחד השחקנים, אז מי שעשה רייז שומר על היוזמה ומהמר קטן. על זוג גבוה כמו K-K-5 הוא מהמר הרבה;
      על זוג בינוני כמו 9-9-2, שמתאים יותר לביג בליינד, הרבה פחות.</p>
      <p><b>בורדים בצורה אחת</b> (שלושה קלפים מאותה צורה): לכל מי שמחזיק את הצורה הזאת יש פלאש דרו, ולחלק כבר יש פלאש. הריינג'ים קרובים יותר, אז מי שעשה רייז עושה יותר צ'קים.</p>
      ${flopEx("BTN_BB", "9s9h2s", "CHECK", (sh, node) => `על 9-9-2 הבאטון מהמר בערך ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} מהריינג' שלו, כמעט הכול בגודל הקטן.`)}
      ${flopEx("BTN_BB", "Js9s3s", "CHECK", (sh, node) => `על J-9-3 כולם עלה הוא עושה צ'ק בערך ב-${fq(sh[node.a.indexOf("CHECK")])}.`)}
      ${thumb("בורד עם זוג: הימור קטן ותכוף. שלושה מאותה צורה: יותר צ'קים.")}
      ${practice("תרגול: אחרי הפלופ", { mode: "post" })}` },
  { id: "slowplay", title: "סלואו פליי: מתי להסתיר יד חזקה", blurb: "האם כדאי לעשות רק קול עם אסים כדי להכניס עוד שחקנים? מה עושה משחק מושלם.",
    body: () => `<p>${T("slowplay", "סלואו פליי (slowplay)")} פירושו לשחק יד חזקה בחולשה (לימפ, קול, צ'ק) כדי שיותר שחקנים ייכנסו או שהיריב יהמר בשבילך.
      זה נשמע חכם, אבל זה בדרך כלל עולה כסף: צ'יפ שלא הכנסת עם היד הטובה ביותר הוא צ'יפ שלא תוכל לנצח.</p>
      <h3>לפני הפלופ: כמעט אף פעם</h3>
      <p>מכל מושב חוץ מהסמול בליינד, משחק מושלם עושה רייז עם AA ו-KK בכל פעם. רייז עדיין מקבל קול מידיים גרועות יותר, שחקנים מאחוריך יכולים לעשות לך רי-רייז,
      ואם תעשה רק לימפ עם האסים שלך, אחרים ישימו לב.</p>
      ${rfiEx("UTG", "AA", "רייז בכל פעם. כשאתה הראשון לפעול וחמישה שחקנים מאחוריך, אתה רוצה קופה גדולה עם היד הטובה ביותר.")}
      <p>היוצא מן הכלל: הסמול בליינד כשכולם עשו פולד. גם בלימפים שלו צריכות להיות כמה ידיים חזקות, אחרת הביג בליינד יכול לעשות רייז לכל לימפ.</p>
      ${rfiEx("SB", "AA", "כאן משחק מושלם עושה לימפ בערך חצי מהזמן. הלימפים מוגנים: אם הביג בליינד עושה רייז, האסים שמחים לעשות רי-רייז.")}
      <h3>אחרי הפלופ: מהמרים ידיים חזקות מאוד על בורדים יבשים</h3>
      <p>על בורד יבש כמו K♠7♥2♦ כמעט שום דבר לא יכול להשיג אותך, אז צ'ק נראה חינם. אבל ליריב יש מעט ידיים שיהמרו בשבילך,
      ולכן משחק מושלם מהמר את ה${T("set", "סטים (sets)")} שלו (שלישייה עם זוג ביד).</p>
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "7s7d", "סט של שבעות. הבאטון מהמר איתו בכל פעם: מלכים ושבעות גרועים יותר ישלמו.")}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK/BET 2.000000", "2s2c", "בביג בליינד מול הימור קטן, סט לא רק עושה קול. הוא עושה רייז כדי לבנות את הקופה כל עוד יש לבאטון ידיים ששילמו.")}
      <p><b>מתי סלואו פליי הגיוני:</b> מול שחקן שמהמר יותר מדי, או כשליריב יש הרבה ידיים שיהמרו אם תעשה צ'ק. משחק מושלם עושה את זה במינונים קטנים.</p>
      ${thumb("יד חזקה? בט או רייז. סלואו פליי רק מול שחקנים שמהמרים בשבילך.")}
      ${practice("תרגול: אחרי הפלופ", { mode: "post" })}` },
  { id: "weak-players", title: "מול שחקנים חלשים יותר", blurb: "משחק מושלם הוא ברירת מחדל בטוחה. איך להתאים כששולחן משחק רע.",
    body: () => `<p>RangeLab מניח שגם היריב משחק מושלם. זו ברירת מחדל בטוחה: אף אחד לא יכול לנצח אותה לאורך זמן.
      בשולחנות אמיתיים יש המון טעויות, והרווחים הגדולים ביותר באים מהתאמה אליהן. השינויים האלה <b>לא</b> תוצאה של הסולבר; אלה עצות סטנדרטיות.
      משתמשים בהם רק אחרי שראיתם שחקן חוזר על הטעות.</p>
      <ul>
        <li><b>עושה יותר מדי קולים (${T("calling station", "קולינג סטיישן (calling station)")}):</b> מפסיקים לבלף. מהמרים ידיים טובות גדול יותר ותכוף יותר: טופ פייר מהמר שלושה סבבים.</li>
        <li><b>מקפל יותר מדי:</b> מבלפים יותר, עם סי-בטים קטנים על בורדים יבשים. מוותרים כשהוא נלחם בחזרה.</li>
        <li><b>מהמר ועושה רייז יותר מדי:</b> עושים צ'ק עם ידיים חזקות ונותנים לו להמר. עושים קול עד הסוף עם יותר ידיים בינוניות, כמו זוג אמצעי.</li>
        <li><b>משחק יותר מדי ידיים לפני הפלופ:</b> עושים רייז גדול יותר עם ידיים חזקות, ל-3bb או 4bb, ומשחקים פחות ידיים קטנות סוטד נגדו.</li>
        <li><b>טייט מדי לפני הפלופ:</b> גונבים לו את הבליינדים לעיתים קרובות יותר. כשהוא סוף סוף עושה רייז, מקפלים ידיים בינוניות.</li>
      </ul>
      ${thumb("מתחילים ממשחק מושלם. משנים <i>דבר אחד</i> כדי לתקוף את הטעות שרואים. לא בטוחים? חוזרים למשחק מושלם.")}` },
  { id: "turn-cards", title: "הטרן: אילו קלפים עוזרים למי", blurb: "קלף חדש משנה מי מקדים. איך ההימורים משתנים מקלף לקלף.",
    body: () => `<p>כששני השחקנים עושים צ'ק בפלופ, שני הריינג'ים עדיין רחבים. קלף הטרן קובע מי מרוויח. אסים ומלכים בעיקר עוזרים למי שעשה
      רייז בפריפלופ, שמחזיק יותר מהם. קלפים נמוכים ובינוניים, וקלפים שמשלימים סטרייטים ופלאשים, עוזרים למי שעשה קול, עם הזוגות הקטנים שלו,
      ${T("suited connectors", "מחוברים סוטד")} ודרואים.</p>
      <p>משחק מושלם עוקב אחרי זה: השחקן שהקלף עוזר לו מהמר עליו יותר.</p>
      ${turnEx("BTN_BB", "Ks7h3s", "", ["Ts", "9s", "5h", "Kd", "Ad"], "הביג בליינד מוביל בטרן על K♠ 7♥ 3♠", rows => `הביג בליינד מהמר בערך ${fq(rows[0][2])} על ה-10♠ אבל רק בערך ${fq(rows[rows.length - 1][2])} על ה-A♦: אסים ומלכים שייכים לבאטון.`)}
      ${turnEx("BTN_BB", "Ks7h3s", "CHECK", ["Kh", "As", "5h", "7s"], "הבאטון מהמר אחרי שהביג בליינד עושה צ'ק", rows => `הבאטון מהמר בערך ${fq(rows[0][2])} כשמגיע עוד מלך, ובערך ${fq(rows[rows.length - 1][2])} כשהטרן מזווג את ה-7.`)}
      ${thumb("בכל קלף טרן, שואלים \"למי הקלף הזה עוזר?\" לפני שמסתכלים על שני הקלפים שלך.")}
      ${practice("לשחק יד שלמה", { mode: "hand" })}` },
  { id: "full-hand", title: "טרן וריבר: הריינג'ים מצטמצמים", blurb: "איך כל פעולה מספרת משהו, ואיך עובד מצב היד השלמה.",
    body: () => `<p>כל פעולה מצמצמת ריינג'. שחקן שעושה קול להימור בפלופ לעיתים רחוקות מחזיק כלום; שחקן שעושה צ'ק פעמיים לעיתים רחוקות מחזיק יד חזקה מאוד.</p>
      <ul>
        <li><b>טרן:</b> קלפים שמשלימים דרואים עוזרים למי שעשה קול; קלפים גבוהים לרוב עוזרים למי שעשה רייז בפריפלופ.</li>
        <li><b>ריבר:</b> לא באים עוד קלפים, אז דרואים או שהושלמו או שאין להם ערך. ההימורים נהיים ${T("polarized", "פולריזד")}: ידיים חזקות מאוד ובלופים מהמרים, ידיים בינוניות עושות צ'ק.</li>
      </ul>
      ${thumb("בריבר עם יד בינונית, צ'ק. עם יד חזקה מאוד או בלי כלום, כדאי לחשוב על הימור.")}
      <p>במצב <b>יד שלמה</b> הפלופ והטרן מגיעים מחישובים שנעשו מראש. הריבר נפתר בטלפון שלך ברגע שהוא מחולק.
      היריב משחק את הקלפים שבאמת יש לו, כמו שהסולבר היה משחק.</p>
      ${practice("לשחק יד שלמה", { mode: "hand" })}` },
];
LESSONS.find(l => l.id === "defend").body = () => `<p>אם מקפלים יותר מדי, היריב יכול להמר עם כל שני קלפים ולהרוויח. הימור של B לתוך קופה P הוא
      בלוף רווחי כשמקפלים יותר מ-B ÷ (P + B) מהפעמים.</p>
      <p>מול 4bb לתוך 5.5bb (73% מהקופה) בלוף צריך שתקפלו 4 ÷ 9.5 = 42%. אז ממשיכים לשחק (קול או רייז) עם בערך <b>58%</b> מהריינג':
      ${T("minimum defense", "הגנה מינימלית (minimum defense)")}. לפי גודל ההימור:</p>
      ${numBars([["⅓ קופה", 75], ["½ קופה", 67], ["¾ קופה", 57], ["קופה שלמה", 50], ["פי 2 מהקופה", 33]], "--call")}
      <p>זו נקודת התחלה, לא חוק. הריינג' של הביג בליינד חלש יותר (הוא עושה 3-בט עם הידיים הכי טובות שלו), אז הסולבר מקפל קצת יותר ונותן לחלק מהבלופים לעבוד.
      מה שחשוב הוא <i>אילו</i> ידיים ממשיכות לשחק: זוגות, דרואים ו${T("overcard", "אוברקארדים")} עם ${T("backdoor draw", "דרואים בקדור")}, לא קלפים גבוהים אקראיים.</p>
      ${thumb("מול חצי קופה, ממשיכים לפחות עם 2 ידיים מתוך 3. מול קופה שלמה, עם חצי. ממשיכים עם הידיים שיכולות לנצח או להשתפר.")}
      ${flopEx("BTN_BB", "Ks7h2d", "CHECK/BET 4.000000", (sh, node) => { const fi = node.a.indexOf("FOLD"); return `מול ההימור הגדול על הבורד היבש הזה עם המלך הגבוה, הביג בליינד מקפל בערך ${fq(fi >= 0 ? sh[fi] : 0)} מהריינג' שלו וממשיך לשחק עם השאר.`; })}
      ${flopEx("BTN_BB", "9s8h7d", "CHECK/BET 4.000000", (sh, node) => { const fi = node.a.indexOf("FOLD"); return `על 9-8-7 הוא מקפל בערך ${fq(fi >= 0 ? sh[fi] : 0)}. כאן הרבה מהידיים שהוא ממשיך איתן הן סטרייטים, שני זוגות וסטרייט דרואים, ולכן הוא גם עושה יותר רייזים.`; })}
      ${practice("תרגול: מול הימור", { mode: "post", postKinds: ["vsBet"] })}`;

function renderLearn() {
  const id = location.hash.split("/")[1], lesson = LESSONS.find(l => l.id === id), box = $("#learnBody");
  document.querySelectorAll("#learnSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === "lessons"));
  if (id === "hands" && HANDS.length) { if (window.RP_READY) renderHands(location.hash.split("/")[2]); return; }   // replay.js, loaded after this file
  if (!lesson) {
    $("#learnTitle").textContent = "למידה"; $("#learnSub").hidden = false;
    box.innerHTML = (HANDS.length ? `<a class="handscard" href="#learn/hands"><b>ידיים לדוגמה</b><small>לראות ידיים מתפתחות סבב אחר סבב: הקלפים של כל שחקן, הסיכוי שלו לנצח, ומה עושה משחק מושלם.</small></a>` : "")
      + `<ol class="lessons">${LESSONS.map((l, i) => `<li><a href="#learn/${l.id}"><span class="ln">${i + 1}</span><span><b>${l.title}</b><small>${l.blurb}</small></span></a></li>`).join("")}</ol>`;
    return;
  }
  const i = LESSONS.indexOf(lesson), next = LESSONS[i + 1];
  $("#learnTitle").textContent = lesson.title; $("#learnSub").hidden = true;
  box.innerHTML = `<a class="back" href="#learn">‹ כל השיעורים</a><article class="lesson">${lesson.body()}</article>`
    + (next ? `<a class="nextlesson" href="#learn/${next.id}">הבא: ${next.title} ›</a>` : "");
}
$("#learnBody").addEventListener("click", e => {
  const b = e.target.closest(".practice"); if (!b) return;
  const set = JSON.parse(b.dataset.set);
  if (set.tab) { if (set.mathMode) S.mathMode = set.mathMode; save(); location.hash = "#" + set.tab; return; }
  if (set.mode === "hand" && !(window.FH && FH.index)) set.mode = "post";
  if (set.postKinds) S.postKinds = set.postKinds.filter(k => POST_KINDS_PRESENT.includes(k));
  if (set.postSpots) S.postSpots = set.postSpots.filter(k => POST_SPOTS_PRESENT.includes(k));
  if (!S.postSpots.length) S.postSpots = POST_SPOTS_PRESENT.slice();
  if (!S.postKinds.length) S.postKinds = POST_KINDS_PRESENT.slice();
  location.hash = "#train"; startDrill(set.mode);
});
$("#learnSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b && b.dataset.m === "charts") location.hash = "#charts"; else if (b) location.hash = "#learn"; });
$("#chartsSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b && b.dataset.m === "lessons") location.hash = "#learn"; });
if ((location.hash.slice(1).split("/")[0]) === "learn") renderLearn();
