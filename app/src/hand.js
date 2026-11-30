
// ===== Full hand (#12): play a whole hand from the flop to the river against the solver =====
// Flop and turn strategies are precomputed (solver/fullhand/pack.py -> fh/<SPOT>/<board>.json.gz, listed in
// fh/index.json); the river is solved live in a Web Worker (river/worker.js) from the ranges the flop and turn
// play left. The opponent plays by sampling the solver's strategy for its cards; you are graded at every decision.
// var, not const/let: ui.js runs first and may ask for a hand before this part of the script has run
var FH = { index: null, cache: new Map(), worker: null, wid: 0, failed: "" };
var hand = null;
const cardStr = c => RANKS[c >> 2] + "shdc"[c & 3];
const handKey = c => { const [a, b] = comboCards(c); return a < b ? a + "," + b : b + "," + a; };
const RIVER_SIZES = [0.66], RIVER_ITERS = 150;

function fhInit() {
  fetch("fh/index.json").then(r => (r.ok ? r.json() : null)).then(ix => {
    if (!Array.isArray(ix) || !ix.length) throw new Error("no index");
    FH.index = ix;
    const spots = [...new Set(ix.map(x => x.s))];
    S.handSpots = (S.handSpots || []).filter(s => spots.includes(s));
    if (!S.handSpots.length) S.handSpots = spots.slice();
    if (document.querySelector('.view[data-view="train"]').classList.contains("picking")) renderPicker();
    if (S.mode === "hand") { renderTop(); nextSpot(); }
  }).catch(() => {
    FH.failed = "Full hands aren’t available right now.";
    if (S.mode === "hand") { S.mode = HAS_POST ? "post" : "rfi"; S.drill = ""; save(); showPicker(); }
  });
}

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

// ---- starting a hand ----
function handLoading(text) {
  $("#table").innerHTML = `<div class="oval"></div>`;
  $("#situation").textContent = text;
  $("#actionsWrap").hidden = true; $("#result").hidden = true; $("#tip").hidden = true; $("#reviewTag").hidden = true;
}
async function handNew() {
  spot = { hand: true }; answered = false; hand = null;
  if (!FH || !FH.index) { handLoading((FH && FH.failed) || "Loading full hands…"); return; }
  const pool = FH.index.filter(x => S.handSpots.includes(x.s));
  handLoading("Shuffling…");
  let f = null;
  for (let tries = 0; tries < 3 && !f; tries++) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    try { f = await fhLoad(pick.s, pick.b); } catch (e) { f = null; }
  }
  if (S.mode !== "hand") return;
  if (!f) { handLoading("Couldn’t load the hand data. Check your connection and try again."); return; }
  const rangeOf = p => { const nd = Object.values(f.n).find(n => n.p === p); return nd ? Object.keys(nd.s) : []; };
  const W = [0, 1].map(p => Object.fromEntries(rangeOf(p).map(c => [c, f.R && f.R[p][comboKey(c)] !== undefined ? f.R[p][comboKey(c)] : 1])));
  const board = boardCards(f.b), used = new Set(board);
  const pickCombo = w => {
    let tot = 0; const list = [];
    for (const c in w) { if (w[c] <= 0 || comboCards(c).some(x => used.has(x))) continue; tot += w[c]; list.push([c, tot]); }
    const x = Math.random() * tot; return (list.find(l => l[1] >= x) || list[0])[0];
  };
  const hero = Math.random() < 0.5 ? 0 : 1, combos = [];
  combos[hero] = pickCombo(W[hero]); comboCards(combos[hero]).forEach(c => used.add(c));
  combos[1 - hero] = pickCombo(W[1 - hero]); comboCards(combos[1 - hero]).forEach(c => used.add(c));
  hand = { f, hero, combos, W, board, used, street: "flop", path: "", tok: "", line: null, turnCard: null,
    streetPot: f.pot, streetStack: f.stack, story: [], decisions: [], over: false, finished: false, riv: null, solving: false };
  spot = { hand: true, key: comboKey(combos[hero]), pos: seatOf(f, hero) };
  handAdvance();
}

