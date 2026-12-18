// ===== Example hands: replays of frozen hands (HANDS, written by hands/freeze.js from hands/*.json) =====
// Learn → Example hands. Teaching hands (heads-up) show the solver's mix and the actor's chance against the
// opponent's range; famous tournament hands show every player's cards and win % only. Nothing is computed here.
const RP_SIX = ["UTG", "HJ", "CO", "BTN", "SB", "BB"];
const RP_NINE = ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"];
const RP_STREET_N = { pre: 0, flop: 3, turn: 4, river: 5 };
const RP_FAMOUS_NOTE = "יד מטורניר: אין השוואה לסולבר (הרבה שחקנים, סטאקים קצרים, פרסי כסף).";
let rpStep = 0, rpId = "";

const rpCards = s => (s.match(/../g) || []).map(cardOf);
const rpSeatWord = s => SEAT_NAME[s] ? SEAT_NAME[s].replace(/ \(.*\)/, "") : s;
const rpUnit = h => h.unit === "M" ? "M" : "bb";   // famous hands with unreported blinds are in millions of chips
const rpWho = (h, seat) => { const s = h.seats.find(x => x.seat === seat); return s && s.name ? `${s.name} (${seat})` : seat; };
// the table's seat positions: the app's six slots, or nine evenly round the oval for a full-ring hand
function rpSlots(n) {
  if (n === 6) return SLOTS;
  return Array.from({ length: n }, (_, k) => { const a = (90 + k * 360 / n) * Math.PI / 180; return [50 + 44 * Math.cos(a), 48.5 + 41.5 * Math.sin(a)]; });
}
function rpActionText(h, st) {
  if (st.action === "deal") {                           // everyone is all in: the board runs out
    const c = rpCards(h.board), cards = st.street === "flop" ? c.slice(0, 3) : st.street === "turn" ? c.slice(3, 4) : c.slice(4, 5);
    return `${STREET_NAME[st.street]}: ${cardsLtr(cards, " ")}.`;
  }
  const who = rpWho(h, st.actor), [w, x] = st.action.split(" ");
  return w === "fold" ? `${who}: פולד.` : w === "check" ? `${who}: צ'ק.` : w === "call" ? `${who}: קול.`
    : w === "allin" ? `${who}: אול-אין.` : w === "bet" ? `${who}: בט ${x}${rpUnit(h)}.` : `${who}: רייז ל-${x}${rpUnit(h)}.`;
}
function rpTableHTML(h, st) {
  // heads-up: just the two players, the small blind is the button
  // full ring: only the seats in the hand, spread round the oval (a table of 7+ uses smaller seats, see .rp-table.many)
  const ring = h.headsUp ? h.seats.map(s => s.seat) : h.seats.every(s => RP_SIX.includes(s.seat)) ? RP_SIX
    : RP_NINE.filter(x => h.seats.some(s => s.seat === x)), slots = rpSlots(ring.length);
  const focus = ring.indexOf(h.seats[0].seat), top = Math.max(...Object.values(st.eq));
  let html = `<div class="oval"></div>`;
  ring.forEach((seat, i) => {
    const slot = slots[(i - focus + ring.length) % ring.length], pl = h.seats.find(s => s.seat === seat);
    const out = !pl || st.folded.includes(seat), eq = st.eq[seat];
    let under = "";
    if (pl) {
      under = `<span class="vcards" dir="ltr">${rpCards(pl.cards).map(cardHTML).join("")}</span>`;
      if (!out) under += `<span class="eqbar${eq === top ? " lead" : ""}"><em>${eq}%</em><i><b style="width:${eq}%"></b></i></span>`;
    } else under = `<span class="st"></span>`;
    html += `<div class="seat ${out ? "folded" : "live"}${seat === st.actor ? " acting" : ""}" style="left:${slot[0]}%;top:${slot[1]}%">`
      + `<div class="disc"><b>${seat}</b>${pl ? `<small>${pl.name ? pl.name.split(" ").slice(-1)[0] : pl.stack + rpUnit(h)}</small>` : ""}</div>${under}</div>`;
    if (seat === (h.headsUp ? "SB" : "BTN")) html += `<div class="dealer" style="left:${slot[0] + (slot[0] <= 50 ? 10 : -10)}%;top:${slot[1]}%">D</div>`;   // beside the disc: the cards sit under it
  });
  html += `<div class="pot">קופה<b>${+st.pot.toFixed(2)}${rpUnit(h)}</b></div>`;
  const board = rpCards(h.board).slice(0, RP_STREET_N[st.street]);
  if (board.length) html += `<div class="board" dir="ltr">${board.map(cardHTML).join("")}</div>`;
  return html;
}
function rpInfoHTML(h, st, i) {
  let html = `<p class="rp-act">${st.action === "deal" ? `<b>אול-אין</b>, ${rpActionText(h, st)}` : `<b>${STREET_NAME[st.street]}:</b> ${rpActionText(h, st)}`}${st.mistake ? ' <em class="g-bad">טעות</em>' : ""}</p>`;
  if (h.kind === "famous") html += `<p class="rp-note">${RP_FAMOUS_NOTE}</p>`;
  else if (st.solver) {
    html += `<p class="rp-solver">סולבר: ${st.solver.filter(r => r[1] >= 1 || r[2]).sort((a, b) => b[1] - a[1])
      .map(r => r[2] ? `<b>${r[0]} ${r[1]}%</b>` : `${r[0]} ${r[1]}%`).join(" · ")}</p>`;
    if (st.rangeEq !== undefined) {
      const opp = h.seats.find(s => s.seat !== st.actor).seat;
      html += `<p class="rp-view">נקודת המבט של ${st.actor}: ${st.rangeEq}% מול הריינג' של ה${rpSeatWord(opp)}${st.need ? ` · צריך ${st.need}% כדי לעשות קול` : ""}</p>`;
    }
  }
  html += `<p class="rp-text">${st.text}</p>`;
  if (i === h.steps.length - 1) {
    if (h.kind === "famous") html += `<p class="rp-src">מקורות: ${h.sources.map((u, k) => `<a href="${u}" target="_blank" rel="noopener">${k + 1}</a>`).join(", ")}</p>`;
    const links = [];
    if (h.lesson && LESSONS.some(l => l.id === h.lesson)) links.push(`<a class="chip" href="#learn/${h.lesson}">שיעור: ${LESSONS.find(l => l.id === h.lesson).title}</a>`);
    if (h.drill) links.push(practice("לתרגל את זה", { mode: h.drill }));
    if (links.length) html += `<div class="rp-links">${links.join("")}</div>`;
  }
  return html;
}
function rpRender() {
  const h = HANDS.find(x => x.id === rpId); if (!h) return;
  const st = h.steps[rpStep], n = h.steps.length;
  $("#learnBody").innerHTML = `<a class="back" href="#learn/hands">‹ כל הידיים לדוגמה</a>`
    + `<div class="rp-head"><small>${h.kind === "famous" ? `${h.event}${h.blinds ? ` · בליינדים ${h.blinds}` : ""}` : h.level}</small></div>`
    + `<div class="table rp-table${h.seats.length > 6 ? " many" : ""}">${rpTableHTML(h, st)}</div>`
    + `<div class="rp-ctl"><button class="chip" id="rpBack" ${rpStep === 0 ? "disabled" : ""}>‹ אחורה</button><span id="rpStep">שלב ${rpStep + 1}/${n}</span><button class="chip" id="rpNext" ${rpStep === n - 1 ? "disabled" : ""}>הבא ›</button></div>`
    + `<div class="rp-info">${rpInfoHTML(h, st, rpStep)}</div>`;
}
function renderHands(id) {
  const h = HANDS.find(x => x.id === id);
  $("#learnSub").hidden = true;
  if (!h) {
    rpId = ""; $("#learnTitle").textContent = "ידיים לדוגמה";
    const group = (kind, name) => { const at = x => { const i = LESSONS.findIndex(l => l.id === x.lesson); return i < 0 ? 99 : i; }, l = HANDS.filter(x => x.kind === kind).sort((a, b) => at(a) - at(b)); return l.length ? `<h2 class="rp-group">${name}</h2><ol class="lessons">${l.map((x, i) =>
      `<li><a href="#learn/hands/${x.id}"><span class="ln">${i + 1}</span><span><b>${x.title}</b><small>${x.kind === "famous" ? x.event : x.level}</small></span></a></li>`).join("")}</ol>` : ""; };
    $("#learnBody").innerHTML = `<a class="back" href="#learn">‹ כל השיעורים</a>` + group("teaching", "ידיים ללימוד") + group("famous", "ידיים מפורסמות");
    return;
  }
  if (rpId !== id) { rpId = id; rpStep = 0; }
  $("#learnTitle").textContent = h.title;
  rpRender();
}
$("#learnBody").addEventListener("click", e => {
  const b = e.target.closest("#rpBack, #rpNext"); if (!b || b.disabled) return;
  const h = HANDS.find(x => x.id === rpId); if (!h) return;
  rpStep = Math.max(0, Math.min(h.steps.length - 1, rpStep + (b.id === "rpNext" ? 1 : -1)));
  rpRender();
  const nb = $(b.id === "rpNext" && rpStep < h.steps.length - 1 ? "#rpNext" : b.id === "rpBack" && rpStep > 0 ? "#rpBack" : "#rpStep");
  if (nb && nb.focus) nb.focus({ preventScroll: true });
});
document.addEventListener("keydown", e => {
  if (!rpId || !location.hash.startsWith("#learn/hands/") || e.target.closest("input, textarea")) return;
  if (e.key === "ArrowLeft") { const b = $("#rpNext"); if (b && !b.disabled) b.click(); }
  if (e.key === "ArrowRight") { const b = $("#rpBack"); if (b && !b.disabled) b.click(); }
});
var RP_READY = true;
if (location.hash.startsWith("#learn/hands")) renderLearn();
