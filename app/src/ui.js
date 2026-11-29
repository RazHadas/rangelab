// ===== Short-stack data (heads-up Nash, SB vs BB, no antes) =====
const PF_STACKS = [5, 8, 10, 12, 15, 20];
const PF_CLOSE = 0.08; // bb; closer than this, both plays count as fine
const pfEV = (role, st, key) => NASH[st][role][ALL_KEYS.indexOf(key)];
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
  return { pre: { n: 0, c: 0 }, eq: { n: 0, c: 0 }, odds: { n: 0, c: 0 },
    pos: Object.fromEntries(POSITIONS.map(p => [p, { n: 0, c: 0 }])),
    vs: Object.fromEntries(VS_SPOTS.map(x => [x.id, { n: 0, c: 0 }])),
    pf: Object.fromEntries(PF_STACKS.map(x => [x, { n: 0, c: 0 }])),
    post: { ip: { n: 0, c: 0 }, vsS: { n: 0, c: 0 }, vsL: { n: 0, c: 0 }, vsCR: { n: 0, c: 0 } }, miss: {} };
}
function freshState() {
  return { mode: "rfi", positions: POSITIONS.slice(), vsSpots: VS_SPOTS.map(x => x.id), chartMode: "rfi", chartPos: "BTN", chartVs: "BB_vs_BTN",
    welcomed: false, tips: true, tipCount: 0, vsTips: true, vsTipCount: 0, pfTips: true, pfTipCount: 0, postTips: true, postTipCount: 0,
    postRoles: ["ip", "bb"],
    pfRoles: ["push", "call"], pfStacks: PF_STACKS.slice(), chartPf: "push", chartStack: 10,
    buildMode: "rfi", buildPos: "BTN", buildVs: "BB_vs_BTN", buildBest: {}, mathMode: "eq",
    daily: { last: "", streak: 0, best: 0 }, stats: freshStats() };
}
let S = freshState();
try {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw) {
    const d = JSON.parse(raw); S = Object.assign(freshState(), d);
    S.stats = Object.assign(freshStats(), d.stats || {});
    S.stats.vs = Object.assign(freshStats().vs, S.stats.vs || {});
    S.stats.pos = Object.assign(freshStats().pos, S.stats.pos || {});
    S.stats.pf = Object.assign(freshStats().pf, S.stats.pf || {});
    S.stats.post = Object.assign(freshStats().post, S.stats.post || {});
  }
} catch (e) {}
function sanitizeState() {
  const vsIds = VS_SPOTS.map(x => x.id);
  const keep = (list, valid) => { const v = Array.isArray(list) ? list.filter(x => valid.includes(x)) : []; return v.length ? v : valid.slice(); };
  const one = (v, valid, def) => valid.includes(v) ? v : def;
  S.positions = keep(S.positions, POSITIONS);
  S.vsSpots = keep(S.vsSpots, vsIds);
  S.pfRoles = keep(S.pfRoles, ["push", "call"]);
  S.pfStacks = keep(S.pfStacks, PF_STACKS);
  S.postRoles = keep(S.postRoles, ["ip", "bb", "cr"]);
  S.mode = one(S.mode, ["rfi", "vs", "pf", "post"], "rfi");
  S.chartMode = one(S.chartMode, ["rfi", "vs", "pf"], "rfi");
  S.chartPos = one(S.chartPos, POSITIONS, "BTN");
  S.chartVs = one(S.chartVs, vsIds, "BB_vs_BTN");
  S.chartPf = one(S.chartPf, ["push", "call"], "push");
  S.chartStack = one(S.chartStack, PF_STACKS, 10);
  S.buildMode = one(S.buildMode, ["rfi", "vs"], "rfi");
  S.buildPos = one(S.buildPos, POSITIONS, "BTN");
  S.buildVs = one(S.buildVs, vsIds, "BB_vs_BTN");
  S.mathMode = one(S.mathMode, ["eq", "odds"], "eq");
  S.theme = one(S.theme, ["light", "dark"], "");
  if (!S.daily || typeof S.daily !== "object") S.daily = freshState().daily;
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
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }
function bump(b, ok) { b.n++; if (ok) b.c++; }

const $ = s => document.querySelector(s);
const SUIT_CH = ["♠", "♥", "♦", "♣"], SUIT_CLS = ["sp", "he", "di", "cl"];
function cardHTML(c) {
  const r = RANKS[c >> 2], s = c & 3;
  return `<div class="card ${SUIT_CLS[s]}"><span class="cr">${r === "T" ? "10" : r}</span><span class="cs">${SUIT_CH[s]}</span></div>`;
}
const T = (id, label) => `<button class="term" data-t="${id}">${label || id}</button>`;

// ===== Plain words =====
const RANK_NAME = { A: "Ace", K: "King", Q: "Queen", J: "Jack", T: "Ten", 9: "Nine", 8: "Eight", 7: "Seven", 6: "Six", 5: "Five", 4: "Four", 3: "Three", 2: "Two" };
const RANK_PLURAL = { A: "Aces", K: "Kings", Q: "Queens", J: "Jacks", T: "Tens", 9: "Nines", 8: "Eights", 7: "Sevens", 6: "Sixes", 5: "Fives", 4: "Fours", 3: "Threes", 2: "Twos" };
function handWords(key) {
  if (key.length === 2) return `a pair of ${RANK_PLURAL[key[0]]}`;
  return `${RANK_NAME[key[0]]} and ${RANK_NAME[key[1]]}, ${key[2] === "s" ? "same suit" : "different suits"}`;
}
const SEAT_NAME = { UTG: "first seat (UTG)", HJ: "Hijack (HJ)", CO: "Cutoff (CO)", BTN: "Button (BTN)", SB: "Small Blind (SB)", BB: "Big Blind (BB)" };
const SEAT_TIP = {
  UTG: "first to act. 5 players after you, so play only strong hands.",
  HJ: "4 players after you. Still play fairly tight.",
  CO: "3 players after you. You can open more hands.",
  BTN: "the dealer seat. You act last after the flop. Open the most hands here.",
  SB: "you already put in 0.5bb. After the flop you act first, which is a disadvantage.",
  BB: "you already put in 1bb, so calling is cheap."
};
const VS_REASON = {
  BTN_vs_UTG: "UTG plays only strong hands. Re-raise just your best ones. Call good hands, because you act last after the flop.",
  BTN_vs_CO: "You act last after the flop, so calling is good with pairs and connected same-suit cards.",
  SB_vs_BTN: "You’ll act first after the flop, and the Big Blind can still raise behind you. So don’t call here: re-raise or fold.",
  BB_vs_UTG: "Calling is cheap, but UTG plays only strong hands. Defend only good hands.",
  BB_vs_BTN: "A call costs only 1.5bb more, and the Button raises with many weak hands. So you defend a lot."
};
const spotLabel = id => id.replace("_vs_", " vs ");

