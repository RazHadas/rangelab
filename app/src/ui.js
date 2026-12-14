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
const vsContext = id => { const sp = VS[id], who = SEAT_NAME[sp.opener].replace(/ (.*)/, "");
  if (VS_REASON[id]) return VS_REASON[id];
  if (sp.re4) return `You 3-bet and the ${who} 4-bet. Only very strong hands keep playing now.`;
  if (sp.re) return `You opened and the ${who} re-raised. Keep your best hands and the ones that play well after the flop; fold the rest.`;
  return sp.hero === "BB" ? `The ${who} opened. In the Big Blind you already have 1bb in and close the action, so you defend many hands.`
    : `The ${who} opened. Players behind you can still raise, so calls are rare: most hands re-raise or fold.`; };
// spot texts for facing-a-raise spots without a hand-written explanation
const vsReason = id => VS_REASON[id] || (() => { const sp = VS[id], st = vsStats(id);
  const who = SEAT_NAME[sp.opener];
  if (sp.re4) {                                         // shares of the hands the hero 3-bet
    const b3 = VS_FREQ[sp.hero + "_vs_" + sp.opener] || {};
    let o = 0, five = 0, call = 0;
    ALL_KEYS.forEach(k => { const w = combosOf(k) * ((b3[k] || [0])[0]) / 100, f = VS_FREQ[id][k]; o += w; five += w * f[0] / 100; call += w * f[1] / 100; });
    const pc = x => Math.round(o ? x / o * 100 : 0);
    return `The ${who.replace(/ \(.*\)/, "")} opened to ${sp.openTo}bb, you 3-bet to ${sp.heroTo}bb, and it 4-bet to ${sp.facing}bb. Of the hands you 3-bet here, perfect play 5-bets about ${pc(five)}% and calls about ${pc(call)}%; the rest fold.`;
  }
  if (sp.re) {                                          // shares of the hands the opener actually opened
    let o = 0, four = 0, call = 0;
    ALL_KEYS.forEach(k => { const w = combosOf(k) * ((RFI_FREQ[sp.hero] || {})[k] || [100])[0] / 100, f = VS_FREQ[id][k]; o += w; four += w * f[0] / 100; call += w * f[1] / 100; });
    const pc = x => Math.round(o ? x / o * 100 : 0);
    return `You opened to ${sp.openTo}bb and the ${who.replace(/ \(.*\)/, "")} 3-bet to ${sp.facing}bb. Of the hands you open here, perfect play 4-bets about ${pc(four)}% and calls about ${pc(call)}%; the rest fold.`;
  }
  return `${who[0].toUpperCase() + who.slice(1)} opened. You defend about ${Math.round(st.defend)}% of hands: 3-bet about ${Math.round(st.three)}%, call about ${Math.round(st.call)}%.`; })();