// ---- walking the tree ----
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
    let x = Math.random() * fr.reduce((a, b) => a + b, 0), ai = 0;
    while (ai < fr.length - 1 && (x -= fr[ai]) > 0) ai++;
    handApply(node.p, node.a[ai], node, ai);
  }
}
function dealCard() {
  const h = hand; let c;
  do c = Math.floor(Math.random() * 52); while (h.used.has(c));
  h.used.add(c); h.board.push(c); return c;
}
function handApply(p, a, node, ai) {
  const h = hand, w0 = a.split(" ")[0], prev = h.path;
  if (node && !node.river) {                            // narrow the actor's range by what this action says
    const w = h.W[p];
    for (const c in w) { const fr = node.s[c]; w[c] = fr ? w[c] * fr[ai] / 100 : 0; }
  }
  h.path = prev ? prev + "/" + a : a;
  if (node && node.river) h.tok = h.tok ? h.tok + "/" + node.tokens[ai] : node.tokens[ai];
  if (w0 === "FOLD") { h.over = true; h.winner = 1 - p; h.foldBy = p; return; }
  if (w0 === "CALL" || (w0 === "CHECK" && prev !== "")) handEndStreet();
}
function streetStory(h) {
  const m = spotMeta(h.f), seats = [m.ip, m.oop], out = []; let actor = 1;
  for (const a of pathActs(h.path)) {
    const w = a.split(" ")[0], who = actor === h.hero ? "You" : seats[actor];
    out.push(w === "CHECK" ? `${who} checked` : w === "BET" ? `${who} bet ${amtOf(a)}bb` : w === "RAISE" ? `${who} raised to ${amtOf(a)}bb`
      : w === "CALL" ? `${who} called` : `${who} folded`);
    actor = 1 - actor;
  }
  return out.join(", ");
}
function handEndStreet() {
  const h = hand, c = streetCommits(h.path), name = { flop: "Flop", turn: "Turn", river: "River" }[h.street];
  h.story.push(`<b>${name}</b> ${streetCards(h).map(cardInline).join("")}: ${streetStory(h)}.`);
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
  handRender(null);
  $("#situation").textContent = "River dealt. Working out the solver’s play…";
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
    if (e.data.id !== FH.wid || hand !== me) return;
    h.solving = false;
    if (e.data.error) { h.over = true; h.broken = true; h.riverError = e.data.error; handAdvance(); return; }
    h.riv = e.data; h.riverMs = e.data.ms;
    handAdvance();
  };
  FH.worker.postMessage({ id, config, iters: RIVER_ITERS });
}