// ===== Word list =====
const GLOSSARY = [
  ["Seats", null],
  ["UTG", "“Under the Gun.” First to act before the flop. Play your tightest here."],
  ["HJ", "Hijack. The second seat to act."],
  ["CO", "Cutoff. The seat just before the Button."],
  ["BTN", "Button, the dealer seat. Acts last after the flop. The best seat."],
  ["SB", "Small Blind. Must put in 0.5bb before the cards come. Acts first after the flop."],
  ["BB", "Big Blind. Must put in 1bb before the cards come. Acts last before the flop."],
  ["Basics", null],
  ["bb", "Big blind. The unit for bets and stacks. In a $1/$2 game, 1bb is $2."],
  ["100bb", "Each player has 100 big blinds in chips. The normal online starting stack."],
  ["6-max", "A table with up to six players."],
  ["preflop", "The first round of betting, before any cards are on the table. Then come the flop (3 cards), turn (1 card) and river (1 card)."],
  ["open", "Making the first raise when everyone before you folded."],
  ["call", "Putting in the same amount as the bet, without raising."],
  ["fold", "Giving up the hand. You lose only what you already put in."],
  ["3-bet", "A re-raise before the flop, after someone already raised."],
  ["limp", "Just calling the big blind when nobody raised. Good players almost never do this."],
  ["position", "Acting after your opponent. You see what they do before you decide, which is a big edge."],
  ["all-in", "Betting all your chips. Also called a push or a shove."],
  ["push/fold", "With a short stack (about 20bb or less), the best play is often to go all-in or fold, with nothing in between."],
  ["Nash", "A strategy pair where neither player can win more by changing their play. The short-stack charts here are exact Nash charts."],
  ["EV", "Expected value: how much a play wins or loses on average, in bb. +0.4bb means the play earns 0.4bb more than the other option, on average."],
  ["Hand names", null],
  ["suited", "Same suit, marked with s. AKs is Ace and King of the same suit."],
  ["offsuit", "Different suits, marked with o. AKo is Ace and King of different suits."],
  ["T", "Ten. Written as T so every hand name stays short."],
  ["combos", "How many exact card pairs make a hand. A pair has 6, a same-suit hand 4, a different-suit hand 12."],
  ["Strategy", null],
  ["GTO", "“Game Theory Optimal.” A way of playing that opponents can’t take advantage of, worked out by computer programs."],
  ["solver", "A program that works out the GTO play, such as TexasSolver."],
  ["mixed", "A hand that’s close: strong players sometimes play it one way and sometimes the other. Both count as correct."],
  ["Math", null],
  ["equity", "Your chance to win if all the cards were dealt now."],
  ["pot odds", "How much chance to win you need for a call to pay off. Call ÷ total pot after your call."],
  ["outs", "Cards still in the deck that would make your hand."],
  ["rule of 4 and 2", "Quick math: outs × 4 on the flop, outs × 2 on the turn, gives your rough chance to hit."],
  ["After the flop", null],
  ["c-bet", "“Continuation bet.” The player who raised before the flop bets again on the flop."],
  ["flop texture", "What the three flop cards look like together. Dry: unconnected, different suits (K♠7♦2♣). Wet: connected or same suit, with many draws (9♥8♥6♣)."],
  ["top pair", "One of your cards pairs the highest card on the board."],
  ["overpair", "A pocket pair higher than every card on the board, like QQ on J♠7♦2♣."],
  ["draw", "A hand that isn’t strong yet but can become strong on the next card, like four cards to a flush."],
  ["check-raise", "Checking, then raising after the opponent bets. It shows strength: a strong hand or a big draw."]
];
function renderGlossary() {
  $("#glossList").innerHTML = GLOSSARY.map(([t, d]) => d === null ? `<h3>${t}</h3>`
    : `<div class="gterm" id="g-${t.replace(/\W/g, "_")}"><b>${t}</b><p>${d}</p></div>`).join("");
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
const isVs = () => S.mode === "vs";
const TIPK = { rfi: ["tips", "tipCount"], vs: ["vsTips", "vsTipCount"], pf: ["pfTips", "pfTipCount"], post: ["postTips", "postTipCount"] };
const tipsOn = () => S[TIPK[S.mode][0]];
function renderTop() {
  $("#scorePill").innerHTML = session.n ? `<b>${session.c}</b>/${session.n} right` : "0 hands";
  $("#tipsBtn").setAttribute("aria-pressed", tipsOn());
  document.querySelectorAll("#modeSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.mode));
  const chip = (group, val, label, on) => `<button class="chip ${on ? "on" : ""}" data-g="${group}" data-p="${val}" aria-pressed="${on}">${label}</button>`;
  let h = `<span>Practice:</span>`;
  if (S.mode === "post") {
    h += chip("postRoles", "ip", "BTN after a check", S.postRoles.includes("ip")) + chip("postRoles", "bb", "BB facing a bet", S.postRoles.includes("bb"))
      + (HAS_CR ? chip("postRoles", "cr", "BTN vs check-raise", S.postRoles.includes("cr")) : "");
  } else if (S.mode === "pf") {
    h += chip("pfRoles", "push", "SB all-in", S.pfRoles.includes("push")) + chip("pfRoles", "call", "BB call", S.pfRoles.includes("call"));
    h += PF_STACKS.map(x => chip("pfStacks", x, x + "bb", S.pfStacks.includes(x))).join("");
  } else if (isVs()) h += VS_SPOTS.map(x => chip("vsSpots", x.id, spotLabel(x.id), S.vsSpots.includes(x.id))).join("");
  else h += POSITIONS.map(p => chip("positions", p, p, S.positions.includes(p))).join("");
  $("#filter").innerHTML = h;
  renderDailyCard();
}
$("#filter").addEventListener("click", e => {
  const b = e.target.closest("[data-g]"); if (!b) return;
  const key = b.dataset.g, p = key === "pfStacks" ? +b.dataset.p : b.dataset.p;
  if (S[key].includes(p)) { if (S[key].length > 1) S[key] = S[key].filter(x => x !== p); } else S[key].push(p);
  save(); renderTop();
});
$("#modeSeg").addEventListener("click", e => {
  const b = e.target.closest("[data-m]"); if (!b || b.dataset.m === S.mode) return;
  S.mode = b.dataset.m; save(); renderTop(); nextSpot();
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
const chipPos = slot => slot === SLOTS[0] ? [72, 72] : lerp(slot, CENTER, 0.42);
function dealerHTML(slot) {
  const d = slot === SLOTS[0] ? [28, 72] : lerp(slot, CENTER, 0.3), dx = slot === SLOTS[0] ? 0 : slot[0] < 50 ? 6 : -6, dy = slot === SLOTS[0] ? 0 : -5;
  return `<div class="dealer" style="left:${d[0] + dx}%;top:${d[1] + dy}%">D</div>`;
}
function renderTable() {
  if (spot.post) { $("#table").innerHTML = postTableHTML(POST[spot.flop], spot.role, spot.combo); return; }
  const hi = SEATS.indexOf(spot.pos), op = spot.vs ? VS[spot.vs].opener : spot.pf && spot.role === "call" ? "SB" : null;
  const stack = spot.pf ? spot.stack : 100;
  let html = `<div class="oval"></div>`, pot = 0;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6];
    const isHero = i === hi, isOp = s === op;
    const state = isHero ? "hero" : isOp ? "opener" : i < hi ? "folded" : "";
    const label = isHero ? "You" : isOp ? (spot.pf ? "All-in" : "Raised") : i < hi ? "Folded" : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${stack}bb</small></div><span class="st">${label}</span></div>`;
    let bet = isOp ? (spot.pf ? stack : 2.5) : s === "SB" ? 0.5 : s === "BB" ? 1 : 0;
    if (bet) {
      pot += bet;
      const p = chipPos(slot);
      html += `<div class="bet ${isOp ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${bet}</div>`;
    }
    if (s === "BTN") { html += dealerHTML(slot); }
  });
  html += `<div class="pot">Pot<b>${pot}bb</b></div>`;
  html += `<div class="herocards">${spot.cards.map(cardHTML).join("")}</div>`;
  $("#table").innerHTML = html;
}
function renderTip() {
  const box = $("#tip");
  if (!tipsOn() || !spot || answered) { box.hidden = true; return; }
  box.hidden = false;
  if (spot.post) {
    box.innerHTML = isCR(spot.role)
      ? `<p><b>Check-raise</b>: the Big Blind checked, you bet, and now they raised. A ${T("check-raise")} usually means a strong hand or a big ${T("draw")}.</p><p>Calling costs ${+toCall(spot.role).toFixed(2)}bb more. You can fold, call, or raise again.</p>`
      : spot.role === "ip"
      ? `<p><b>After the flop</b>: the Button raised, the Big Blind called. Three cards are out and the Big Blind checked to you.</p><p>Betting now is a ${T("c-bet")}. Small bets work on dry boards, big bets with strong hands and good ${T("draw", "draws")}.</p>`
      : `<p><b>After the flop</b>: you called the Button’s raise and checked. The Button bet ${betAmt(spot.role)}bb into ${POST_POT}bb.</p><p>${T("pot odds", "Pot odds")}: you need to win about ${Math.round(betAmt(spot.role) / (POST_POT + 2 * betAmt(spot.role)) * 100)}% of the time for a call to pay off.</p>`;
    return;
  }
  let h = `<p><b>${spot.pos}</b>: ${SEAT_TIP[spot.pos]}</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`;
  if (spot.vs) h += `<p>${T("call", "Call")} = match the raise. ${T("3-bet")} = raise again.</p>`;
  if (spot.pf) h = `<p><b>Short stack</b>: you have only ${spot.stack}bb. With so few chips, the best play is ${T("all-in")} or fold.</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`
    + (spot.role === "call" ? `<p>The Small Blind went all-in. Calling risks your whole stack.</p>` : "");
  box.innerHTML = h;
}
function renderActions() {
  let h;
  if (spot.post) {
    const node = postNode(POST[spot.flop], spot.role), facing = facingOf(spot.role);
    h = node.a.map((a, i) => { const [name, sub, color] = actLabel(a, facing);
      const cls = color === "--fold" ? "fold" : color === "--call" ? "call" : color === "--close" ? "small" : "raise";
      return `<button class="act ${cls}" data-a="${i}">${name}${sub ? `<small>${sub}</small>` : ""}</button>`; }).join("");
    $("#keysHint").textContent = "Keys: " + node.a.map((a, i) => `${i + 1} ${actLabel(a, facing)[0].toLowerCase()}`).join(", ");
    $("#actions").className = "actions" + (node.a.length === 3 ? " three" : "");
    $("#actions").innerHTML = h;
    return;
  }
  if (spot.pf) {
    h = spot.role === "push"
      ? `<button class="act fold" data-a="F">Fold</button><button class="act raise" data-a="A">All-in<small>${spot.stack}bb</small></button>`
      : `<button class="act fold" data-a="F">Fold</button><button class="act call" data-a="A">Call<small>${spot.stack - 1}bb more</small></button>`;
    $("#keysHint").textContent = spot.role === "push" ? "Keys: F fold, A all-in" : "Keys: F fold, C call";
  } else if (spot.vs) {
    const sp = VS[spot.vs], cost = sp.hero === "BB" ? 1.5 : sp.hero === "SB" ? 2 : 2.5;
    h = `<button class="act fold" data-a="F">Fold</button><button class="act call" data-a="C">Call<small>${cost}bb more</small></button><button class="act raise" data-a="3">3-bet<small>to ${sp.threeTo}bb</small></button>`;
    $("#keysHint").textContent = "Keys: F fold, C call, R 3-bet";
  } else {
    h = `<button class="act fold" data-a="F">Fold</button><button class="act raise" data-a="R">Raise<small>to ${spot.pos === "SB" ? 3 : 2.5}bb</small></button>`;
    $("#keysHint").textContent = "Keys: F fold, R raise";
  }
  $("#actions").className = "actions" + (spot.vs && !spot.pf ? " three" : "");
  $("#actions").innerHTML = h;
}
$("#actions").addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b) answer(b.dataset.a); });