// ===== Short-stack data (heads-up Nash, SB vs BB, no antes) =====
const PF_STACKS = [5, 8, 10, 12, 15, 20];
const PF_CLOSE = 0.08; // bb; closer than this, both plays count as fine
const pfEV = (role, st, key) => NASH[st][role][ALL_KEYS.indexOf(key)];
// where a borderline hand stops being borderline: "65o is right on the edge at 8bb: a clear fold at 12bb or more."
function pfEdge(role, st, key) {
  const act = role === "push" ? "all-in" : "call", evs = PF_STACKS.map(x => [x, pfEV(role, x, key)]);
  const yes = evs.filter(([, e]) => e >= PF_CLOSE).map(([x]) => x), no = evs.filter(([, e]) => e <= -PF_CLOSE).map(([x]) => x), parts = []; // same line as grading: within PF_CLOSE is "either"
  if (yes.length) parts.push(`a clear ${act} at ${Math.max(...yes)}bb or less`);
  if (no.length) parts.push(`a clear fold at ${Math.min(...no)}bb or more`);
  return `${key} is right on the edge at ${st}bb` + (parts.length ? `: ${parts.join(", ")}.` : ".");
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
  BTN_vs_UTG: "UTG plays only strong hands, and the blinds can still squeeze behind you. Perfect play almost never calls here: it re-raises its best hands and a few bluffs, and folds the rest.",
  BTN_vs_CO: "Calling would let the blinds squeeze you, and a re-raise often wins the pot right away. So perfect play almost never calls here: it re-raises or folds.",
  SB_vs_BTN: "You’ll act first after the flop, and the Big Blind can still raise behind you. So perfect play mostly re-raises or folds, and calls with only some hands.",
  BB_vs_UTG: "Calling is cheap, but UTG plays only strong hands. Defend only good hands.",
  BB_vs_BTN: "A call costs only 1.5bb more, and the Button raises with many weak hands. So you defend a lot."
};
const spotLabel = id => id.endsWith("_4B") ? `${VS[id] ? VS[id].hero : id.split("_")[0]} vs ${VS[id] ? VS[id].opener : ""} 4-bet` : id.endsWith("_3B") ? `${VS[id] ? VS[id].hero : id.split("_")[0]} vs ${VS[id] ? VS[id].opener : ""} 3-bet` : id.replace("_vs_", " vs ");
const reName = id => VS[id] && VS[id].re4 ? "5-bet" : VS[id] && VS[id].re ? "4-bet" : "3-bet";   // the re-raise in a facing-a-raise spot
const isRe = id => !!(VS[id] && VS[id].re);
const isRe4 = id => !!(VS[id] && VS[id].re4);
const openIds = () => VS_SPOTS.filter(x => !x.re && !x.re4).map(x => x.id), reIds = () => VS_SPOTS.filter(x => x.re).map(x => x.id), re4Ids = () => VS_SPOTS.filter(x => x.re4).map(x => x.id);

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
  ["stack", "The chips a player has left in front of them. “89bb behind” means 89bb still in the stack, not yet in the pot."],
  ["street", "One round of betting. The four streets are preflop, flop, turn and river."],
  ["6-max", "A table with up to six players."],
  ["preflop", "The first round of betting, before any cards are on the table. Then come the flop (3 cards), turn (1 card) and river (1 card)."],
  ["open", "Making the first raise when everyone before you folded."],
  ["call", "Putting in the same amount as the bet, without raising."],
  ["fold", "Giving up the hand. You lose only what you already put in."],
  ["3-bet", "A re-raise before the flop, after someone already raised."],
  ["4-bet", "A raise after a 3-bet: the third raise before the flop."],
  ["closes the action", "Acting last in a betting round, so nobody can raise after you. The Big Blind closes the action before the flop."],
  ["showdown", "The end of the hand, when the players still in show their cards and the best hand wins the pot."],
  ["rake", "The small cut the cardroom or site takes from each pot. Here 5% of the pot, at most 3bb."],
  ["limp", "Just calling the big blind when nobody raised. Good players almost never do this."],
  ["squeeze", "A 3-bet after someone opened and someone else called. The two players in front are squeezed: the caller usually can't continue."],
  ["position", "Acting after your opponent. You see what they do before you decide, which is a big edge."],
  ["all-in", "Betting all your chips. Also called a push or a shove."],
  ["push/fold", "With a short stack (about 20bb or less), the best play is often to go all-in or fold, with nothing in between."],
  ["Nash", "A strategy pair where neither player can win more by changing their play. The short-stack charts here are exact Nash charts."],
  ["EV", "Expected value: how much a play wins or loses on average, in bb. Chance × amount, for every outcome, added up. A call that wins 24bb 36% of the time and loses 8bb the rest has EV 0.36 × 24 − 0.64 × 8 = +3.5bb."],
  ["Hand names", null],
  ["suited", "Same suit, marked with s. AKs is Ace and King of the same suit."],
  ["offsuit", "Different suits, marked with o. AKo is Ace and King of different suits."],
  ["T", "Ten. Written as T so every hand name stays short."],
  ["suited connectors", "Two cards of the same suit next to each other in rank, like 76s or 98s. They can make straights and flushes."],
  ["dominated", "When a better hand shares one of your cards, like AJ against AK. You hit the same Ace, but the other hand still wins."],
  ["kicker", "Your second card, used to break a tie when two players have the same pair. With K♦Q♦ on K♠7♥2♦ you have top pair with a Queen kicker."],
  ["combos", "How many exact card pairs make a hand. A pair has 6, a same-suit hand 4, a different-suit hand 12."],
  ["Strategy", null],
  ["GTO", "“Game Theory Optimal.” A way of playing that no opponent can beat in the long run, worked out by a solver. RangeLab calls it perfect play."],
  ["solver", "A computer program that plays a poker spot against itself millions of times, until neither side can win more by changing its play. The result is the GTO strategy. Every answer in RangeLab comes from one."],
  ["range", "All the hands a player could have in a spot, given what they did so far. A Button raise means roughly 4 hands in 10: AA, KQo, 76s, A5s and so on. You play against that whole list, not one hand."],
  ["mixed", "A hand the solver plays two ways, like raise 65% and fold 35%. Both plays earn about the same, so both count as correct."],
  ["Math", null],
  ["equity", "Your chance to win if all the cards were dealt now, with no more betting. AKo against 22 has about 47%."],
  ["implied odds", "Extra chips you expect to win on later streets when you hit. They can make a call worth it even when the pot odds alone are short."],
  ["pot odds", "How often you must win for a call to pay off: your call ÷ the pot after you call. Calling 5 into a pot that becomes 20 needs 25%."],
  ["outs", "Cards still in the deck that would make your hand."],
  ["rule of 4 and 2", "Quick math for your chance to hit: outs × 2 for one card to come, outs × 4 for two cards (only when you surely see both, e.g. against an all-in)."],
  ["After the flop", null],
  ["c-bet", "“Continuation bet.” The player who raised before the flop bets again on the flop."],
  ["flop texture", "What the three flop cards look like together. Dry: unconnected, different suits (K♠7♦2♣). Wet: connected or same suit, with many draws (9♥8♥6♣)."],
  ["top pair", "One of your cards pairs the highest card on the board."],
  ["overcard", "A card in your hand higher than every card on the board, like A or Q on a board of J-7-2."],
  ["set", "Three of a kind made with a pocket pair, like 7♠7♦ on a board with a 7."],
  ["overpair", "A pocket pair higher than every card on the board, like QQ on J♠7♦2♣."],
  ["draw", "A hand that isn’t strong yet but can become strong on the next card, like four cards to a flush."],
  ["gutshot", "A straight draw that needs one card in the middle, like 9-8-6-5 needing a 7. 4 outs."],
  ["open-ended", "A straight draw open at both ends, like 9-8-7-6 needing a T or a 5. 8 outs."],
  ["backdoor draw", "A draw that needs both the turn and the river, like three cards to a flush on the flop. Weak alone, but it adds to a hand."],
  ["check-raise", "Checking, then raising after the opponent bets. It shows strength: a strong hand or a big draw."],
  ["value bet", "A bet with a strong hand that wants a call from worse hands. Top pair betting into weaker pairs."],
  ["bluff", "A bet with a weak hand that wants better hands to fold."],
  ["semi-bluff", "A bluff with a draw. If the opponent folds you win now; if they call you can still hit, like a flush draw betting."],
  ["polarized", "A betting range made of very strong hands and bluffs, with the medium hands checking. Big bets usually come from a polarized range."],
  ["minimum defense", "How much of your range must keep playing so the opponent can't profit by bluffing every hand. Against half the pot, about 67%; against the full pot, 50%."],
  ["slowplay", "Playing a strong hand weakly, by checking or calling, to let the opponent catch up or bluff. Usually less profitable than betting."],
  ["calling station", "A player who calls too much and rarely folds. Don't bluff them; bet your good hands bigger."]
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
const isVs = () => S.mode === "vs" || S.mode === "vs3" || S.mode === "vs4";
const TIPK = { rfi: ["tips", "tipCount"], vs: ["vsTips", "vsTipCount"], pf: ["pfTips", "pfTipCount"], vs3: ["vsTips", "vsTipCount"], vs4: ["vsTips", "vsTipCount"], post: ["postTips", "postTipCount"], hand: ["postTips", "postTipCount"] };
const tipsOn = () => S[TIPK[S.mode][0]];
function renderTop() {
  $("#scorePill").innerHTML = session.n ? `<b>${session.c}</b>/${session.n} right` : "0 hands";
  $("#tipsBtn").setAttribute("aria-pressed", tipsOn());
  $("#drillName").textContent = spot && spot.daily ? "Today’s hand" : ((window.DRILLS || []).find(d => d.id === S.mode) || { name: "" }).name;   // DRILLS is defined later in the script
  const pathLabel = window.PATH_READY && !(spot && spot.daily) ? pathDrillLabel() : "";   // path.js, later in the script
  if (pathLabel) $("#drillName").textContent = pathLabel;
  const chip = (group, val, label, on) => `<button class="chip ${on ? "on" : ""}" data-g="${group}" data-p="${val}" aria-pressed="${on}">${label}</button>`;
  let h = `<span>Practice:</span>`;
  if (S.mode === "hand") {
    // FH is set later in the script (hand.js); limped pots come with "SB vs BB", so they get no chip of their own
    const spots = FH && FH.index ? [...new Set(FH.index.map(x => x.s))].filter(sp => !/_LR?$/.test(sp)) : [];
    h += spots.map(sp => chip("handSpots", sp, (POST_SPOTS[sp] || { name: sp }).name, S.handSpots.includes(sp))).join("");
  } else if (S.mode === "post") {
    h += POST_KINDS_PRESENT.map(k => chip("postKinds", k, KIND_NAME[k][0].toUpperCase() + KIND_NAME[k].slice(1), S.postKinds.includes(k))).join("");
    if (POST_SPOTS_PRESENT.length > 1) h += POST_SPOTS_PRESENT.map(sp => chip("postSpots", sp, (POST_SPOTS[sp] || { name: sp }).name, S.postSpots.includes(sp))).join("");
  } else if (S.mode === "pf") {
    h += chip("pfRoles", "push", "SB all-in", S.pfRoles.includes("push")) + chip("pfRoles", "call", "BB call", S.pfRoles.includes("call"));
    h += PF_STACKS.map(x => chip("pfStacks", x, x + "bb", S.pfStacks.includes(x))).join("");
  } else if (S.mode === "vs3") h += reIds().map(id => chip("vs3Spots", id, spotLabel(id), S.vs3Spots.includes(id))).join("");
  else if (S.mode === "vs4") h += re4Ids().map(id => chip("vs4Spots", id, spotLabel(id), S.vs4Spots.includes(id))).join("");
  else if (isVs()) h += openIds().map(id => chip("vsSpots", id, spotLabel(id), S.vsSpots.includes(id))).join("");
  else h += POSITIONS.map(p => chip("positions", p, p, S.positions.includes(p))).join("");
  if (PRE_SETS["0"] && PRE_SETS["5"] && ["rfi", "vs", "vs3"].includes(S.mode))
    h += `<span>Rake:</span>` + chip("rake", "5", "5% rake", PRE_DATA === PRE_SETS["5"]) + chip("rake", "0", "No rake", PRE_DATA === PRE_SETS["0"]);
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
    const label = isHero ? (re4 ? "You 3-bet" : re ? "You raised" : "You") : isOp ? (spot.pf ? "All-in" : re4 ? "4-bet" : re ? "3-bet" : "Raised") : out ? "Folded" : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${stack}bb</small></div><span class="st">${label}</span></div>`;
    let bet = isOp ? (spot.pf ? stack : re ? VS[spot.vs].facing : 2.5) : isHero && re ? (re4 ? VS[spot.vs].heroTo : VS[spot.vs].openTo) : s === "SB" ? 0.5 : s === "BB" ? 1 : 0;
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
    box.innerHTML = postTipHTML(POST[spot.flop], spot.path);
    return;
  }
  let h = `<p><b>${spot.pos}</b>: ${SEAT_TIP[spot.pos]}</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`;
  if (spot.vs) h += isRe4(spot.vs) ? `<p>${T("call", "Call")} = match the 4-bet. 5-bet = raise again; it usually means all the chips go in soon.</p>` : isRe(spot.vs) ? `<p>${T("call", "Call")} = match the 3-bet. 4-bet = raise again.</p>` : `<p>${T("call", "Call")} = match the raise. ${T("3-bet")} = raise again.</p>`;
  if (spot.pf) h = `<p><b>Short stack</b>: you have only ${spot.stack}bb. With so few chips, the best play is ${T("all-in")} or fold.</p><p><b>${spot.key}</b>: ${handWords(spot.key)}.</p>`
    + (spot.role === "call" ? `<p>The Small Blind went all-in. Calling risks your whole stack.</p>` : "");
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
    $("#keysHint").textContent = "Keys: " + ord.map((i, n) => `${n + 1} ${lab(node.a[i])[0].toLowerCase()}`).join(", ");
    $("#actions").className = "actions" + (node.a.length === 3 ? " three" : node.a.length >= 4 ? " four" : "");
    $("#actions").innerHTML = h;
    return;
  }
  if (spot.pf) {
    h = spot.role === "push"
      ? `<button class="act fold" data-a="F">Fold</button><button class="act raise" data-a="A">All-in<small>${spot.stack}bb</small></button>`
      : `<button class="act fold" data-a="F">Fold</button><button class="act call" data-a="A">Call<small>${spot.stack - 1}bb more</small></button>`;
    $("#keysHint").textContent = spot.role === "push" ? "Keys: F fold, A all-in" : "Keys: F fold, C call";
  } else if (spot.vs) {
    const sp = VS[spot.vs], cost = sp.re4 ? +(sp.facing - sp.heroTo).toFixed(2) : sp.re ? +(sp.facing - sp.openTo).toFixed(2) : sp.hero === "BB" ? 1.5 : sp.hero === "SB" ? 2 : 2.5;
    h = `<button class="act fold" data-a="F">Fold</button><button class="act call" data-a="C">Call<small>${cost}bb more</small></button><button class="act raise" data-a="3">${reName(spot.vs)}<small>to ${sp.threeTo}bb</small></button>`;
    $("#keysHint").textContent = `Keys: F fold, C call, R ${reName(spot.vs)}`;
  } else {
    const openTo = PRE_SOLVED && PRE_DATA.rfi[spot.pos] && PRE_DATA.rfi[spot.pos].open || (spot.pos === "SB" ? 3 : 2.5);
    const limp = limpsFrom(spot.pos);
    h = `<button class="act fold" data-a="F">Fold</button>` + (limp ? `<button class="act call" data-a="L">Limp<small>complete to 1bb</small></button>` : "")
      + `<button class="act raise" data-a="R">Raise<small>to ${openTo}bb</small></button>`;
    $("#keysHint").textContent = limp ? "Keys: F fold, L limp, R raise" : "Keys: F fold, R raise";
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
  c.innerHTML = `<span class="dicon">${done ? "✓" : "★"}</span><span><b>Today’s hand</b><small>${S.daily.streak ? `Streak: ${S.daily.streak} day${S.daily.streak > 1 ? "s" : ""}` : "One hand a day builds a streak"}</small></span><span class="go">${done ? "Done" : "Play"}</span>`;
}
// Today's hand: a full hand from before the flop to the river, the same cards for everyone that day
// (one decision from the preflop charts when the full-hand data isn't available)
$("#dailyCard").onclick = () => {
  if (location.hash !== "#train" && location.hash !== "") location.hash = "#train";
  leavePicker(); $("#suggest").hidden = true;
  if (window.FH && FH.index) handNew({ daily: true }); else showSpot(dailySpot(), "Today’s hand");
};
function nextSpot() {
  if (!S.drill) return;                                  // the picker is showing: nothing to deal yet
  handNo++;
  $("#chartToggle").hidden = false; $("#nextBtn").textContent = "Next hand";
  if (S.mode === "hand") { handNew(); return; }
  if (tipsOn()) {
    const [a, b] = TIPK[S.mode];
    S[b]++; if (S[b] > TIP_HANDS) S[a] = false;
    save();
  }
  const fits = q => S.mode === "post" ? q.post && q.path !== undefined && POST[q.flop] && S.postKinds.includes(nodeKind(q.path)) && S.postSpots.includes(POST_LIST[q.flop].s) : q.post ? false : S.mode === "vs" ? q.vs && !isRe(q.vs) && !isRe4(q.vs) && S.vsSpots.includes(q.vs) : S.mode === "vs3" ? q.vs && isRe(q.vs) && S.vs3Spots.includes(q.vs) : S.mode === "vs4" ? q.vs && isRe4(q.vs) && S.vs4Spots.includes(q.vs) : S.mode === "pf" ? q.pf && S.pfRoles.includes(q.role) && S.pfStacks.includes(q.stack) : !q.vs && !q.pf && S.positions.includes(q.pos);
  const di = reviewQ.findIndex(q => q.due <= handNo && fits(q));
  if (di >= 0) { const q = reviewQ.splice(di, 1)[0]; const sp = Object.assign({}, q); sp.cards = cardsForKey(sp.key); showSpot(sp, "Second try at a past mistake"); return; }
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
    ? (() => { const f = POST[spot.flop], t = narrate(f, spot.path, f.n[spot.path].p); return t ? t + " Your turn." : "You act first."; })()
    : spot.pf
    ? (spot.role === "push" ? `You have ${spot.stack}bb. Everyone folded to you.` : `The SB went all-in for ${spot.stack}bb.`)
    : spot.vs ? (isRe4(spot.vs) ? `${VS[spot.vs].opener} raised to ${VS[spot.vs].openTo}bb. You 3-bet to ${VS[spot.vs].heroTo}bb. ${VS[spot.vs].opener} 4-bet to ${VS[spot.vs].facing}bb. Your turn.` : isRe(spot.vs) ? `You raised to ${VS[spot.vs].openTo}bb. ${VS[spot.vs].opener} 3-bet to ${VS[spot.vs].facing}bb. Your turn.` : `${VS[spot.vs].opener} raised to 2.5bb. Your turn.`) : SEATS.indexOf(spot.pos) === 0 ? "You’re first. What do you do?" : "Everyone folded to you.";
  renderTip(); renderActions();
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
}

// the two big numbers on the answer card: [{ big, label, tone: "good" | "close" | "bad" | "" }]
function kstats(tiles) {
  $("#kstats").innerHTML = tiles.filter(Boolean).map(t => `<div class="kstat ${t.tone || ""}"><b>${t.big}</b><small>${t.label}</small></div>`).join("");
}
function stratRows(rows, chosen) {
  return rows.map(([id, name, color, share]) => {
    const word = PRE_SOLVED && spot && !spot.pf ? Math.round(share * 100) + "%" : share === 1 ? "Always" : share === 0 ? "Never" : "Sometimes";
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
    const a = vsAction(vs, spot.key), fq = VS_FREQ[vs] && VS_FREQ[vs][spot.key];
    allowed = a.split("");
    const share = x => fq ? fq["3CF".indexOf(x)] / 100 : a.includes(x) ? 1 / a.length : 0;
    rows = [["3", reName(vs), "--raise", share("3")], ["C", "Call", "--call", share("C")], ["F", "Fold", "--fold", share("F")]];
    best = allowed.map(x => ({ "3": reName(vs), C: "Call", F: "Fold" })[x]).join(" or ");
    // why this hand plays this way first; the spot in words after it, numbers only in the bars
    reason = (fq ? `<b>${spot.key}:</b> ${handWhy(spot.key, fq)} ` : "") + `<span class="spotwhy">${vsContext(vs)}</span>`;
  } else if (RFI_FREQ[spot.pos]) {
    const fq = RFI_FREQ[spot.pos][spot.key], L = mixLetters(fq, ["R", "L", "F"]);
    allowed = L.split("");
    const name = { R: "Raise", L: "Limp", F: "Fold" };
    rows = [["R", "Raise", "--raise", fq[0] / 100]].concat(limpsFrom(spot.pos) ? [["L", "Limp", "--call", fq[1] / 100]] : []).concat([["F", "Fold", "--fold", fq[2] / 100]]);
    best = allowed.map(x => name[x]).join(" or ");
    const st = rangeStats(spot.pos);
    reason = (L === "R" ? `${spot.key} is strong enough to open from the ${SEAT_NAME[spot.pos]}.`
      : L === "F" ? `${spot.key} is too weak to play from the ${SEAT_NAME[spot.pos]}.`
      : L === "L" ? `${spot.key} is a limp from the ${SEAT_NAME[spot.pos]}: it wants to see a cheap flop against the Big Blind.`
      : `${spot.key} is a close call from the ${SEAT_NAME[spot.pos]}: perfect play mixes it.`)
      + ` From ${spot.pos}, perfect play raises about ${Math.round(st.pct)}% of hands` + (st.limpPct >= 1 ? ` and limps about ${Math.round(st.limpPct)}%.` : ".");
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
    kstats([{ big: ok ? (mix ? `≈ ${diff}bb` : `+${diff}bb`) : `−${diff}bb`, label: mix ? "between the two plays: almost nothing" : ok ? "you won vs the other play" : "you gave up", tone: ok ? (mix ? "close" : "good") : "bad" },
      { big: best, label: "perfect play" }]);
    evText = "";
  } else {
    const pc = Math.round(mine[3] * 100);
    kstats([{ big: `${pc}%`, label: "how often perfect play does this", tone: ok ? "good" : "bad" },
      { big: top[1], label: `perfect play's choice · ${Math.round(top[3] * 100)}%` }]);
  }
  $("#evline").hidden = !evText; $("#evline").innerHTML = evText;
  $("#result").className = "result " + (ok ? "good" : "bad");
  $("#vIcon").textContent = ok ? "✓" : "✕";
  $("#vTitle").textContent = ok ? "Correct" : "Not the best play";
  $("#vSub").textContent = !(allowed.length > 1) ? "" : spot.pf
    ? `${spot.role === "push" ? "All-in" : "Call"} and fold earn almost the same here (${Math.abs(pfEV(spot.role, spot.stack, spot.key)).toFixed(2)}bb apart). Both count as correct.`
    : "Both plays are fine here.";
  $("#reason").innerHTML = reason + (ok ? "" : " You’ll see this hand again soon.");
  if (spot.pf && allowed.length > 1) $("#reason").innerHTML += " " + pfEdge(spot.role, spot.stack, spot.key);
  $("#strat").innerHTML = stratRows(rows, choice === "R" && vs ? "3" : choice);
  $("#fbChart").innerHTML = spot.pf ? pfGridHTML(spot.role, spot.stack, spot.key) + legendHTML("pf", spot.role) : gridHTML(spot.pos, spot.key, vs) + legendHTML(vs ? "vs" : "rfi", vs ? vs : !vs && limpsFrom(spot.pos) ? "limp" : "");
  const showNow = !!spot.daily;
  $("#fbChart").hidden = !showNow; $("#chartToggle").textContent = showNow ? "Hide the chart" : "Show the chart for this spot";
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
  box.innerHTML = `<b>${first ? "Today’s hand: done ✓" : "You already played today’s hand"}</b>Streak: ${n} day${n === 1 ? "" : "s"} (best ${S.daily.best}). A new hand comes tomorrow.`;
  box.hidden = false;
  const d = (window.DRILLS || []).find(x => x.id === S.drill);
  $("#nextBtn").textContent = d ? `Back to ${d.name}` : "Back to the drills";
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
  $("#chartToggle").textContent = h ? "Show the chart for this spot" : "Hide the chart";
};
$("#nextBtn").onclick = () => {
  if (spot && spot.hand && hand && !hand.finished) return;   // a full hand moves on by itself
  if (spot && spot.daily) { leaveDaily(); return; }
  nextSpot(); window.scrollTo({ top: 0, behavior: "smooth" });
};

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
    ? `<span><i class="lg-r"></i>${role ? reName(role) : "3-bet"}</span><span><i class="lg-c"></i>Call</span><span><i class="lg-f"></i>Fold</span>${either}`
    : kind === "pf" ? `<span><i class="lg-r"></i>${role === "push" ? "All-in" : "Call"}</span><span><i class="lg-f"></i>Fold</span>${either}`
    : `<span><i class="lg-r"></i>Raise</span>${role === "limp" ? `<span><i class="lg-c"></i>Limp</span>` : ""}<span><i class="lg-f"></i>Fold</span>${either}`) + `</div>`;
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
  BTN_BB:    { name: "BTN vs BB", ip: "BTN", oop: "BB", pot: 5.5, stack: 97.5, pre: f => `The Button raised to ${(f.pot - 0.5) / 2}bb and the Big Blind called.` },
  CO_BB:     { name: "CO vs BB", ip: "CO", oop: "BB", pot: 5.5, stack: 97.5, pre: f => `The Cutoff raised to ${(f.pot - 0.5) / 2}bb and the Big Blind called.` },
  SB_BB:     { name: "SB vs BB", ip: "BB", oop: "SB", pot: 6, stack: 97, pre: f => `The Small Blind raised to ${f.pot / 2}bb and the Big Blind called.` },
  SB_BB_L:   { name: "Limped pot", ip: "BB", oop: "SB", pot: 2, stack: 99, pre: () => "The Small Blind limped and the Big Blind checked." },
  SB_BB_LR:  { name: "Limp, then raise", ip: "BB", oop: "SB", pot: 5, stack: 97.5, pre: f => `The Small Blind limped, the Big Blind raised to ${f.pot / 2}bb and the Small Blind called.` },
  BTN_BB_3B: { name: "3-bet pot", ip: "BTN", oop: "BB", pot: 22.5, stack: 89, pre: f => `The Button raised, the Big Blind 3-bet to ${(f.pot - 0.5) / 2}bb and the Button called.` },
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
      postLoadError = location.protocol === "file:" ? "Open RangeLab from its web address (not as a saved file) to load the flops."
        : "Couldn’t load the flop data. Check your connection and try again.";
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
const KIND_NAME = { first: "first to act", vsCheck: "after a check", vsBet: "facing a bet", vsRaise: "facing a raise" };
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
const postStatName = key => { const [s, k] = key.split(":"), name = KIND_NAME[k][0].toUpperCase() + KIND_NAME[k].slice(1);
  return POST_SPOTS_PRESENT.length > 1 ? `${(POST_SPOTS[s] || { name: s }).name}: ${KIND_NAME[k]}` : name; };