// ---- screen ----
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
    const label = isHero ? "You" : !active ? "Folded" : h.foldBy === pl ? "Folded" : w === "CHECK" ? "Checked" : w === "BET" ? "Bet" : w === "RAISE" ? "Raised" : w === "CALL" ? "Called" : "";
    const stack = active ? +(h.streetStack - c[pl]).toFixed(2) : 100;
    html += `<div class="seat ${state}" style="left:${slot[0]}%;top:${slot[1]}%"><div class="disc"><b>${s}</b><small>${stack}bb</small></div><span class="st">${label}</span></div>`;
    if (s === "BTN") html += dealerHTML(slot);
    if (active && c[pl] > 0) { const p = chipPos(slot); html += `<div class="bet ${aggr ? "raise" : ""}" style="left:${p[0]}%;top:${p[1]}%"><i></i>${+c[pl].toFixed(2)}</div>`; }
  });
  html += `<div class="pot post">Pot<b>${+h.streetPot.toFixed(2)}bb</b></div>`;
  html += `<div class="board${h.board.length > 3 ? " wide" : ""}">${h.board.map(cardHTML).join("")}</div>`;
  html += `<div class="herocards post-hero">${comboCards(h.combos[h.hero]).map(cardHTML).join("")}</div>`;
  return html;
}
function handStoryHTML() {
  const h = hand, m = spotMeta(h.f);
  const lines = [`<b>Before the flop</b>: ${m.pre ? m.pre(h.f) : ""} You are the ${SEAT_NAME[seatOf(h.f, h.hero)].replace(/ \(.*\)/, "")} (${seatOf(h.f, h.hero)}).`].concat(h.story);
  return lines.map(l => `<p>${l}</p>`).join("");
}
function handRender(node) {
  $("#table").innerHTML = handTableHTML();
  $("#tip").innerHTML = handStoryHTML(); $("#tip").hidden = false;
  $("#reviewTag").hidden = true;
}
function handShowDecision(node) {
  const h = hand, ord = postOrder(node.a), ctx = handCtx();
  h.node = node; h.ord = ord; answered = false;
  handRender(node);
  const name = { flop: "Flop", turn: "Turn", river: "River" }[h.street], t = streetStory(h);
  $("#situation").textContent = `${name}: ${t ? t + ". " : ""}Your turn.`;
  $("#actions").className = "actions" + (node.a.length === 3 ? " three" : node.a.length >= 4 ? " four" : "");
  $("#actions").innerHTML = ord.map(i => {
    const [label, sub, color] = actLabel(node.a[i], ctx, h.path, node.p);
    const cls = color === "--fold" ? "fold" : color === "--call" ? "call" : color === "--close" ? "small" : "raise";
    return `<button class="act ${cls}" data-a="${i}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
  }).join("");
  $("#keysHint").textContent = "Keys: " + ord.map((i, n) => `${n + 1} ${actLabel(node.a[i], ctx, h.path, node.p)[0].toLowerCase()}`).join(", ");
  $("#result").hidden = true; $("#actionsWrap").hidden = false;
  renderTop();
}
function handAnswer(i) {
  const h = hand, node = h.node, combo = h.combos[h.hero], fr = stratOf(node, combo), ctx = handCtx();
  const ev = !node.river && node.e ? node.e[combo] : null, hasEv = !!evOf(ev);
  const grade = postGrade(fr, i, hasEv ? ev : null), ok = grade !== "bad";
  const label = a => actLabel(a, ctx, h.path, node.p)[0];
  const hs = S.stats.handStreet = S.stats.handStreet || {};
  bump(session, ok); bump(S.stats.pre, ok); bump(S.stats.hand, ok); bump(hs[h.street] = hs[h.street] || { n: 0, c: 0 }, ok); save();
  const top = fr.indexOf(Math.max(...fr)), topName = label(node.a[top]);
  h.decisions.push({ street: h.street, play: label(node.a[i]), grade });
  $("#result").className = "result " + grade;
  $("#vIcon").textContent = grade === "good" ? "✓" : grade === "close" ? "≈" : "✕";
  $("#vTitle").textContent = grade === "good" ? "Correct" : grade === "close" ? "Okay" : "Mistake";
  $("#vSub").textContent = grade === "good" && fr[i] < 90 ? `The solver mixes here. Most often: ${topName} (${fr[top]}%).`
    : grade === "good" ? `${topName}: the solver does this ${fr[top]}% of the time.`
    : `The solver ${fr[i] < 1 ? "never picks this" : `picks your play only ${fr[i]}% of the time`}. Most often: ${topName} (${fr[top]}%).`;
  $("#reason").innerHTML = `You have ${describeHand(comboCards(combo), h.board)}.`;
  $("#strat").innerHTML = postOrder(node.a).map(j => {
    const [name, , color] = actLabel(node.a[j], ctx, h.path, node.p);
    return `<div class="srow ${j === i ? "you" : ""}"><span>${name}</span><div class="sbar"><i style="width:${fr[j]}%;background:var(${color})"></i></div><em>${fr[j]}%</em></div>`;
  }).join("");
  let evHtml = "";
  if (hasEv && fr[i] < IN_MIX) {
    const best = ev.indexOf(Math.max(...ev)), loss = ev[best] - ev[i];
    evHtml = loss < 0.005 ? "This is the play that earns the most here." : `You lost <span class="${loss <= EV_OK ? "pos" : "neg"}">${loss.toFixed(2)}bb</span> compared with ${label(node.a[best]).toLowerCase()}.`;
  }
  const how = node.river ? `River strategy solved on your device just now (${RIVER_ITERS} iterations, one bet size of two thirds of the pot plus all-in).`
    : `Graded with the precomputed solver strategy (TexasSolver${h.f.exploit ? `, ${(+h.f.exploit).toFixed(2)}% from perfect` : ""}): a play it uses ${IN_MIX}%+ of the time is correct${hasEv ? `; a rare play is correct if it loses ${EV_OK}bb or less, okay up to ${EV_CLOSE}bb` : ""}.`;
  $("#evline").hidden = false;
  $("#evline").innerHTML = (evHtml ? evHtml + "<br>" : "") + `<details class="how"><summary>How is this graded?</summary><p class="note">${how}</p></details>`;
  $("#chartToggle").hidden = true; $("#fbChart").hidden = true;
  $("#nextBtn").textContent = "Continue";
  h.choice = i;
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  renderTop();
  $("#nextBtn").focus({ preventScroll: true });
  showResult();
}
function handContinue() {
  const h = hand;
  if (h.choice === undefined) return;
  const i = h.choice; h.choice = undefined;
  handApply(h.hero, h.node.a[i], h.node, i);
  handAdvance();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function handEnd() {
  const h = hand; h.finished = true; answered = true;
  if (h.path && !h.showdown) h.story.push(`<b>${{ flop: "Flop", turn: "Turn", river: "River" }[h.street]}</b> ${streetCards(h).map(cardInline).join("")}: ${streetStory(h)}.`);
  const c = streetCommits(h.path), pot = +(h.streetPot + (h.showdown ? 0 : 2 * Math.min(c[0], c[1]))).toFixed(2);
  const vil = 1 - h.hero, vc = comboCards(h.combos[vil]), hc = comboCards(h.combos[h.hero]);
  let title, sub, cls;
  if (h.broken) { title = "Hand stopped"; sub = h.riverError ? "The river solver failed on this device." : "This spot is missing from the data."; cls = "close"; }
  else if (!h.showdown) { const won = h.winner === h.hero; title = won ? `You won the ${pot}bb pot` : "You folded"; sub = won ? `The ${spotMeta(h.f)[vil === 0 ? "ip" : "oop"]} folded.` : `The pot was ${pot}bb.`; cls = won ? "good" : "close"; }
  else {
    while (h.board.length < 5) dealCard();
    const a = eval7([...hc, ...h.board]), b = eval7([...vc, ...h.board]);
    title = a > b ? `You won the ${pot}bb pot` : a < b ? `You lost the ${pot}bb pot` : `Split pot (${pot}bb)`;
    sub = `Showdown: they had ${vc.map(cardInline).join("")}.`; cls = a > b ? "good" : a < b ? "bad" : "close";
  }
  handRender(null);
  $("#situation").textContent = "Hand over.";
  const good = h.decisions.filter(d => d.grade !== "bad").length;
  $("#result").className = "result " + cls;
  $("#vIcon").textContent = cls === "good" ? "✓" : cls === "bad" ? "✕" : "•";
  $("#vTitle").textContent = title;
  $("#vSub").innerHTML = sub;
  $("#reason").innerHTML = h.decisions.length ? `Your decisions: ${good} of ${h.decisions.length} matched the solver. Winning or losing the pot is luck; the grades are what count.` : "You had no decisions this hand.";
  $("#strat").innerHTML = h.decisions.map(d => `<div class="srow"><span>${{ flop: "Flop", turn: "Turn", river: "River" }[d.street]}</span><div>${d.play}</div><em class="g-${d.grade}">${d.grade === "good" ? "Correct" : d.grade === "close" ? "Okay" : "Mistake"}</em></div>`).join("");
  $("#evline").hidden = false; $("#evline").innerHTML = `<div class="story">${handStoryHTML()}</div>`;
  $("#chartToggle").hidden = true; $("#fbChart").hidden = true;
  $("#nextBtn").textContent = "Next hand";
  $("#actionsWrap").hidden = true; $("#tip").hidden = true; $("#result").hidden = false;
  const handOk = h.decisions.length > 0 && h.decisions.every(d => d.grade !== "bad");
  if (h.decisions.length) { S.stats.hands = S.stats.hands || { n: 0, c: 0 }; bump(S.stats.hands, handOk); drillTick(handOk); }   // a hand counts once, right if no mistakes
  renderTop(); save();
  showResult();
}
fhInit();