function makeSpot(mode) {
  if (mode === "post") return samplePost(S.postRoles);
  if (mode === "vs") { const v = sampleVs(S.vsSpots); return { vs: v.id, pos: VS[v.id].hero, key: v.key }; }
  if (mode === "pf") { const p = samplePf(S.pfRoles, S.pfStacks); return { pf: true, role: p.role, stack: p.stack, pos: p.role === "push" ? "SB" : "BB", key: p.key }; }
  return sampleSpot(S.positions);
}
function dailySpot() {
  const seed = +dayStr().replace(/-/g, "");
  return withSeed(seed, () => {
    const t = Math.random();
    let sp;
    if (t < 0.4) sp = sampleSpot(POSITIONS);
    else if (t < 0.75) { const v = sampleVs(VS_SPOTS.map(x => x.id)); sp = { vs: v.id, pos: VS[v.id].hero, key: v.key }; }
    else { const p = samplePf(["push", "call"], PF_STACKS); sp = { pf: true, role: p.role, stack: p.stack, pos: p.role === "push" ? "SB" : "BB", key: p.key }; }
    sp.cards = cardsForKey(sp.key); sp.daily = true; return sp;
  });
}
function renderDailyCard() {
  const done = S.daily.last === dayStr(), c = $("#dailyCard");
  c.className = "daily" + (done ? " done" : "");
  c.innerHTML = `<span class="dicon">${done ? "✓" : "★"}</span><span><b>Today’s hand</b><small>${S.daily.streak ? `Streak: ${S.daily.streak} day${S.daily.streak > 1 ? "s" : ""}` : "One hand a day builds a streak"}</small></span><span class="go">${done ? "Done" : "Play"}</span>`;
}
$("#dailyCard").onclick = () => { if (location.hash !== "#train" && location.hash !== "") location.hash = "#train"; showSpot(dailySpot(), "Today’s hand"); };
function nextSpot() {
  handNo++;
  if (tipsOn()) {
    const [a, b] = TIPK[S.mode];
    S[b]++; if (S[b] > TIP_HANDS) S[a] = false;
    save();
  }
  const fits = q => S.mode === "post" ? q.post && S.postRoles.includes(roleGroup(q.role)) : q.post ? false : S.mode === "vs" ? q.vs && S.vsSpots.includes(q.vs) : S.mode === "pf" ? q.pf && S.pfRoles.includes(q.role) && S.pfStacks.includes(q.stack) : !q.vs && !q.pf && S.positions.includes(q.pos);
  const di = reviewQ.findIndex(q => q.due <= handNo && fits(q));
  if (di >= 0) { const q = reviewQ.splice(di, 1)[0]; const sp = Object.assign({}, q); sp.cards = cardsForKey(sp.key); showSpot(sp, "Second try at a past mistake"); return; }
  const sp = makeSpot(S.mode); sp.cards = cardsForKey(sp.key); showSpot(sp, "");
}
function showSpot(sp, tag) {
  spot = sp; answered = false;
  renderTop(); renderTable();
  $("#reviewTag").hidden = !tag; $("#reviewTag").textContent = tag;
  $("#situation").textContent = spot.post
    ? (spot.role === "ip" ? "The Big Blind checked. Your turn." : isCR(spot.role) ? `You bet ${crParts(spot.role)[0]}bb. The Big Blind check-raised to ${crParts(spot.role)[1]}bb.` : `The Button bet ${betAmt(spot.role)}bb. Your turn.`)
    : spot.pf
    ? (spot.role === "push" ? `You have ${spot.stack}bb. Everyone folded to you.` : `The SB went all-in for ${spot.stack}bb.`)
    : spot.vs ? `${VS[spot.vs].opener} raised to 2.5bb. Your turn.` : SEATS.indexOf(spot.pos) === 0 ? "You’re first. What do you do?" : "Everyone folded to you.";
  renderTip(); renderActions();
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
}