function actLabel(a, f, path, p) {
  const w = a.split(" ")[0], amt = amtOf(a);
  if (w === "CHECK") return ["Check", "", "--call"];
  if (w === "FOLD") return ["Fold", "", "--fold"];
  if (w === "CALL") return ["Call", `${+toCallAt(path, p).toFixed(2)}bb more`, "--call"];
  if (w === "BET" && amt >= f.stack - 0.01) return ["All-in", `${amt}bb`, "--raise"];
  if (w === "BET") { const pot = potAt(f, path); return [`Bet ${amt}bb`, `${Math.round(amt / pot * 100)}% of pot`, amt / pot < 0.5 ? "--close" : "--raise"]; }
  if (amt >= f.stack - 0.01) return ["All-in", `${amt}bb`, "--raise"];
  return [`Raise to ${amt}bb`, "", "--raise"];
}
// "The Big Blind checked. You bet 2bb. The Big Blind raised to 7bb."
function narrate(f, path, p) {
  const m = spotMeta(f), seats = [m.ip, m.oop], out = []; let actor = 1;
  for (const a of pathActs(path)) {
    const w = a.split(" ")[0], who = actor === p ? "You" : `The ${SEAT_NAME[seats[actor]].replace(/ \(.*\)/, "")}`;
    if (w === "CHECK") out.push(`${who} checked.`);
    else if (w === "BET") out.push(`${who} bet ${amtOf(a)}bb.`);
    else if (w === "RAISE") out.push(`${who} raised to ${amtOf(a)}bb.`);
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
  $("#situation").textContent = postLoadError || "Loading flops…";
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
    const label = isHero ? "You" : !active ? "Folded" : w === "CHECK" ? "Checked" : w === "BET" ? "Bet" : w === "RAISE" ? (checked[pl] ? "Check-raised" : "Raised") : "";
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${f.stack}bb</small></div><span class="st">${label}</span></div>`;
    if (s === "BTN") html += dealerHTML(slot);
    if (active && c[pl] > 0) { const p = chipPos(slot); html += `<div class="bet ${aggr ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${c[pl]}</div>`; }
  });
  html += `<div class="pot post">Pot<b>${f.pot}bb</b></div>`;
  html += `<div class="board">${boardCards(f.b).map(cardHTML).join("")}</div>`;
  html += `<div class="herocards post-hero">${comboCards(combo).map(cardHTML).join("")}</div>`;
  return html;
}
function postTipHTML(f, path) {
  const m = spotMeta(f), p = f.n[path].p, kind = nodeKind(path), call = toCallAt(path, p), pot = potAt(f, path);
  let h = `<p><b>After the flop</b>: ${m.pre ? m.pre(f) : ""} ${narrate(f, path, p)}</p>`;
  if (kind === "first") h += `<p>You act first. You raised before the flop, so a bet now is a ${T("c-bet")}; checking keeps the pot small.</p>`;
  else if (kind === "vsCheck") h += `<p>Betting now is a ${T("c-bet")}. Small bets work on dry boards, big bets with strong hands and good ${T("draw", "draws")}.</p>`;
  else if (kind === "vsRaise" && pathActs(path).filter(a => a === "CHECK").length) h += `<p>A ${T("check-raise")} usually means a strong hand or a big ${T("draw")}. Calling costs ${+call.toFixed(2)}bb more.</p>`;
  if (call > 0) h += `<p>${T("pot odds", "Pot odds")}: you need to win about ${Math.round(call / (pot + call) * 100)}% of the time for a call to pay off.</p>`;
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
  let h = '<div class="grid postgrid" role="img" aria-label="Solver strategy for every starting hand">';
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
  $("#vTitle").textContent = grade === "good" ? "Correct" : grade === "close" ? "Okay" : "Mistake";
  const loss = hasEv ? Math.max(...ev) - ev[i] : null;
  kstats([{ big: `${fr[i]}%`, label: "how often perfect play does this", tone: grade },
    hasEv ? { big: loss < 0.005 ? "0bb" : `−${loss.toFixed(2)}bb`, label: loss < 0.005 ? "lost vs the best play: none" : "lost vs the best play (0 is perfect)", tone: loss <= EV_OK ? "good" : loss <= EV_CLOSE ? "close" : "bad" }
      : { big: topName, label: `perfect play's choice · ${fr[top]}%` }]);
  $("#vSub").textContent = grade === "good" && fr[i] < 90 ? "Perfect play mixes here." : "";
  $("#reason").innerHTML = postWhyDrill(f, node, path, top) + (ok ? "" : " You’ll see this hand again soon.");
  $("#strat").innerHTML = postRows(f, node, path, fr, i, hasEv ? ev : null);
  $("#evline").hidden = true; $("#evline").innerHTML = "";
  $("#fbChart").innerHTML = postGridHTML(f, node, path, spot.key);
  $("#fbChart").hidden = true; $("#chartToggle").textContent = "Show the chart for this spot";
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
  $("#mathTitle").textContent = { eq: "Who wins?", odds: "Pot odds and outs", dec: "Call or fold?" }[m];
  $("#mathSub").textContent = { eq: "Both players go all-in now. Guess how often your hand wins.", odds: "The numbers that tell you when a call is worth it.",
    dec: "You have a draw and face a bet. Is the price right?" }[m];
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

// ===== Math as pictures: the cards, the outs in the deck, the price as a bar =====
const mathCards = ex => `<div class="mcards"><div><small>Your hand</small><div class="mrow">${ex.hand.map(cardHTML).join("")}</div></div><div><small>Board</small><div class="mrow">${ex.board.map(cardHTML).join("")}</div></div></div>`;
// all 52 cards, one row per suit: outs lit, cards in sight crossed out
function deckHTML(ex) {
  const out = new Set(ex.outs), seen = new Set([...ex.hand, ...ex.board]);
  return `<div class="mdeck" aria-label="${ex.outs.length} outs">` + [0, 1, 2, 3].map(su => `<div class="mdr ${SUIT_CLS[su]}">` + [...RANKS].reverse().map(r => {
    const c = RANKS.indexOf(r) * 4 + su;
    return `<span class="${out.has(c) ? "out" : seen.has(c) ? "seen" : ""}">${r === "T" ? "10" : r}${SUIT_CH[su]}</span>`; }).join("") + "</div>").join("")
    + `<small><i class="out"></i> ${ex.outs.length} outs <i class="seen"></i> already in sight</small></div>`;
}
// the price: your call against everything you can win, as one bar; hit = your chance, as a marker
function priceBar(bet, pot, hit) {
  const total = pot + 2 * bet, need = bet / total * 100;
  return `<div class="mprice"><div class="mpbar"><i class="you" style="width:${need}%"></i><i class="win" style="width:${100 - need}%"></i>${hit !== undefined ? `<b class="hit" style="left:${Math.min(hit, 100)}%"></b>` : ""}</div>`
    + `<small><span><i class="you"></i> your call ${bet}bb</span><span><i class="win"></i> the pot + their bet ${Math.round((pot + bet) * 10) / 10}bb</span>${hit !== undefined ? `<span><b class="hit"></b> you hit ${Math.round(hit)}%</span>` : ""}</small></div>`;
}

// a bet size as a number: "½ pot", "⅔ pot", "1× pot", "1.5× pot"
const sizeTxt = f => ({ 0.25: "¼", 0.33: "⅓", 0.5: "½", 0.66: "⅔", 0.75: "¾" }[f] || f + "×") + " pot";
// the price table: bet size → how often a call must win. "on" marks the row of this question.
function priceTableHTML(on) {
  return `<div class="ptable" aria-label="Price of a call by bet size">` + [[0.25, "¼ pot"], [0.33, "⅓"], [0.5, "½"], [0.66, "⅔"], [0.75, "¾"], [1, "1× pot"]]
    .map(([f, l]) => `<span${f === on ? ' class="on"' : ""}><b>${l}</b>${PRICE(f)}%</span>`).join("") + `</div>`;
}

// ===== Quick math =====
let oq = null, oDone = false;
function newOdds() {
  oq = freshQuestion(oddsQuestion, S.mathMem); oDone = false;
  if (oq.type === "outs") oq.ex = outsExample(oq.outs, oq.flop ? 2 : 1);
  $("#oQ").innerHTML = oq.type === "pot"
    ? `Pot: <b>${oq.pot}bb</b><br>Opponent bets <b>${sizeTxt(oq.frac)}</b>: ${oq.bet}bb.<br>How often must you win for a call to pay off?`
    : `${mathCards(oq.ex)}You have ${oq.label}: <b>${oq.outs} ${T("outs")}</b>.<br>${oq.flop ? "Two cards to come." : "One card to come."}<br>What’s your chance to hit?`;
  $("#oOpts").innerHTML = oq.options.map(o => `<button class="opt" data-v="${o}">${o}%</button>`).join("");
  $("#oResult").hidden = true;
}
$("#oOpts").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b || oDone) return; oDone = true;
  const ok = +b.dataset.v === oq.answer; bump(S.stats.odds, ok); rememberQuestion(S.mathMem, oq.key, ok); save();   // free practice: the math stage counts call or fold only
  [...$("#oOpts").children].forEach(x => { if (+x.dataset.v === oq.answer) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); x.disabled = true; });
  $("#oResult").className = "result " + (ok ? "good" : "bad");
  $("#oIcon").textContent = ok ? "✓" : "✕";
  $("#oTitle").textContent = ok ? "Correct" : `It’s ${oq.answer}%`;
  if (oq.type === "pot") {
    const total = Math.round((oq.pot + oq.bet * 2) * 10) / 10;
    $("#oSub").textContent = "Remember it by bet size:";
    $("#oWhy").innerHTML = priceBar(oq.bet, oq.pot) + priceTableHTML(oq.frac <= 1 ? oq.frac : null)
      + `A bet of ${sizeTxt(oq.frac)} needs <b>${oq.answer}%</b> (${oq.bet} ÷ ${total}, whatever the pot). If you win more often than that, call.`;
  } else {
    $("#oSub").textContent = "Quick way to work it out:";
    $("#oWhy").innerHTML = deckHTML(oq.ex) + `${oq.outs} outs × ${oq.flop ? 4 : 2} = ${oq.rule}%. The exact number is ${oq.answer}%. Close enough at the table.`;
  }
  $("#oResult").hidden = false; $("#oNext").focus({ preventScroll: true });
});
$("#oNext").onclick = newOdds;