function stratRows(rows, chosen) {
  return rows.map(([id, name, color, share]) => {
    const word = share === 1 ? "Always" : share === 0 ? "Never" : "Sometimes";
    return `<div class="srow ${id === chosen ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${share * 100}%;background:var(${color})"></i></div><em>${word}</em></div>`;
  }).join("");
}
function answer(choice) {
  if (answered) return; answered = true;
  if (spot.post) { postAnswer(+choice); return; }
  const vs = spot.vs;
  let allowed, rows, best, reason, evText = "";
  if (spot.pf) {
    const ev = pfEV(spot.role, spot.stack, spot.key), act = spot.role === "push" ? "All-in" : "Call";
    allowed = Math.abs(ev) < PF_CLOSE ? ["A", "F"] : ev > 0 ? ["A"] : ["F"];
    const on = ev > 0 ? 1 : 0, mix = allowed.length > 1;
    rows = [["A", act, spot.role === "push" ? "--raise" : "--call", mix ? 0.5 : on], ["F", "Fold", "--fold", mix ? 0.5 : 1 - on]];
    best = mix ? `${act} or fold` : ev > 0 ? act : "Fold";
    const pctR = Math.round(pfPct(spot.role, spot.stack));
    reason = spot.role === "push"
      ? `With ${spot.stack}bb in the Small Blind, the math says go all-in with about ${pctR}% of hands.`
      : `With ${spot.stack}bb in the Big Blind, the math says call an all-in with about ${pctR}% of hands.`;
    const diff = Math.abs(ev).toFixed(2);
    evText = mix ? `Both plays win about the same: the difference is only ${diff}bb.`
      : `${ev > 0 ? act : "Folding"} earns <span class="pos">${diff}bb more</span> than ${ev > 0 ? "folding" : act.toLowerCase() === "all-in" ? "going all-in" : "calling"}, on average.`;
  } else if (vs) {
    const a = vsAction(vs, spot.key);
    allowed = a.split("");
    const share = x => a.includes(x) ? 1 / a.length : 0;
    rows = [["3", "3-bet", "--raise", share("3")], ["C", "Call", "--call", share("C")], ["F", "Fold", "--fold", share("F")]];
    best = allowed.map(x => ({ "3": "3-bet", C: "Call", F: "Fold" })[x]).join(" or ");
    reason = VS_REASON[vs];
  } else {
    const a = actionOf(spot.pos, spot.key);
    allowed = a === "M" ? ["R", "F"] : [a];
    const r = a === "R" ? 1 : a === "M" ? 0.5 : 0;
    rows = [["R", "Raise", "--raise", r], ["F", "Fold", "--fold", 1 - r]];
    best = a === "R" ? "Raise" : a === "F" ? "Fold" : "Raise or fold";
    const pct = Math.round(rangeStats(spot.pos).pct);
    reason = (a === "R" ? `${spot.key} is strong enough to open from the ${SEAT_NAME[spot.pos]}.`
      : a === "F" ? `${spot.key} is too weak to open from the ${SEAT_NAME[spot.pos]}.`
      : `${spot.key} is a close call from the ${SEAT_NAME[spot.pos]}. Good players raise it sometimes and fold it sometimes.`)
      + ` From ${spot.pos} you open about ${pct}% of hands.`;
  }
  const ok = allowed.includes(choice);
  bump(S.stats.pre, ok); bump(spot.pf ? S.stats.pf[spot.stack] : vs ? S.stats.vs[vs] : S.stats.pos[spot.pos], ok); bump(session, ok);
  if (!ok) {
    const mk = (spot.pf ? `PF${spot.role}${spot.stack}` : vs || spot.pos) + "|" + spot.key; S.stats.miss[mk] = (S.stats.miss[mk] || 0) + 1;
    const q = { pos: spot.pos, vs, pf: spot.pf, role: spot.role, stack: spot.stack, key: spot.key, due: handNo + 4 };
    reviewQ.push(q);
  }
  if (spot.daily && S.daily.last !== dayStr()) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    S.daily.streak = S.daily.last === dayStr(y) ? S.daily.streak + 1 : 1;
    S.daily.best = Math.max(S.daily.best, S.daily.streak); S.daily.last = dayStr();
  }
  save();
  if (!ok && spot.pf) evText = `You gave up about ${Math.abs(pfEV(spot.role, spot.stack, spot.key)).toFixed(2)}bb. ` + evText.replace('class="pos"', 'class="neg"');
  $("#evline").hidden = !evText; $("#evline").innerHTML = evText;
  $("#result").className = "result " + (ok ? "good" : "bad");
  $("#vIcon").textContent = ok ? "✓" : "✕";
  $("#vTitle").textContent = ok ? "Correct" : "Not the best play";
  $("#vSub").textContent = allowed.length > 1 ? `${best}. Both are fine here.` : `Best play: ${best}`;
  $("#reason").textContent = reason + (ok ? "" : " You’ll see this hand again soon.");
  $("#strat").innerHTML = stratRows(rows, choice === "R" && vs ? "3" : choice);
  $("#fbChart").innerHTML = spot.pf ? pfGridHTML(spot.role, spot.stack, spot.key) + legendHTML("pf", spot.role) : gridHTML(spot.pos, spot.key, vs) + legendHTML(vs ? "vs" : "rfi");
  const showNow = !!spot.daily;
  $("#fbChart").hidden = !showNow; $("#chartToggle").textContent = showNow ? "Hide the chart" : "Show the chart for this spot";
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  renderTop();
  $("#nextBtn").focus({ preventScroll: true });
  $("#result").scrollIntoView({ block: "nearest", behavior: "smooth" });
}
$("#chartToggle").onclick = () => {
  const h = !$("#fbChart").hidden; $("#fbChart").hidden = h;
  $("#chartToggle").textContent = h ? "Show the chart for this spot" : "Hide the chart";
};
$("#nextBtn").onclick = () => { nextSpot(); window.scrollTo({ top: 0, behavior: "smooth" }); };

function gridHTML(pos, mark, vs) {
  let h = '<div class="grid" role="img" aria-label="Chart of all starting hands">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), cls = vs ? "v" + vsAction(vs, k) : actionOf(pos, k);
    h += `<div class="cell ${cls}${k === mark ? " mark" : ""}">${k}</div>`;
  }
  return h + "</div>";
}
function pfGridHTML(role, st, mark) {
  let h = '<div class="grid" role="img" aria-label="Short-stack chart">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), ev = pfEV(role, st, k);
    const cls = Math.abs(ev) < PF_CLOSE ? "pM" : ev > 0 ? "pR" : "F";
    h += `<div class="cell ${cls}${k === mark ? " mark" : ""}">${k}</div>`;
  }
  return h + "</div>";
}
function legendHTML(kind, role) {
  const either = `<span><i class="lg-m"></i>Two colors = either</span>`;
  return `<div class="legend">` + (kind === "vs"
    ? `<span><i class="lg-r"></i>3-bet</span><span><i class="lg-c"></i>Call</span><span><i class="lg-f"></i>Fold</span>${either}`
    : kind === "pf" ? `<span><i class="lg-r"></i>${role === "push" ? "All-in" : "Call"}</span><span><i class="lg-f"></i>Fold</span>${either}`
    : `<span><i class="lg-r"></i>Raise</span><span><i class="lg-f"></i>Fold</span>${either}`) + `</div>`;
}

// ===== After the flop (TexasSolver data in POST) =====
// Spot: BTN opened 2.5bb, BB called. Pot 5.5bb. BB checks; BTN checks or bets; BB faces the bet.
// post_data.js is stored compactly (see compact() in solver/process.py); expand it once on load into
// { a: actions, s: {combo: [freq %...]}, e: {combo: [EV...]} } per node. EVs come back as minus the
// loss against the best play, so differences between actions are exact.
function expandPost(f) {
  if (!f.H) return f;                                   // older, already-expanded format
  const lists = f.H.map(h => h.match(/..../g));
  const node = n => {
    const hands = lists[n.h], k = n.a.length, s = {}, e = n.e ? {} : null;
    hands.forEach((c, j) => {
      s[c] = n.s.slice(j * k, j * k + k);
      if (e) { const l = n.e.slice(j * k, j * k + k); e[c] = l[0] < 0 ? l.map(() => null) : l.map(x => -x / 100); }
    });
    return e ? { a: n.a, s, e } : { a: n.a, s };
  };
  const r = { b: f.b, exploit: f.exploit, ip: node(f.ip), vsBet: {} };
  for (const key in f.vsBet) r.vsBet[key] = node(f.vsBet[key]);
  if (f.vsRaise) { r.vsRaise = {}; for (const key in f.vsRaise) r.vsRaise[key] = node(f.vsRaise[key]); }
  return r;
}
if (typeof POST !== "undefined") POST.forEach((f, i) => { POST[i] = expandPost(f); });
const HAS_POST = typeof POST !== "undefined" && POST.length > 0;
const POST_POT = 5.5;
const cardOf = s => RANKS.indexOf(s[0]) * 4 + "shdc".indexOf(s[1]);
const comboCards = c => [cardOf(c.slice(0, 2)), cardOf(c.slice(2, 4))];
const boardCards = b => [0, 2, 4].map(i => cardOf(b.slice(i, i + 2)));
function comboKey(c) {
  const [a, b] = comboCards(c), ra = a >> 2, rb = b >> 2;
  if (ra === rb) return RANKS[ra] + RANKS[rb];
  return RANKS[Math.max(ra, rb)] + RANKS[Math.min(ra, rb)] + ((a & 3) === (b & 3) ? "s" : "o");
}
// preflop weights, the same ones the solver input used (solver/mkinput.js)
const postW = (role, key) => role === "ip" ? ({ R: 1, M: 0.5 })[actionOf("BTN", key)] || 0
  : ({ C: 1, CF: 0.5, "3C": 0.5 })[vsAction("BB_vs_BTN", key)] || 0;
const betAmt = a => +a.split(" ")[1];
const betKeys = f => f.ip.a.filter(a => a.startsWith("BET"));
// node for a spot: role "ip" = BTN after BB checks; otherwise the BET action BB is facing
const isCR = role => role.includes("|");                 // "BET x|RAISE y": BTN facing BB's check-raise
const heroBtn = role => role === "ip" || isCR(role);
const roleGroup = role => role === "ip" ? "ip" : isCR(role) ? "cr" : "bb";
const facingOf = role => role === "ip" ? null : role;
const crParts = role => role.split("|").map(betAmt);      // [BTN bet, BB raise-to]
const toCall = facing => isCR(facing) ? crParts(facing)[1] - crParts(facing)[0] : betAmt(facing);
const HAS_CR = HAS_POST && POST.some(f => f.vsRaise && Object.keys(f.vsRaise).length);
const postNode = (f, role) => role === "ip" ? f.ip : isCR(role) ? f.vsRaise[role] : f.vsBet[role];
const postStatKey = (f, role) => role === "ip" ? "ip" : isCR(role) ? "vsCR" : betKeys(f).indexOf(role) === 0 ? "vsS" : "vsL";
const POST_STAT_NAME = { ip: "BTN after a check", vsS: "BB vs small bet", vsL: "BB vs big bet", vsCR: "BTN vs check-raise" };
function actLabel(a, facing) {
  const [w, x] = a.split(" "), amt = +x;
  if (w === "CHECK") return ["Check", "", "--call"];
  if (w === "FOLD") return ["Fold", "", "--fold"];
  if (w === "CALL") return ["Call", `${+toCall(facing).toFixed(2)}bb more`, "--call"];
  if (w === "BET") return [`Bet ${amt}bb`, `${Math.round(amt / POST_POT * 100)}% of pot`, amt / POST_POT < 0.5 ? "--close" : "--raise"];
  return [`Raise to ${amt}bb`, "", "--raise"];
}
function samplePost(roles) {
  const f = POST[Math.floor(Math.random() * POST.length)];
  const opts = [];
  if (roles.includes("ip")) opts.push("ip");
  if (roles.includes("bb")) opts.push(...Object.keys(f.vsBet));
  if (roles.includes("cr")) opts.push(...Object.keys(f.vsRaise || {}));
  if (!opts.length) opts.push("ip");
  const role = opts[Math.floor(Math.random() * opts.length)];
  const node = postNode(f, role), wRole = heroBtn(role) ? "ip" : "bb";
  let combos = Object.keys(node.s);
  if (Math.random() < 0.5) { const mixed = combos.filter(c => Math.max(...node.s[c]) < 85); if (mixed.length) combos = mixed; }
  let tot = 0; const w = combos.map(c => (tot += postW(wRole, comboKey(c))));
  const x = Math.random() * tot, combo = combos[w.findIndex(v => v >= x)] || combos[0];
  return { post: true, flop: POST.indexOf(f), role, combo, key: comboKey(combo), pos: heroBtn(role) ? "BTN" : "BB" };
}
// With EVs: grade by bb lost against the best play (a mixed play the solver uses 40%+ is always fine).
// Without: by how often the solver picks the play.
const EV_OK = 0.05, EV_CLOSE = 0.25;   // bb; 0.25bb is about 5% of the 5.5bb pot
function postGrade(freqs, i, ev) {
  const f = freqs[i], top = Math.max(...freqs);
  if (ev && ev.every(x => x !== null)) {
    const loss = Math.max(...ev) - ev[i];
    return f >= 40 || loss <= EV_OK ? "good" : loss <= EV_CLOSE ? "close" : "bad";
  }
  return f >= 40 || f === top ? "good" : f >= 15 ? "close" : "bad";
}
// share of the range (weighted by preflop weight) that takes each action in a node
function rangeShares(node, wRole) {
  const sums = node.a.map(() => 0); let tot = 0;
  for (const [c, fr] of Object.entries(node.s)) { const w = postW(wRole, comboKey(c)); tot += w; fr.forEach((p, i) => sums[i] += p * w); }
  return sums.map(s => tot ? s / tot : 0);
}