// ===== Call or fold: chance to hit vs. the price =====
let dq = null, dDone = false;
function newDecision() {
  dq = freshQuestion(decisionQuestion, S.mathMem); dDone = false;
  dq.ex = outsExample(dq.outs, dq.street === "turn" ? 1 : 2);
  const when = dq.allin ? "Your opponent is <b>all-in</b>, so you see both the turn and the river."
    : dq.street === "flop" ? "On the <b>flop</b>. You see one more card before the next bet." : "On the <b>turn</b>. One card to come.";
  $("#dQ").innerHTML = `${mathCards(dq.ex)}Pot: <b>${dq.pot}bb</b><br>Opponent bets <b>${sizeTxt(dq.frac)}</b>: ${dq.bet}bb.<br>You have ${dq.label}: <b>${dq.outs} ${T("outs")}</b>.<br>${when}`;
  [...$("#dOpts").children].forEach(x => { x.classList.remove("right", "wrong"); x.disabled = false; });
  $("#dResult").hidden = true;
}
$("#dOpts").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b || dDone) return; dDone = true;
  const ok = b.dataset.v === dq.answer; bump(S.stats.dec, ok); rememberQuestion(S.mathMem, dq.key, ok); save(); if (window.PATH_READY) pathMathAnswer(ok);
  [...$("#dOpts").children].forEach(x => { if (x.dataset.v === dq.answer) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); x.disabled = true; });
  $("#dResult").className = "result " + (ok ? "good" : "bad");
  $("#dIcon").textContent = ok ? "✓" : "✕";
  $("#dTitle").textContent = (ok ? "Correct: " : "Better: ") + (dq.answer === "call" ? "call" : "fold");
  $("#dSub").textContent = "Chance to hit vs. the price:";
  const total = Math.round((dq.pot + dq.bet * 2) * 10) / 10;
  $("#dWhy").innerHTML = priceBar(dq.bet, dq.pot, dq.rule) + priceTableHTML(dq.frac) + deckHTML(dq.ex) + `You need: a bet of ${sizeTxt(dq.frac)} → <b>${dq.need}%</b> (${dq.bet} ÷ ${total}).<br>`
    + `You hit: ${dq.outs} outs × ${dq.allin ? 4 : 2} ≈ <b>${dq.rule}%</b> (exactly ${dq.hit}%).<br>`
    + (dq.answer === "call" ? `You hit more often than you need, so the call pays off.` : `You hit less often than you need, so the call loses money.`)
    + (!dq.allin && dq.street === "flop" ? `<br>Times 4 only counts when you surely see both cards. Here another bet can come on the turn, so use times 2.` : "");
  $("#dResult").hidden = false; $("#dNext").focus({ preventScroll: true });
});
$("#dNext").onclick = newDecision;