// plain-English name for two hole cards on a flop
function describeHand(hole, board) {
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
  if (fl >= 0) made = "a flush";
  else if (st >= 0 && (straightHigh(board.reduce((m, c) => m | 1 << R(c), 0)) < 0)) made = "a straight";
  if (!made) {
    if (cnt.includes(4)) made = "four of a kind";
    else if (rc.filter(n => n >= 3).length && rc.filter(n => n >= 2).length >= 2) made = "a full house";
    else if (h1 === h2 && rc[h1] === 3) made = `a set of ${P(h1)}`;
    else if (cnt.includes(3)) made = `three ${P(hole.map(R).find(r => rc[r] === 3))}`;
    else if (h1 !== h2 && rc[h1] === 2 && rc[h2] === 2) made = "two pair";
    else if (h1 === h2 && h1 > br[0]) made = `an overpair (${P(h1)})`;
    else if (h1 === h2) made = `a pocket pair below the top card (${P(h1)})`;
    else {
      const pr = [h1, h2].find(r => rc[r] === 2);
      if (pr !== undefined) {
        const kick = pr === h1 ? h2 : h1;
        made = pr === br[0] ? `top pair (${P(pr)}) with ${"AE".includes(N(kick)[0]) ? "an" : "a"} ${N(kick)} kicker` : pr === br[1] ? `second pair (${P(pr)})` : `bottom pair (${P(pr)})`;
      }
    }
  }
  const draws = [];
  if (fl < 0) { const s4 = sc.findIndex(n => n === 4); if (s4 >= 0 && heroSuit(s4)) draws.push("a flush draw"); }
  if (st < 0) {
    // ranks that would complete a straight; with 3 board cards any straight must use a hole card
    let outs = 0;
    for (let r = 0; r < 13; r++) if (!(mask & 1 << r) && straightHigh(mask | 1 << r) >= 0) outs++;
    if (outs >= 2) draws.push("an open-ended straight draw"); else if (outs === 1) draws.push("a gutshot straight draw");
  }
  if (!made && h1 > br[0] && h2 > br[0]) made = "two overcards";
  if (!made) made = draws.length ? null : `${N(h1)} high, nothing yet`;
  return [made, draws.join(" and ")].filter(Boolean).join(" with ");
}
function postTableHTML(f, role, combo) {
  const heroIsBtn = heroBtn(role), hi = SEATS.indexOf(heroIsBtn ? "BTN" : "BB"), cr = isCR(role);
  let html = `<div class="oval"></div>`;
  SEATS.forEach((s, i) => {
    const slot = SLOTS[(i - hi + 6) % 6], isHero = i === hi, active = s === "BTN" || s === "BB";
    const state = isHero ? "hero" : active ? ((cr ? s === "BB" : role !== "ip" && s === "BTN") ? "opener" : "") : "folded";
    const label = isHero ? "You" : !active ? "Folded" : s === "BB" ? (cr ? "Check-raised" : "Checked") : role !== "ip" ? "Bet" : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>97.5bb</small></div><span class="st">${label}</span></div>`;
    if (s === "BTN") {
      html += dealerHTML(slot);
      if (role !== "ip") { const p = chipPos(slot); html += `<div class="bet ${cr ? "" : "raise"}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${cr ? crParts(role)[0] : betAmt(role)}</div>`; }
    }
    if (s === "BB" && cr) { const p = chipPos(slot); html += `<div class="bet raise" style="left:${p[0]}%;top:${p[1]}%"><i></i>${crParts(role)[1]}</div>`;
    }
  });
  html += `<div class="pot post">Pot<b>${POST_POT}bb</b></div>`;
  html += `<div class="board">${boardCards(f.b).map(cardHTML).join("")}</div>`;
  html += `<div class="herocards post-hero">${comboCards(combo).map(cardHTML).join("")}</div>`;
  return html;
}
function postRows(node, fr, chosen, facing, ev) {
  const best = ev ? Math.max(...ev) : 0;
  return node.a.map((a, i) => {
    const [name, , color] = actLabel(a, facing);
    const evTxt = ev ? ` · ${ev[i] - best < -0.005 ? (ev[i] - best).toFixed(2) : "best"}` : "";
    return `<div class="srow ${i === chosen ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${fr[i]}%;background:var(${color})"></i></div><em>${fr[i]}%${evTxt}</em></div>`;
  }).join("");
}
// 13x13 chart: each cell split by action share, averaged over the hand's suit combos in the range
function postGridHTML(node, facing, wRole, markKey) {
  const per = {};
  for (const [c, fr] of Object.entries(node.s)) { const k = comboKey(c); (per[k] = per[k] || []).push(fr); }
  const colors = node.a.map(a => actLabel(a, facing)[2]);
  let h = '<div class="grid postgrid" role="img" aria-label="Solver strategy for every starting hand">';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 13; c++) {
    const k = cellKey(r, c), list = per[k];
    if (!list || !postW(wRole, k)) { h += `<div class="cell F out${k === markKey ? " mark" : ""}">${k}</div>`; continue; }
    const avg = node.a.map((_, i) => list.reduce((s, fr) => s + fr[i], 0) / list.length);
    let at = 0; const stops = avg.map((p, i) => { const a = at; at += p; return `var(${colors[i]}) ${a}% ${at}%`; });
    h += `<div class="cell${k === markKey ? " mark" : ""}" style="background:linear-gradient(to right,${stops.join(",")})">${k}</div>`;
  }
  return h + "</div>" + `<div class="legend">${node.a.map((a, i) => `<span><i style="background:var(${colors[i]})"></i>${actLabel(a, facing)[0]}</span>`).join("")}</div>`;
}
function postAnswer(i) {
  const f = POST[spot.flop], node = postNode(f, spot.role), fr = node.s[spot.combo];
  const evRow = node.e && node.e[spot.combo];
  const grade = postGrade(fr, i, evRow), ok = grade !== "bad";
  const facing = facingOf(spot.role);
  const sk = postStatKey(f, spot.role);
  bump(S.stats.pre, ok); bump(S.stats.post[sk], ok); bump(session, ok);
  if (!ok) {
    const mk = `POST${spot.flop}:${spot.role}|${spot.combo}`; S.stats.miss[mk] = (S.stats.miss[mk] || 0) + 1;
    reviewQ.push({ post: true, flop: spot.flop, role: spot.role, combo: spot.combo, key: spot.key, pos: spot.pos, due: handNo + 4 });
  }
  save();
  const top = fr.indexOf(Math.max(...fr)), topName = actLabel(node.a[top], facing)[0];
  const hand = describeHand(comboCards(spot.combo), boardCards(f.b));
  const sh = rangeShares(f.ip, "ip"), bets = f.ip.a.map((a, j) => a.startsWith("BET") ? Math.round(sh[j]) : null);
  const betTot = bets.reduce((s, x) => s + (x || 0), 0);
  let rangeLine = `On this flop the Button bets ${betTot}% of its range after a check`
    + ` (${f.ip.a.map((a, j) => bets[j] !== null ? `${bets[j]}% ${actLabel(a)[0].toLowerCase()}` : null).filter(Boolean).join(", ")}).`;
  if (facing) {
    const vs = rangeShares(node, "bb"), fi = node.a.indexOf("FOLD");
    if (fi >= 0) rangeLine += ` Against this bet the Big Blind folds ${Math.round(vs[fi])}% of its range.`;
  }
  $("#result").className = "result " + grade;
  $("#vIcon").textContent = grade === "good" ? "✓" : grade === "close" ? "≈" : "✕";
  $("#vTitle").textContent = grade === "good" ? "Correct" : grade === "close" ? "Okay" : "Mistake";
  $("#vSub").textContent = grade === "good" && fr[i] < 90 ? `The solver mixes here. Most often: ${topName} (${fr[top]}%).`
    : grade === "good" ? `${topName}: the solver does this ${fr[top]}% of the time.`
    : `The solver picks your play only ${fr[i]}% of the time. Most often: ${topName} (${fr[top]}%).`;
  $("#reason").innerHTML = `You have ${hand}. ${rangeLine}` + (ok ? "" : " You’ll see this hand again soon.");
  $("#strat").innerHTML = postRows(node, fr, i, facing);
  // real EV loss when the data has it (solver/ev-build); otherwise only the frequency grade
  const ev = node.e && node.e[spot.combo];
  let evHtml = "";
  if (ev && ev.every(x => x !== null)) {
    const best = ev.indexOf(Math.max(...ev)), loss = ev[best] - ev[i], bestName = actLabel(node.a[best], facing)[0];
    evHtml = loss < 0.005 ? `This is the play that earns the most here.<br>`
      : loss <= EV_OK + 1e-9 ? `Almost free: only <span class="pos">${loss.toFixed(2)}bb</span> less than ${bestName.toLowerCase()}.<br>`
      : `You lost <span class="neg">${loss.toFixed(2)}bb</span> compared with ${bestName.toLowerCase()}.<br>`;
    $("#strat").innerHTML = postRows(node, fr, i, facing, ev);
  }
  $("#evline").hidden = false;
  $("#evline").innerHTML = evHtml + `<small class="note">Graded by how often the solver (TexasSolver${f.exploit ? `, ${(+f.exploit).toFixed(2)}% from perfect` : ""}) picks each play: 40% or more, or its top play, is correct; 15–40% is okay.</small>`;
  if (evRow && evRow.every(x => x !== null)) $("#evline").innerHTML = evHtml + `<small class="note">Graded by EV (TexasSolver${f.exploit ? `, ${(+f.exploit).toFixed(2)}% from perfect` : ""}): losing ${EV_OK}bb or less, or a play the solver uses 40%+ of the time, is correct; up to ${EV_CLOSE}bb is okay.</small>`;
  $("#fbChart").innerHTML = postGridHTML(node, facing, heroBtn(spot.role) ? "ip" : "bb", spot.key);
  $("#fbChart").hidden = true; $("#chartToggle").textContent = "Show the chart for this spot";
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  renderTop();
  $("#nextBtn").focus({ preventScroll: true });
  $("#result").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// ===== Math tab =====
function renderMath() {
  document.querySelectorAll("#mathSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.mathMode));
  const eq = S.mathMode === "eq";
  $("#mathEq").hidden = !eq; $("#mathOdds").hidden = eq;
  $("#mathTitle").textContent = eq ? "Who wins?" : "Pot odds and outs";
  $("#mathSub").textContent = eq ? "Both players go all-in now. Guess how often your hand wins." : "The numbers that tell you when a call is worth it.";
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
  $("#eqTitle").textContent = `You win ${Math.round(real)}% of the time`;
  $("#eqSub").textContent = ok ? `Your guess: ${guess}%. Spot on.` : `Your guess: ${guess}%. Off by ${Math.round(diff)}.`;
  $("#eqBar").style.width = real + "%"; $("#eqMark").style.left = guess + "%";
  $("#eqCheck").hidden = true; $("#eqResult").hidden = false; $("#eqNext").focus({ preventScroll: true });
};
$("#eqNext").onclick = newEquity;

// ===== Quick math =====
let oq = null, oDone = false;
const OUT_NAME = { 4: "an inside straight draw", 8: "an open straight draw", 9: "a flush draw", 12: "a flush draw and an overcard", 15: "a flush draw and an inside straight draw" };
function newOdds() {
  oq = oddsQuestion(); oDone = false;
  $("#oQ").innerHTML = oq.type === "pot"
    ? `Pot: <b>${oq.pot}bb</b><br>Opponent bets: <b>${oq.bet}bb</b><br>How often must you win for a call to pay off?`
    : `You have ${OUT_NAME[oq.outs]}: <b>${oq.outs} ${T("outs")}</b>.<br>${oq.flop ? "Two cards to come." : "One card to come."}<br>What’s your chance to hit?`;
  $("#oOpts").innerHTML = oq.options.map(o => `<button class="opt" data-v="${o}">${o}%</button>`).join("");
  $("#oResult").hidden = true;
}
$("#oOpts").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b || oDone) return; oDone = true;
  const ok = +b.dataset.v === oq.answer; bump(S.stats.odds, ok); save();
  [...$("#oOpts").children].forEach(x => { if (+x.dataset.v === oq.answer) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); x.disabled = true; });
  $("#oResult").className = "result " + (ok ? "good" : "bad");
  $("#oIcon").textContent = ok ? "✓" : "✕";
  $("#oTitle").textContent = ok ? "Correct" : `It’s ${oq.answer}%`;
  if (oq.type === "pot") {
    const total = Math.round((oq.pot + oq.bet * 2) * 10) / 10;
    $("#oSub").textContent = "How to work it out:";
    $("#oWhy").innerHTML = `Your call ÷ the pot after you call.<br>${oq.bet} ÷ (${oq.pot} + ${oq.bet} + ${oq.bet}) = ${oq.bet} ÷ ${total} ≈ ${oq.answer}%.<br>If you win more often than that, call.`;
  } else {
    $("#oSub").textContent = "Quick way to work it out:";
    $("#oWhy").innerHTML = `${oq.outs} outs × ${oq.flop ? 4 : 2} = ${oq.rule}%. The exact number is ${oq.answer}%. Close enough at the table.`;
  }
  $("#oResult").hidden = false; $("#oNext").focus({ preventScroll: true });
});
$("#oNext").onclick = newOdds;

// ===== Charts =====
function renderCharts() {
  document.querySelectorAll("#chartSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.chartMode));
  if (S.chartMode === "pf") {
    const c = (g, v, l, on) => `<button class="chip ${on ? "on" : ""}" data-g="${g}" data-p="${v}" aria-pressed="${on}">${l}</button>`;
    $("#chartChips").innerHTML = c("chartPf", "push", "SB all-in", S.chartPf === "push") + c("chartPf", "call", "BB call", S.chartPf === "call")
      + PF_STACKS.map(x => c("chartStack", x, x + "bb", S.chartStack === x)).join("");
    $("#chartGrid").innerHTML = pfGridHTML(S.chartPf, S.chartStack);
    $("#chartLegend").outerHTML = legendHTML("pf", S.chartPf).replace('<div class="legend">', '<div class="legend" id="chartLegend">');
    $("#chartInfo").textContent = S.chartPf === "push"
      ? `Small Blind with ${S.chartStack}bb, everyone folded: go all-in with about ${Math.round(pfPct("push", S.chartStack))}% of hands.`
      : `Big Blind with ${S.chartStack}bb, facing the Small Blind’s all-in: call with about ${Math.round(pfPct("call", S.chartStack))}% of hands.`;
    return;
  }
  const vs = S.chartMode === "vs";
  const list = vs ? VS_SPOTS.map(x => x.id) : POSITIONS, cur = vs ? S.chartVs : S.chartPos;
  $("#chartChips").innerHTML = list.map(p => `<button class="chip ${cur === p ? "on" : ""}" data-p="${p}" aria-pressed="${cur === p}">${vs ? spotLabel(p) : p}</button>`).join("");
  $("#chartGrid").innerHTML = vs ? gridHTML(VS[cur].hero, null, cur) : gridHTML(cur);
  $("#chartLegend").outerHTML = legendHTML(vs ? "vs" : "rfi").replace('<div class="legend">', '<div class="legend" id="chartLegend">');
  if (vs) { const st = vsStats(cur); $("#chartInfo").textContent = `${VS_REASON[cur]} You 3-bet about ${Math.round(st.three)}% of hands and call about ${Math.round(st.call)}%.`; }
  else { $("#chartInfo").textContent = `${cur}: ${SEAT_TIP[cur]} You open about ${Math.round(rangeStats(cur).pct)}% of hands.`; }
}
$("#chartChips").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return;
  if (b.dataset.g === "chartPf") { S.chartPf = b.dataset.p; save(); renderCharts(); return; }
  if (b.dataset.g === "chartStack") { S.chartStack = +b.dataset.p; save(); renderCharts(); return; }
  if (S.chartMode === "vs") S.chartVs = b.dataset.p; else S.chartPos = b.dataset.p; save(); renderCharts(); });
$("#chartSeg").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; S.chartMode = b.dataset.m; save(); renderCharts(); });