// ===== Charts =====
function renderCharts() {
  if (PRE_SOLVED) $("#chartSource").textContent = `The first two chart types come from a preflop solve (GTOpen, ${PRE_DATA.meta.players}-max, ${PRE_DATA.meta.stack}bb, ${PRE_DATA.meta.rake_pct ? PRE_DATA.meta.rake_pct + "% rake" : "no rake"}). A cell with two colors is a hand the solver mixes, or one so close between two plays that either is fine.`;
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
  $("#chartLegend").outerHTML = legendHTML(vs ? "vs" : "rfi", vs ? cur : limpsFrom(cur) ? "limp" : "").replace('<div class="legend">', '<div class="legend" id="chartLegend">');
  if (vs) { const st = vsStats(cur); $("#chartInfo").textContent = isRe(cur) || isRe4(cur) ? vsReason(cur) : VS_REASON[cur] ? `${VS_REASON[cur]} You 3-bet about ${Math.round(st.three)}% of hands and call about ${Math.round(st.call)}%.` : vsReason(cur); }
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
const bTruth = k => S.buildMode === "vs" ? vsAction(S.buildVs, k)
  : RFI_FREQ[S.buildPos] ? mixLetters(RFI_FREQ[S.buildPos][k], ["R", "L", "F"]) : ({ R: "R", M: "RF", F: "F" })[actionOf(S.buildPos, k)];
const bCls = a => S.buildMode === "vs" ? "v" + a : ({ R: "R", F: "F", L: "L" })[a] || "M";
function resetPaint() { paint = {}; ALL_KEYS.forEach(k => paint[k] = "F"); checked = false; showingAnswer = false; $("#buildResult").hidden = true; }
function renderBuild() {
  document.querySelectorAll("#buildSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === S.buildMode));
  const vs = S.buildMode === "vs", cur = bId();
  $("#buildChips").innerHTML = `<span>Spot:</span>` + (vs ? openIds() : POSITIONS).map(p =>
    `<button class="chip ${cur === p ? "on" : ""}" data-p="${p}" aria-pressed="${cur === p}">${vs ? spotLabel(p) : p}</button>`).join("");
  const bs = vs ? [["3", "3-bet", "r"], ["C", "Call", "c"], ["F", "Fold", "f"]]
    : [["R", "Raise", "r"]].concat(limpsFrom(S.buildPos) ? [["L", "Limp", "c"]] : []).concat([["F", "Fold", "f"]]);
  if (!bs.some(b => b[0] === brush)) brush = bs[0][0];
  $("#brushes").innerHTML = `<span class="note" style="margin:0">Brush:</span>` + bs.map(([a, l, c]) => `<button class="brush ${c}" data-b="${a}" aria-pressed="${brush === a}">${l}</button>`).join("");
  drawBuildGrid();
  $("#buildLegend").innerHTML = legendHTML(vs ? "vs" : "rfi", !vs && limpsFrom(S.buildPos) ? "limp" : "");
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
  $("#tiles").innerHTML = tile("Train", st.pre) + tile("Who wins", st.eq) + tile("Pot odds", st.odds) + tile("Call or fold", st.dec)
    + `<div class="tile"><span>Daily streak</span><b>${S.daily.streak}</b><small>best ${S.daily.best}</small></div>`;
  $("#pfBars").innerHTML = bars(PF_STACKS.map(x => [x + "bb", st.pf[x]]));
  $("#postStats").hidden = !HAS_POST;
  const postKeys = [...new Set(POST_LIST.flatMap(x => x.k.map(k => `${x.s}:${k}`)))].sort();
  $("#postBars").innerHTML = bars(postKeys.map(x => [postStatName(x), st.post[x] || { n: 0, c: 0 }]));
  const hs = st.handStreet || {};
  $("#handStats").hidden = !(st.hand && st.hand.n) && !(window.FH && FH.index);
  $("#handBars").innerHTML = bars([["Flop", hs.flop], ["Turn", hs.turn], ["River", hs.river]].map(([n, b]) => [n, b || { n: 0, c: 0 }]));
  const bb = Object.entries(S.buildBest);
  $("#buildBars").innerHTML = bb.length ? bb.map(([id, v]) => `<div class="bar"><span>${id.includes("_vs_") ? spotLabel(id) : id}</span><div class="track"><div class="fill" style="width:${v}%"></div></div><b>${v}%</b></div>`).join("")
    : `<p class="note" style="margin:0">Not tried yet. Go to Build.</p>`;
  $("#posBars").innerHTML = bars(POSITIONS.map(p => [p, st.pos[p]]));
  $("#vsBars").innerHTML = bars(VS_SPOTS.map(x => [spotLabel(x.id), st.vs[x.id]]));
  const miss = Object.entries(st.miss).sort((a, b) => b[1] - a[1]).slice(0, 8);
  $("#missList").innerHTML = miss.length ? miss.map(([k, n]) => {
    const [p, h] = k.split("|"), vs = p.includes("_vs_");
    if (p.startsWith("POST")) {
      const ci = p.indexOf(":"), fi = +p.slice(4, ci), path = p.slice(ci + 1), x = POST_LIST[fi];
      if (!x) return "";
      const f = POST[fi], node = f && f.n[path], fr = node && node.s[h];
      const best = fr ? ` <span>best: ${actLabel(node.a[fr.indexOf(Math.max(...fr))], f, path, node.p)[0].toLowerCase()}</span>` : "";
      return `<li><b>${comboCards(h).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join("")}</b> on ${x.b.replace(/(..)(?=.)/g, "$1 ")}, ${(POST_SPOTS[x.s] || { name: x.s }).name}, ${KIND_NAME[nodeKind(path)]}${best}<em>${n}×</em></li>`;
    }
    if (p.startsWith("PF")) {
      const role = p.slice(2, 6), stk = +p.slice(6), ev = pfEV(role, stk, h);
      return `<li><b>${h}</b> ${stk}bb ${role === "push" ? "SB" : "BB"} <span>best: ${Math.abs(ev) < PF_CLOSE ? "either" : ev > 0 ? (role === "push" ? "all-in" : "call") : "fold"}</span><em>${n}×</em></li>`;
    }
    const best = vs ? vsAction(p, h).split("").map(x => ({ "3": reName(p), C: "call", F: "fold" })[x]).join(" or ") : ({ R: "raise", M: "raise or fold", F: "fold" })[actionOf(p, h)];
    return `<li><b>${h}</b> ${vs ? spotLabel(p) : "from " + p} <span>best: ${best}</span><em>${n}×</em></li>`;
  }).join("") : `<li class="empty">No mistakes yet. Go to Train to start.</li>`;
}
$("#resetBtn").onclick = () => { if (!confirm("Reset all progress?")) return; S.stats = freshStats(); save(); renderStats(); };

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