// ===== Build the range =====
let paint = {}, painting = false, checked = false, showingAnswer = false, brush = "R", focusKey = ALL_KEYS[0];
const bId = () => S.buildMode === "vs" ? S.buildVs : S.buildPos;
const bTruth = k => S.buildMode === "vs" ? vsAction(S.buildVs, k) : ({ R: "R", M: "RF", F: "F" })[actionOf(S.buildPos, k)];
const bCls = a => S.buildMode === "vs" ? "v" + a : ({ R: "R", F: "F", RF: "M" })[a];
function resetPaint() { paint = {}; ALL_KEYS.forEach(k => paint[k] = "F"); checked = false; showingAnswer = false; $("#buildResult").hidden = true; }
function renderBuild() {
  document.querySelectorAll("#buildSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.buildMode));
  const vs = S.buildMode === "vs", cur = bId();
  $("#buildChips").innerHTML = `<span>Spot:</span>` + (vs ? VS_SPOTS.map(x => x.id) : POSITIONS).map(p =>
    `<button class="chip ${cur === p ? "on" : ""}" data-p="${p}" aria-pressed="${cur === p}">${vs ? spotLabel(p) : p}</button>`).join("");
  const bs = vs ? [["3", "3-bet", "r"], ["C", "Call", "c"], ["F", "Fold", "f"]] : [["R", "Raise", "r"], ["F", "Fold", "f"]];
  if (!bs.some(b => b[0] === brush)) brush = bs[0][0];
  $("#brushes").innerHTML = `<span class="note" style="margin:0">Brush:</span>` + bs.map(([a, l, c]) => `<button class="brush ${c}" data-b="${a}" aria-pressed="${brush === a}">${l}</button>`).join("");
  drawBuildGrid();
  $("#buildLegend").innerHTML = legendHTML(vs ? "vs" : "rfi");
}
function drawBuildGrid() {
  let h = `<div class="grid paint" id="paintGrid" role="grid" aria-label="Tap or drag to paint hands. Keyboard: arrow keys move, Space paints with the current brush">`;
  ALL_KEYS.forEach(k => {
    const truth = bTruth(k);
    const a = showingAnswer ? truth : paint[k];
    const cls = showingAnswer ? bCls(truth) : S.buildMode === "vs" ? "v" + a : a;
    const wrong = checked && !showingAnswer && !truth.includes(paint[k]);
    const name = S.buildMode === "vs" ? ({ "3": "3-bet", C: "call", F: "fold" })[a] || "mixed" : ({ R: "raise", F: "fold", RF: "raise or fold" })[a];
    h += `<div class="cell ${cls}${wrong ? " wrong" : ""}" data-k="${k}" role="gridcell" tabindex="${k === focusKey ? 0 : -1}" aria-label="${k}: ${name}${wrong ? ", wrong" : ""}">${k}</div>`;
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
  $("#bTitle").textContent = `${score}% right`;
  $("#bSub").textContent = `Best so far: ${S.buildBest[id]}%`;
  const parts = [];
  if (missing) parts.push(`${missing} hand${missing > 1 ? "s" : ""} you should play are missing`);
  if (extra) parts.push(`${extra} hand${extra > 1 ? "s are" : " is"} too weak to play`);
  if (wrongAct) parts.push(`${wrongAct} hand${wrongAct > 1 ? "s have" : " has"} the wrong action`);
  $("#bWhy").textContent = parts.length ? parts.join(", ") + ". Wrong cells are striped." : "Perfect. Every hand is right.";
  $("#bAnswer").textContent = "Show the right answer";
  $("#buildResult").hidden = false;
};
$("#bAnswer").onclick = () => {
  showingAnswer = !showingAnswer; drawBuildGrid();
  $("#bAnswer").textContent = showingAnswer ? "Back to my range" : "Show the right answer";
};

// ===== Progress =====
const pct = b => b.n ? Math.round(b.c / b.n * 100) : null;
function bars(entries) {
  return entries.map(([name, b]) => { const v = pct(b);
    return `<div class="bar"><span>${name}</span><div class="track"><div class="fill" style="width:${v || 0}%"></div></div><b>${v === null ? "–" : v + "%"}</b></div>`; }).join("");
}
function renderStats() {
  const st = S.stats;
  const tile = (n, b) => `<div class="tile"><span>${n}</span><b>${pct(b) === null ? "–" : pct(b) + "%"}</b><small>${b.n} done</small></div>`;
  $("#tiles").innerHTML = tile("Train", st.pre) + tile("Who wins", st.eq) + tile("Pot odds", st.odds)
    + `<div class="tile"><span>Daily streak</span><b>${S.daily.streak}</b><small>best ${S.daily.best}</small></div>`;
  $("#pfBars").innerHTML = bars(PF_STACKS.map(x => [x + "bb", st.pf[x]]));
  $("#postStats").hidden = !HAS_POST;
  $("#postBars").innerHTML = bars(Object.keys(POST_STAT_NAME).filter(x => x !== "vsCR" || HAS_CR).map(x => [POST_STAT_NAME[x], st.post[x]]));
  const bb = Object.entries(S.buildBest);
  $("#buildBars").innerHTML = bb.length ? bb.map(([id, v]) => `<div class="bar"><span>${id.includes("_vs_") ? spotLabel(id) : id}</span><div class="track"><div class="fill" style="width:${v}%"></div></div><b>${v}%</b></div>`).join("")
    : `<p class="note" style="margin:0">Not tried yet. Go to Build.</p>`;
  $("#posBars").innerHTML = bars(POSITIONS.map(p => [p, st.pos[p]]));
  $("#vsBars").innerHTML = bars(VS_SPOTS.map(x => [spotLabel(x.id), st.vs[x.id]]));
  const miss = Object.entries(st.miss).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $("#missList").innerHTML = miss.length ? miss.map(([k, n]) => {
    const [p, h] = k.split("|"), vs = p.includes("_vs_");
    if (p.startsWith("POST")) {
      const [fi, role] = p.slice(4).split(":"), f = HAS_POST && POST[+fi], node = f && postNode(f, role);
      if (!node || !node.s[h]) return "";
      const fr = node.s[h], top = node.a[fr.indexOf(Math.max(...fr))];
      return `<li><b>${comboCards(h).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join("")}</b> on ${f.b.replace(/(..)(?=.)/g, "$1 ")}, ${role === "ip" ? "BTN" : isCR(role) ? "BTN vs check-raise" : "BB vs " + betAmt(role) + "bb"} <span>best: ${actLabel(top, facingOf(role))[0].toLowerCase()}</span><em>${n}×</em></li>`;
    }
    if (p.startsWith("PF")) {
      const role = p.slice(2, 6), stk = +p.slice(6), ev = pfEV(role, stk, h);
      return `<li><b>${h}</b> ${stk}bb ${role === "push" ? "SB" : "BB"} <span>best: ${Math.abs(ev) < PF_CLOSE ? "either" : ev > 0 ? (role === "push" ? "all-in" : "call") : "fold"}</span><em>${n}×</em></li>`;
    }
    const best = vs ? vsAction(p, h).split("").map(x => ({ "3": "3-bet", C: "call", F: "fold" })[x]).join(" or ") : ({ R: "raise", M: "raise or fold", F: "fold" })[actionOf(p, h)];
    return `<li><b>${h}</b> ${vs ? spotLabel(p) : "from " + p} <span>best: ${best}</span><em>${n}×</em></li>`;
  }).join("") : `<li class="empty">No mistakes yet. Go to Train to start.</li>`;
}
$("#resetBtn").onclick = () => { if (!confirm("Reset all progress?")) return; S.stats = freshStats(); save(); renderStats(); };

// ===== Routing, keys, theme =====
const VIEWS = ["train", "build", "math", "charts", "stats"];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "train";
  document.querySelectorAll(".view").forEach(el => el.hidden = el.dataset.view !== v);
  document.querySelectorAll(".tabs a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + v ? "page" : "false"));
  if (v === "charts") renderCharts();
  if (v === "build") renderBuild();
  if (v === "math") renderMath();
  if (v === "stats") renderStats();
  try { window.scrollTo(0, 0); } catch (e) {}
}
window.addEventListener("hashchange", route);
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl/Cmd+F, +R, +C are browser shortcuts, not answers
  if ($("#gloss").open || $("#welcome").open || (location.hash.slice(1) || "train") !== "train") return;
  const k = e.key.toLowerCase();
  if (!answered && spot.post) {
    const n = postNode(POST[spot.flop], spot.role).a.length;
    if (+k >= 1 && +k <= n) answer(String(+k - 1));
  } else if (!answered) {
    if (k === "f") answer("F");
    else if (spot.pf) { if (k === "a" || k === "c" || k === "r") answer("A"); }
    else if (k === "r") answer(spot.vs ? "3" : "R");
    else if (k === "c" && spot.vs) answer("C");
  } else if (e.key === " " || e.key === "Enter") {
    if (e.target.closest && e.target.closest("button, a, input, [tabindex]")) return; // let the focused control handle it
    e.preventDefault(); nextSpot();
  }
});
$("#themeBtn").onclick = () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = S.theme = dark ? "light" : "dark";
  save();
};
if (S.theme) document.documentElement.dataset.theme = S.theme;

if (!HAS_POST) { document.querySelector('#modeSeg [data-m="post"]').hidden = true; $("#modeSeg").style.setProperty("--n", 3); if (S.mode === "post") S.mode = "rfi"; }
renderGlossary(); resetPaint(); nextSpot(); newEquity(); newOdds(); route();
if (!S.welcomed) $("#welcome").showModal();

// Offline + "Add to Home Screen" when served over http(s) (#11). Opening the file directly still works, just without this.
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
