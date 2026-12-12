
// ===== Learn: short lessons with worked hands =====
// Every number in a lesson is read from the app's solver data when the lesson opens, so the lessons always
// agree with the drills. Each lesson ends with a button that opens the matching drill.
const fq = n => `${Math.round(n)}%`;
const PRE = () => (PRE_SOLVED ? PRE_DATA : null);
const rfiF = p => (PRE() && PRE().rfi[p] ? PRE().rfi[p].freq : { raise: rangeStats(p).pct, limp: 0 });
const vsF = id => (PRE() && PRE().vs[id] ? PRE().vs[id].freq : null);
const vs3F = id => (PRE() && PRE().vs3[id] ? PRE().vs3[id].freq : null);
const seatWord = p => SEAT_NAME[p].replace(/ \(.*\)/, "");

// one worked hand: cards, the spot in words, the solver's mix as bars, then the explanation
function exHTML({ title, cards, spotText, rows, explain }) {
  const bars = rows.map(([name, color, v]) => `<div class="srow"><span>${name}</span><div class="sbar"><i style="width:${v}%;background:var(${color})"></i></div><em>${Math.round(v)}%</em></div>`).join("");
  return `<div class="ex"><div class="ex-head"><div class="ex-cards">${cards.map(cardHTML).join("")}</div><div><b>${title}</b><small>${spotText}</small></div></div>
    <div class="strat">${bars}</div><p>${explain}</p></div>`;
}
function rfiEx(pos, key, explain) {
  const f = RFI_FREQ[pos] ? RFI_FREQ[pos][key] : [actionOf(pos, key) === "R" ? 100 : 0, 0, actionOf(pos, key) === "R" ? 0 : 100];
  const rows = [["Raise", "--raise", f[0]]].concat(limpsFrom(pos) ? [["Limp", "--call", f[1]]] : []).concat([["Fold", "--fold", f[2]]]);
  return exHTML({ title: `${key} in the ${pos}`, cards: cardsForKey(key), spotText: SEATS.indexOf(pos) === 0 ? "You are first to act." : "Everyone before you folded.", rows, explain });
}
function vsEx(id, key, explain) {
  const sp = VS[id], f = VS_FREQ[id] ? VS_FREQ[id][key] : null;
  if (!sp || !f) return "";
  const spotText = sp.re ? `You opened to ${sp.openTo}bb; the ${sp.opener} 3-bet to ${sp.facing}bb.` : `The ${sp.opener} raised to 2.5bb.`;
  return exHTML({ title: `${key} in the ${sp.hero}`, cards: cardsForKey(key), spotText,
    rows: [[reName(id), "--raise", f[0]], ["Call", "--call", f[1]], ["Fold", "--fold", f[2]]], explain });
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
    el.outerHTML = exHTML({ title: `${m.name}, flop ${boardCards(f.b).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join(" ")}`,
      cards: boardCards(f.b), spotText: `${narrate(f, path, -1) || "First to act."} How the ${who}'s whole range plays:`, rows, explain: explain(sh, node, f) });
  });
  return `<div class="ex" id="${id}"><p class="note">Loading the solver's flop…</p></div>`;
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
    el.outerHTML = exHTML({ title: `${comboCards(key).map(c => RANKS[c >> 2] + SUIT_CH[c & 3]).join(" ")} on ${bd}`, cards: comboCards(key),
      spotText: `${spotMeta(f).name}. ${narrate(f, path, -1) || "First to act."} You have ${describeHand(comboCards(key), boardCards(f.b))}.`, rows, explain });
  });
  return `<div class="ex" id="${id}"><p class="note">Loading the solver's flop…</p></div>`;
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
      return [`Turn ${RANKS.indexOf(card[0]) >= 0 ? (card[0] === "T" ? "10" : card[0]) : card[0]}${SUIT_CH["shdc".indexOf(card[1])]}`, "--raise", W ? B / W : 0];
    }).filter(Boolean);
    el.outerHTML = exHTML({ title, cards: boardCards(f.b), spotText: "Flop checked through. Share of the range that bets, by turn card:", rows, explain: explain(rows) });
  }).catch(() => { const el = document.getElementById(id); if (el) el.remove(); });
  return `<div class="ex" id="${id}"><p class="note">Loading the solver's turn…</p></div>`;
}
const practice = (label, set) => `<button class="primary practice" data-set='${JSON.stringify(set)}'>${label}</button>`;

var LESSONS = [   // var: ui.js may route to #learn before this part of the script has run

  { id: "basics", title: "The words of poker", blurb: "Seats, blinds, hand names and what you can do. The first two minutes.",
    body: () => {
      const hand = k => `<span class="ex-cards inline">${cardsForKey(k).map(cardHTML).join("")}</span>`;
      return `<p>Everything in RangeLab uses a few short words. Here they are, once. You can always tap a dotted word to see it again, or press ? for the full list.</p>
      <h3>The table</h3>
      <p>Six players sit at the table. Each seat has a short name, in the order they act before the flop:
      ${T("UTG")}, ${T("HJ")}, ${T("CO")}, ${T("BTN")} (the Button, the dealer), ${T("SB")} and ${T("BB")} (the two blinds).
      The Button acts last after the flop, which is why it is the best seat.</p>
      <h3>Blinds and big blinds</h3>
      <p>Before the cards come, the Small Blind puts in half a chip and the Big Blind one chip, so there is something to win.
      All bets here are counted in big blinds, written ${T("bb")}: "raise to 2.5bb" means two and a half big blinds. Everyone starts with ${T("100bb")}: that is your ${T("stack")}, the chips you have left.</p>
      <h3>Hand names</h3>
      <p>Your two cards get a short name: the two ranks, highest first, then <b>s</b> if they share a suit (${T("suited")}) or <b>o</b> if they don't (${T("offsuit")}).
      ${T("T")} means Ten.</p>
      <ul class="basics-hands">
        <li>${hand("AKs")}<span><b>AKs</b>: Ace and King of the same suit</span></li>
        <li>${hand("AKo")}<span><b>AKo</b>: Ace and King of different suits</span></li>
        <li>${hand("88")}<span><b>88</b>: a pair of eights (pairs need no letter)</span></li>
      </ul>
      <h3>What you can do</h3>
      <ul>
        <li><b>${T("fold")}</b>: give up the hand.</li>
        <li><b>check</b>: pass without betting, when nobody has bet.</li>
        <li><b>${T("call")}</b>: match the bet.</li>
        <li><b>bet / raise</b>: put in more. The first raise is an ${T("open")}; a re-raise before the flop is a ${T("3-bet")}.</li>
      </ul>
      <h3>The four rounds</h3>
      <p>${T("preflop")} (just your two cards), then the flop (three cards on the table), the turn (one more) and the river (the last). Each round is also called a ${T("street")}.
      You'll start with preflop, where most of the money is won or lost, and reach the later rounds step by step.</p>
      <h3>Solver and range</h3>
      <p>The answers in RangeLab come from a ${T("solver")}: a program that works out the best play. It doesn't guess your opponent's exact cards.
      It thinks about their ${T("range")}: all the hands they could have, given what they did so far.</p>`;
    } },

  { id: "raise-first", title: "Raise first, don’t limp", blurb: "Why the solver opens with a raise from every seat but the Small Blind.",
    body: () => {
      const seats = ["UTG", "HJ", "CO", "BTN"].map(p => `${p} ${fq(rfiF(p).raise)}`).join(", "), sb = rfiF("SB");
      return `<p>When everyone folds to you, there are three things you can do: fold, call the big blind (a ${T("limp")}), or raise.
      ${(() => { const m = Math.max(...["UTG", "HJ", "CO", "BTN"].map(p => rfiF(p).limp)); return m < 1 ? "From the first four seats the solver <b>never limps</b>. It raises or it folds." : `From the first four seats the solver <b>almost never limps</b> (at most ${fq(m)} of hands, ${PRE().meta.rake_pct ? "with" : "without"} rake). It raises or it folds.`; })()} It opens ${seats} of hands.</p>
      <h3>Why a raise beats a limp</h3>
      <ul>
        <li><b>You can win right away.</b> A raise to 2.5bb often makes everyone fold, and you take the 1.5bb of blinds without a flop. A limp almost never wins the pot before the flop.</li>
        <li><b>You keep the lead.</b> The raiser is the player the others expect to have the best hand. After the flop, a small ${T("c-bet")} from the raiser wins a lot of pots.</li>
        <li><b>Limping invites trouble.</b> The players behind you get a cheap price to play, or can raise your weak limp and push you off your hand.</li>
        <li><b>You build the pot with good hands.</b> The hands you play are better than average, so you want more chips in the middle.</li>
      </ul>
      <h3>The one exception: the Small Blind</h3>
      <p>When everyone folds to the Small Blind, only the Big Blind is left, and it ${T("closes the action")}: it acts last, so nobody can raise after it. The Small Blind already has 0.5bb in,
      so a limp costs only 0.5bb more. Here the solver limps about ${fq(sb.limp)} of hands and raises about ${fq(sb.raise)}.
      It limps medium hands that play well against one opponent and are too weak to raise, like Q5s or KTo.</p>
      ${rfiEx("UTG", "A9o", `From the first seat five players are still to act, so the solver mixes A9o: it raises most of the time and folds the rest. Weak offsuit aces get ${T("dominated")} by stronger aces: when both hit the Ace, the better second card wins.`)}
      ${rfiEx("BTN", "Q5s", "On the Button only the two blinds are left, and you will act last after the flop. Even Q5s is a raise.")}
      ${rfiEx("SB", "KTo", "Against the Big Blind alone, KTo is often a limp: good enough to see a flop, not strong enough to raise when the Big Blind can 3-bet you.")}
      ${practice("Practice: no raise yet", { mode: "rfi" })}`;
    } },
  { id: "position", title: "Position: why the Button plays more hands", blurb: "The later you act, the more hands you can play.",
    body: () => `<p>${T("position", "Position")} is the order of acting after the flop. The Button acts last on every ${T("street")} (betting round), so it sees what the others do
      before it decides. Acting last is worth so much that the solver almost doubles its ${T("range")} (the hands it plays) from the first seat to the Button:</p>
      <div class="pbars">${["UTG", "HJ", "CO", "BTN", "SB"].map(p => `<div class="bar"><span>${p}</span><div class="track"><div class="fill" style="width:${rfiF(p).raise + rfiF(p).limp}%"></div></div><b>${fq(rfiF(p).raise + rfiF(p).limp)}</b></div>`).join("")}</div>
      <p>Two more reasons the range grows: there are fewer players left who could be holding a big hand, and on the Button only the two blinds
      are left, and both will play the hand out of position.</p>
      ${rfiEx("UTG", "KTo", "Five players are still to act behind you. Against strong ranges KTo is usually beaten by better kings and aces, so the solver folds it.")}
      ${rfiEx("CO", "KTo", "Two seats later the same hand is a clear raise: fewer players can have you beaten, and you will often have position.")}
      ${practice("Practice: open from every seat", { mode: "rfi" })}` },
  { id: "three-or-fold", title: "Facing a raise: 3-bet or fold", blurb: "Why the solver almost never just calls an open when it isn't in the blinds.",
    body: () => {
      const btn = vsF("BTN_vs_CO"), bb = vsF("BB_vs_BTN"), sb = vsF("SB_vs_BTN");
      return `<p>When someone opens and you are in the Hijack, Cutoff or Button, the solver almost never calls.
      On the Button against a Cutoff open it re-raises (${T("3-bet")}) ${btn ? fq(btn.threebet) : "about 10%"} of hands and ${btn && btn.call < 0.5 ? "never calls" : `calls only ${btn ? fq(btn.call) : "a little"}`}.</p>
      <h3>Why not call?</h3>
      <ul>
        <li><b>The blinds are still behind you.</b> If you call, the Small Blind or Big Blind can raise again (a "squeeze"), and your call gets wasted.</li>
        <li><b>A 3-bet can win now.</b> The opener folds a lot of hands to a 3-bet, and you win the pot without a flop.</li>
        <li><b>${T("rake", "Rake")}.</b> The cardroom takes a small cut of each pot: this solve uses 5% (up to 3bb). That cut makes small, close calls lose money, so borderline hands turn into folds.</li>
        <li><b>You keep the lead</b> when you 3-bet and get called, just like when you open.</li>
      </ul>
      <h3>The blinds are different</h3>
      <p>The Big Blind already has 1bb in and ${T("closes the action")}, so it gets a good price and no one can squeeze behind it.
      Against a Button open it calls ${bb ? fq(bb.call) : "a lot"} and 3-bets ${bb ? fq(bb.threebet) : "some"} of hands.
      The Small Blind calls a little (${sb ? fq(sb.call) : "some"}) because the Big Blind can still squeeze it.</p>
      ${vsEx("BTN_vs_CO", "77", "A medium pair on the Button. Calling would let the blinds squeeze; the solver 3-bets it and often takes the pot right there.")}
      ${vsEx("BTN_vs_CO", "98s", "A nice hand to play, but not strong enough to 3-bet, and calling is not an option here. So it folds.")}
      ${vsEx("BB_vs_BTN", "K9o", "In the Big Blind the same kind of hand is an easy call: you already paid 1bb, you close the action and you get a big discount.")}
      ${practice("Practice: facing a raise", { mode: "vs" })}`;
    } },
  { id: "pot-odds", title: "Pot odds: how much you need to win", blurb: "The price of a call, and why the Big Blind defends so wide.",
    body: () => `<p>${T("pot odds", "Pot odds")} compare what you pay with what you can win. You need to win at least
      <b>cost ÷ (pot after you call)</b> of the time for a call to pay off.</p>
      <h3>Example: Big Blind against a Button open</h3>
      <p>The Button raises to 2.5bb. The Small Blind folds. The pot is 2.5 + 0.5 + 1 = 4bb, and you need to put in 1.5bb more.
      After you call the pot is 5.5bb, so you need to win 1.5 ÷ 5.5 = <b>27%</b> of the time.</p>
      <p>Most hands have 27% ${T("equity")} (chance to win if all the cards were dealt now) against a wide Button ${T("range")}, so the Big Blind defends a lot of hands.
      A hand wins a bit less often than that number says: you act first after the flop, and you don't always get to see a ${T("showdown")} (the end of the hand, when cards are shown).
      So the solver still folds the very weakest hands.</p>
      <h3>Example: facing a bet after the flop</h3>
      <p>The pot is 24bb and your opponent bets 16bb, two thirds of the pot. After you call the pot is 24 + 16 + 16 = 56bb, so you need 16 ÷ 56 = 29%.
      A flush draw has about 36% to hit by the river with two cards to come, so calling is fine if you'll see both cards cheaply.</p>
      <h3>The price by bet size</h3>
      <p>The size of the pot doesn't change the answer. Only the size of the bet compared with the pot does, so players remember a short list instead of dividing:</p>
      <ul>
        <li>A quarter of the pot: <b>17%</b></li>
        <li>A third of the pot: <b>20%</b></li>
        <li>Half the pot: <b>25%</b></li>
        <li>Two thirds of the pot: <b>29%</b></li>
        <li>Three quarters of the pot: <b>30%</b></li>
        <li>The full pot: <b>33%</b></li>
      </ul>
      ${vsEx("BB_vs_BTN", "A2o", "A weak ace, but against a wide Button range it has more than the 27% equity it needs. Call.")}
      ${vsEx("BB_vs_BTN", "J4s", "Even with a good price, J4s is one of the hands that wins too little. The solver mostly folds it.")}
      ${practice("Practice: pot odds quiz", { tab: "math", mathMode: "odds" })}` },
  { id: "quick-math", title: "Quick math: call or fold with a draw", blurb: "Count your outs, use the rule of 4 and 2, and compare with the price.",
    body: () => `<p>You have a draw and your opponent bets. Two quick numbers decide it: how often you <b>hit</b>, and how often you <b>need</b> to win.
      If you hit more often than you need, call. If not, fold.</p>
      <h3>1. Count your outs</h3>
      <p>${T("outs", "Outs")} are the cards left in the deck that make your hand.</p>
      <ul>
        <li>${T("gutshot", "Gutshot")} straight draw (needs one card in the middle, like 9-8-6-5 needing a 7): <b>4</b> outs</li>
        <li>${T("open-ended", "Open-ended")} straight draw (open at both ends, like 9-8-7-6): <b>8</b> outs</li>
        <li>Flush draw: <b>9</b> outs</li>
        <li>Flush draw plus an ${T("overcard")} (a card higher than the board): about <b>12</b> outs</li>
        <li>Flush draw plus an open-ended straight draw: <b>15</b> outs</li>
      </ul>
      <h3>2. Turn outs into a chance to hit</h3>
      <p>The ${T("rule of 4 and 2")}: with one card to come, multiply your outs by <b>2</b>. With two cards to come, multiply by <b>4</b>.
      A flush draw is about 9 × 2 = 18% for one card and 9 × 4 = 36% for two.</p>
      <p>The catch: times 4 only counts if you surely see <i>both</i> cards. That's true when your opponent is all-in. When they bet on the flop
      and can bet again on the turn, you are only paying for the next card, so use times 2.</p>
      <h3>3. Work out the price</h3>
      <p>Use the bet size, as in the pot odds lesson: half the pot needs 25%, two thirds needs 29%, the full pot needs 33%.</p>
      <h3>Examples</h3>
      <ul>
        <li><b>Flop, flush draw, half-pot bet.</b> Pot 12, bet 6: you need 25%. One card is 9 × 2 = 18%. On the numbers alone, fold.</li>
        <li><b>Same, but the bet is all-in.</b> Now you see both cards: 9 × 4 = 36% beats 25%. Call.</li>
        <li><b>Turn, flush draw, small bet.</b> Pot 24, bet 6, a quarter of the pot: you need 17%. You hit 9 × 2 = 18% (the exact figure is about 20%). Call.</li>
        <li><b>Gutshot against a two-thirds bet.</b> 4 × 2 = 8% against 29%. Fold.</li>
      </ul>
      <p>Real play adds one more thing: when you hit, you often win more bets later (${T("implied odds")}). That's why the solver keeps calling some
      draws that are a little short on the numbers. Start with the quick math; it tells you how far off you are.</p>
      ${practice("Practice: call or fold", { tab: "math", mathMode: "dec" })}` },
  { id: "ev", title: "Expected value (EV)", blurb: "Chance times result, added up: is this call worth it on average?",
    body: () => `<p>${T("EV", "Expected value")} is what a play wins <i>on average</i>. For each outcome, multiply its chance by what you win or lose, then add them up.
      Above zero, the play makes money on average. Below zero, it loses.</p>
      <h3>Example: flush draw, one card to come</h3>
      <p>The pot is 16bb and your opponent bets 8. You call 8. You hit about 18% of the time (9 outs × 2). When you hit you win 24bb
      (the 16 in the pot plus their 8). When you miss you lose your 8.</p>
      <p><b>EV = 0.18 × 24 − 0.82 × 8 = 4.32 − 6.56 = −2.24bb.</b> On the numbers alone, fold. (${T("implied odds", "Implied odds")} can change that.)</p>
      <h3>Same draw, all-in</h3>
      <p>Now you see both cards, so you hit about 36%. <b>EV = 0.36 × 24 − 0.64 × 8 = 8.64 − 5.12 = +3.52bb.</b> Call.</p>
      <h3>EV and pot odds are the same thing</h3>
      <p>Break-even means EV = 0: chance × 24 = (1 − chance) × 8. That gives 8 ÷ 32 = <b>25%</b>, exactly the ${T("pot odds", "pot odds")} you already know.
      Win more often than that and the call has positive EV.</p>
      <h3>EV of a bluff</h3>
      <p>You bet 8 into 12. If they fold you win 12; if they call you lose 8. <b>EV = fold% × 12 − (1 − fold%) × 8.</b> It breaks even when they fold
      8 ÷ 20 = <b>40%</b> of the time. In general, a bet of B into a pot of P breaks even when they fold B ÷ (P + B) of the time. The c-bet defense lesson uses the same formula from the other side.</p>
      <h3>Plus EV, and you still lost?</h3>
      <p>Take the all-in call above and play it 100 times. You win 36 times: 36 × 24 = 864bb. You lose 64 times: 64 × 8 = 512bb.
      Net <b>+352bb, which is +3.52bb per hand.</b> Any single hand can lose; the average is what counts. Judge your decisions, not your results.</p>
      ${practice("Practice: call or fold", { tab: "math", mathMode: "dec" })}` },
  { id: "facing-3bet", title: "When your open gets 3-bet", blurb: "4-bet, call or fold after you open and someone re-raises.",
    body: () => {
      const a = vs3F("UTG_vs_BTN"), b = vs3F("BTN_vs_BB");
      return `<p>You open, and a player behind you 3-bets. Now you have to decide with the hands you opened.
      The solver keeps playing about half of its opening hands: from the first seat against a Button 3-bet it ${T("4-bet")}s (raises again) ${a ? fq(a.fourbet) : "~15%"}
      and calls ${a ? fq(a.call) : "~50%"} of the hands it opened.</p>
      <ul>
        <li><b>4-bet</b> the best hands (AA, KK, QQ, often AKs and JJ). They want to build a big pot.</li>
        <li><b>Call</b> strong hands that play well after the flop: suited aces, ${T("suited connectors")} (like 76s), medium pairs. You get a good price,
        because you already put 2.5bb in.</li>
        <li><b>Fold</b> the weak offsuit hands you opened (AJo, KJo against an early 3-bet). They are often ${T("dominated")}: the 3-bettor has a better hand with the same Ace or King.</li>
      </ul>
      <p>The Button calls a 3-bet from the Big Blind with many hands too, because the Button will have position after the flop.</p>
      ${vsEx("UTG_vs_BTN_3B", "AKo", "Strong, but from the first seat the solver mostly calls with AKo and 4-bets only some of the time. That keeps its 4-bets strong and its calling range protected.")}
      ${vsEx("UTG_vs_BTN_3B", "AJo", "A fine opening hand that does badly against a 3-bet: the hands that 3-bet often have AQ or AK. Fold.")}
      ${vsEx("BTN_vs_BB_3B", "76s", "With position for the rest of the hand, a suited connector is a good call. It makes straights and flushes that win big pots.")}
      ${practice("Practice: facing a 3-bet", { mode: "vs3" })}`;
    } },
  { id: "mixing", title: "Why the solver mixes", blurb: "Some hands are played two ways. How RangeLab grades them.",
    body: () => `<p>A ${T("solver")} sometimes plays the same hand two ways: raise 65% of the time and fold 35%, for example.
      That is a ${T("mixed", "mixed strategy")}. It happens when both plays earn almost the same, and playing only one of them would make you
      easy to read.</p>
      <p>For you, this means <b>both plays are fine</b>. RangeLab counts any play the solver uses at least ${PRE_MIX}% of the time as correct.
      Plays the solver uses less than that are where real mistakes are.</p>
      <p>After the flop, a play the solver uses at least ${IN_MIX}% of the time, or its top play, is correct. The app also knows how many bb
      each play earns there, so a rarer play is graded "okay" when it gives up ${EV_CLOSE}bb or less, and a mistake when it costs more.</p>
      ${rfiEx("UTG", "76s", "The solver raises 76s from the first seat about two thirds of the time. Raise or fold, both are graded correct.")}
      ${rfiEx("UTG", "KTo", "Here the mix is almost all fold. Raising KTo from the first seat is a real mistake.")}
      ${practice("Practice: no raise yet", { mode: "rfi" })}` },
  { id: "push-fold", title: "Short stacks: all-in or fold", blurb: "With 15bb or less, the best play is often all-in.",
    body: () => `<p>With a short ${T("stack")}, a normal raise commits a big part of your chips anyway. Going ${T("all-in")} puts maximum pressure on your
      opponent and you can never be bluffed after the flop. The charts here are exact (${T("Nash")} equilibrium), for the Small Blind against
      the Big Blind with no antes (no extra chips from every player before the deal).</p>
      <div class="pbars">${[5, 10, 15, 20].map(st => `<div class="bar"><span>${st}bb</span><div class="track"><div class="fill" style="width:${pfPct("push", st)}%"></div></div><b>${fq(pfPct("push", st))}</b></div>`).join("")}</div>
      <p>That is how often the Small Blind goes all-in with each stack. The shorter the stack, the wider the range: with 5bb the blinds are
      a big prize compared with what you risk.</p>
      <p>The Big Blind calls with fewer hands than the Small Blind pushes, because the caller risks the whole stack without the chance to
      win the blinds right away.</p>
      ${practice("Practice: short stack", { mode: "pf" })}` },
  { id: "cbet", title: "The flop c-bet: when and how big", blurb: "Small bets on dry boards, more checks and bigger bets on connected ones.",
    body: () => `<p>After raising before the flop, the raiser bets again on the flop: a ${T("c-bet")}. How often and how big depends on the
      ${T("flop texture", "board")}.</p>
      <h3>Dry, high boards: bet small and often</h3>
      <p>On a board like K♠7♥2♦ the raiser has many more kings and big pairs than the Big Blind, who would have 3-bet most of them.
      So the raiser bets a lot, and small: a small bet is enough to make weak hands fold.</p>
      ${flopEx("BTN_BB", "Ks7h2d", "CHECK", (sh, node) => `The Button bets about ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} of its range here, mostly with the small size.`)}
      <h3>Connected, middle boards: check more, bet bigger</h3>
      <p>On 9♠8♥7♦ the Big Blind's calling range hits hard: it has many straights, two pairs and draws. The raiser checks much more, and when it
      bets it often uses the big size, with very strong hands and good draws.</p>
      ${flopEx("BTN_BB", "9s8h7d", "CHECK", (sh, node) => `Here the Button checks about ${fq(sh[node.a.indexOf("CHECK")])} of its range. Compare with the king-high board above.`)}
      ${practice("Practice: after the flop", { mode: "post" })}` },
  { id: "defend", title: "Facing a c-bet: how often to defend", blurb: "If you fold too much, any bet wins. Minimum defense, explained.", body: null },
  { id: "bet-size", title: "Bet sizing: small or big?", blurb: "Why the solver bets a third of the pot on some boards and three quarters on others.",
    body: () => `<p>The flop drills give the raiser two sizes: about a third of the pot and about three quarters. Which one the solver picks
      depends on how far ahead its range is, and how much of that lead is made of very strong hands.</p>
      <ul>
        <li><b>Small bets</b> win when your whole range is ahead. You bet many hands, cheaply, and the opponent's weak hands have to fold or pay.
        Typical boards: high cards, dry, paired (K-7-2, K-K-5).</li>
        <li><b>Big bets</b> are for a <i>polarized</i> range: very strong hands and draws or bluffs, while medium hands check. Typical boards:
        connected middle cards (8-7-4, 9-8-5), where the caller has many good hands too.</li>
      </ul>
      ${flopEx("BTN_BB", "KsKh5s", "CHECK", (sh, node) => `On K-K-5 the Button bets about ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} of its range, mostly small: the Big Blind rarely has a king here.`)}
      ${flopEx("BTN_BB", "8s7h4d", "CHECK", (sh, node) => { const b = node.a.map((a, j) => [a, sh[j]]).filter(x => x[0].startsWith("BET")); return `On 8-7-4 the Button checks about ${fq(sh[node.a.indexOf("CHECK")])}. Its bets lean big: ${fq(b.length > 1 ? b[1][1] : 0)} of the range bets big and ${fq(b[0] ? b[0][1] : 0)} bets small.`; })}
      ${practice("Practice: after a check", { mode: "post", postKinds: ["vsCheck"] })}` },
  { id: "which-hands", title: "Which hands bet: value, bluffs and checks", blurb: "The same board, four hands, four different reasons.",
    body: () => `<p>A good betting range has two kinds of hands: <b>value bets</b> that want to be called by worse, and <b>bluffs</b> that want better hands to fold.
      The best bluffs have a draw (a semi-bluff): if they are called, they can still improve. Medium hands, not good enough to bet for value and
      too good to turn into a bluff, often check.</p>
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "KdQd", `Top pair with a good ${T("kicker")} (the Queen, the second card). Worse kings and sevens will call, so it bets for value, mostly small.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "JsTs", `No pair, but two ${T("overcard", "overcards")} to the seven, a ${T("backdoor draw", "backdoor")} straight draw and, with the K♠ on board, a backdoor flush draw (each needs both the turn and the river). It bets almost every time: a bluff that can still improve.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "AcQc", `Ace high beats many of the hands that would fold to a bet. Perfect play checks it a bit more than half the time to keep it as a hand that can win at ${T("showdown")}, and bets small the rest.`)}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "5c4c", "Little chance to win at showdown and almost nothing to hit, so it checks and gives up. The bluffs come from hands with backdoor draws, like J♠ T♠ above.")}
      ${practice("Practice: after a check", { mode: "post", postKinds: ["vsCheck"] })}` },
  { id: "check-raise", title: "The Big Blind's check-raise", blurb: "How often the defender fights back, and on which boards.",
    body: () => `<p>Out of position, the Big Blind checks to the raiser and then can fold, call or raise when the raiser bets. A ${T("check-raise")}
      is its strongest weapon: strong made hands and good draws raise, so the raiser can't bet freely.</p>
      <p>It raises most on <b>low, connected boards</b>, which hit the Big Blind's wide range (two pairs, sets, straight draws), and least on
      <b>high boards</b>, where the raiser has the big pairs.</p>
      ${flopEx("BTN_BB", "6s5h2h", "CHECK/BET 2.000000", (sh, node) => `On 6-5-2 the Big Blind raises about ${fq(sh[node.a.findIndex(a => a.startsWith("RAISE"))] || 0)} of its range against the small bet.`)}
      ${flopEx("BTN_BB", "AsKh6d", "CHECK/BET 2.000000", (sh, node) => `On A-K-6 it raises only about ${fq(sh[node.a.findIndex(a => a.startsWith("RAISE"))] || 0)}: the Button has most of the aces and kings.`)}
      ${practice("Practice: facing a bet", { mode: "post", postKinds: ["vsBet"] })}` },
  { id: "three-bet-pots", title: "3-bet pots: the 3-bettor leads", blurb: "When the Big Blind 3-bets and is called, it bets first and often.",
    body: () => `<p>In a 3-bet pot the player who made the last raise before the flop has the stronger range, even when it is out of position.
      When the Big Blind 3-bets the Button and gets called, the Big Blind usually bets the flop itself instead of checking to the Button.</p>
      <p>The pot is also big compared with the stacks: about 22bb in the middle and about 89bb behind (left in each ${T("stack")}). A small bet already puts on real pressure,
      and one or two more bets get all the chips in.</p>
      ${flopEx("BTN_BB_3B", "Ks7h3s", "", (sh, node) => `On K-7-3 the Big Blind bets about ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} of its range.`)}
      ${flopEx("BTN_BB_3B", "9s8h5d", "", (sh, node) => `Even on 9-8-5, a board that is better for the caller, it still bets about ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))}, more often with the big size.`)}
      ${practice("Practice: 3-bet pots", { mode: "post", postSpots: ["BTN_BB_3B"] })}` },
  { id: "textures", title: "Paired and one-suit boards", blurb: "Two board types that change the c-bet a lot.",
    body: () => `<p><b>Paired boards</b> rarely help either player, so whoever had the stronger range before the flop keeps it, and the raiser's bets are
      small. How often it bets depends on the pair: on a high pair like K-K-5 it bets a lot, on a middle pair like 9-9-2, which fits the
      Big Blind's range better, much less.</p>
      <p><b>One-suit boards</b> (three cards of the same suit) are different: anyone holding that suit has a flush draw, and some hands already have
      a flush. The ranges are closer, so the raiser checks more.</p>
      ${flopEx("BTN_BB", "9s9h2s", "CHECK", (sh, node) => `On 9-9-2 the Button bets about ${fq(node.a.reduce((t, a, j) => t + (a.startsWith("BET") ? sh[j] : 0), 0))} of its range, almost all of it with the small size.`)}
      ${flopEx("BTN_BB", "Js9s3s", "CHECK", (sh, node) => `On J-9-3 all spades it checks about ${fq(sh[node.a.indexOf("CHECK")])}.`)}
      ${practice("Practice: after the flop", { mode: "post" })}` },
  { id: "slowplay", title: "Slowplay: when to hide a strong hand", blurb: "Should you just call with aces to let more players in? What perfect play does.",
    body: () => `<p>A slowplay means playing a strong hand weakly (a limp, a call, a check) so that more players come in or your opponent bets for you.
      It sounds clever, but it costs money most of the time: every chip you don't put in with the best hand is a chip you can't win.</p>
      <h3>Before the flop: almost never</h3>
      <p>From every seat but the Small Blind, perfect play raises AA and KK every time, although it was allowed to limp. A raise still gets called by
      worse hands, players behind you can re-raise for you, and if you only limp your aces, observant players will notice.</p>
      ${rfiEx("UTG", "AA", "Raise every time. Being first to act with five players behind, you want the pot big with the best hand.")}
      <p>The exception is the Small Blind when everyone else folded. Only the Big Blind is left, it already has 1bb in, and the Small Blind's
      limping range needs strong hands too, or the Big Blind could attack every limp.</p>
      ${rfiEx("SB", "AA", "Here perfect play limps about half the time. The limps are protected: if the Big Blind raises, aces are happy to re-raise.")}
      <h3>After the flop: bet your very strong hands on dry boards</h3>
      <p>On a dry board like K♠7♥2♦ almost nothing can catch up, so you might think checking is free. But the opponent has few strong hands to bet
      for you, so perfect play bets its ${T("set", "sets")} (three of a kind with a pocket pair) for value.</p>
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "7s7d", "A set of sevens. The Button bets it every time: worse kings and sevens will pay.")}
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK/BET 2.000000", "2s2c", "In the Big Blind facing a small bet, a set doesn't just call. It raises to build the pot while the Button still has hands that pay.")}
      <p><b>When slowplaying makes sense:</b> very strong hands on boards where your opponent has many bluffs or medium hands that will bet,
      and against players who bet too much. Perfect play does this in small doses, mixed with its other checks.</p>
      ${practice("Practice: after the flop", { mode: "post" })}` },
  { id: "weak-players", title: "Against weaker players", blurb: "Perfect play is a safe default. How to adjust when the table plays badly.",
    body: () => `<p>Everything in RangeLab assumes the opponent plays perfectly too. That makes it a safe default: nobody can beat it in the long run.
      Real tables are full of mistakes, and the biggest profits come from adjusting to them. These adjustments are <b>not</b> solver output;
      they are standard advice, and you should only use them once you have seen a player repeat the mistake.</p>
      <ul>
        <li><b>Calls too much (a "calling station"):</b> stop bluffing, bet your good hands bigger and more often. They pay with worse.</li>
        <li><b>Folds too much:</b> bluff more, especially with small c-bets on dry boards. Give up quickly when they do fight back.</li>
        <li><b>Bets and raises too much:</b> check your strong hands more and let them bet for you; call their bets with more of your medium hands, even to the river.</li>
        <li><b>Plays too many hands before the flop:</b> raise bigger with your strong hands, so you play the pot against them alone, and play fewer hands that only win when they hit something big, like small suited cards.</li>
        <li><b>Too tight before the flop:</b> steal their blinds more often, and fold medium hands when they finally raise.</li>
      </ul>
      <p>Rule of thumb: start from perfect play, change <i>one</i> thing to attack the mistake you see, and go back to perfect play when you are not sure.</p>` },
  { id: "turn-cards", title: "The turn: which cards help whom", blurb: "A new card changes who is ahead. How betting changes card by card.",
    body: () => `<p>When both players check on the flop, both players still have wide ranges. The turn card decides who gains: high cards (kings, aces)
      mostly help the preflop raiser, who holds more of them, while low and middle cards, and cards that complete straights and flushes, help the
      caller, who has more small pairs, ${T("suited connectors")} and draws.</p>
      <p>Perfect play follows that: the player a card helps bets more on it.</p>
      ${turnEx("BTN_BB", "Ks7h3s", "", ["Ts", "9s", "5h", "Kd", "Ad"], "Big Blind leads the turn on K♠ 7♥ 3♠", rows => `The Big Blind bets about ${fq(rows[0][2])} on the 10♠ but only about ${fq(rows[rows.length - 1][2])} on the A♦: aces and kings belong to the Button.`)}
      ${turnEx("BTN_BB", "Ks7h3s", "CHECK", ["Kh", "As", "5h", "7s"], "Button bets after the Big Blind checks", rows => `The Button bets about ${fq(rows[0][2])} when another king arrives, and about ${fq(rows[rows.length - 1][2])} when the turn pairs the 7.`)}
      <p>Notice that the bettor changes with the card. That is why playing the turn well means asking "who does this card help?" before
      thinking about your own two cards.</p>
      ${practice("Play a full hand", { mode: "hand" })}` },
  { id: "full-hand", title: "Turn and river: ranges get narrower", blurb: "How every action tells you something, and how the full-hand mode works.",
    body: () => `<p>Every action narrows a range. A player who calls a flop bet rarely has nothing at all; a player who checks twice rarely has a very strong hand.
      By the river, each player's range is much narrower than before the flop.</p>
      <ul>
        <li><b>Turn:</b> cards that complete draws help the caller; high cards often help the preflop raiser.</li>
        <li><b>River:</b> no more cards are coming, so draws are either made or worthless. Bets get "polarized": very strong hands and bluffs bet,
        medium hands check and hope to win at showdown.</li>
      </ul>
      <p>In <b>Full hand</b> mode the flop and turn come from precomputed solves. The river is solved on your device the moment it is dealt,
      using both players' ranges as the flop and turn actions left them. The opponent plays each hand by sampling the solver's strategy for the
      cards it really holds.</p>
      ${practice("Play a full hand", { mode: "hand" })}` },
];
LESSONS.find(l => l.id === "defend").body = () => `<p>If you fold too often against bets, your opponent can bet any two cards and profit. A bet of B into a pot P is a
      profitable bluff when it makes you fold more than B ÷ (P + B) of the time.</p>
      <p>Against a bet of 73% of the pot (4bb into 5.5bb) a bluff needs you to fold 4 ÷ 9.5 = 42% of the time. So the rule of thumb is to keep playing
      (call or raise) with about <b>58%</b> of your range. That is the minimum defense frequency.</p>
      <p>It is a starting point, not a law. The Big Blind's range is weaker than the raiser's (it would have 3-bet its best hands), so the solver
      folds more than 42% here and accepts that some bluffs work. What matters is <i>which</i> hands keep playing: pairs, draws and
      ${T("overcard", "overcards")} with ${T("backdoor draw", "backdoor draws")}, not random high cards.</p>
      ${flopEx("BTN_BB", "Ks7h2d", "CHECK/BET 4.000000", (sh, node) => { const fi = node.a.indexOf("FOLD"); return `Facing the big bet on this dry king-high board, the Big Blind folds about ${fq(fi >= 0 ? sh[fi] : 0)} of its range and keeps playing the rest.`; })}
      ${flopEx("BTN_BB", "9s8h7d", "CHECK/BET 4.000000", (sh, node) => { const fi = node.a.indexOf("FOLD"); return `On 9-8-7 it folds about ${fq(fi >= 0 ? sh[fi] : 0)}. Here many of the hands it keeps are straights, two pairs and straight draws, so it also raises more.`; })}
      ${practice("Practice: facing a bet", { mode: "post", postKinds: ["vsBet"] })}`;

function renderLearn() {
  const id = location.hash.split("/")[1], lesson = LESSONS.find(l => l.id === id), box = $("#learnBody");
  document.querySelectorAll("#learnSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === "lessons"));
  if (id === "hands" && HANDS.length) { if (window.RP_READY) renderHands(location.hash.split("/")[2]); return; }   // replay.js, loaded after this file
  if (!lesson) {
    $("#learnTitle").textContent = "Learn"; $("#learnSub").hidden = false;
    box.innerHTML = (HANDS.length ? `<a class="handscard" href="#learn/hands"><b>Example hands</b><small>Watch hands play out street by street: every player’s cards, their chance to win, and what perfect play does.</small></a>` : "")
      + `<ol class="lessons">${LESSONS.map((l, i) => `<li><a href="#learn/${l.id}"><span class="ln">${i + 1}</span><span><b>${l.title}</b><small>${l.blurb}</small></span></a></li>`).join("")}</ol>`;
    return;
  }
  const i = LESSONS.indexOf(lesson), next = LESSONS[i + 1];
  $("#learnTitle").textContent = lesson.title; $("#learnSub").hidden = true;
  box.innerHTML = `<a class="back" href="#learn">‹ All lessons</a><article class="lesson">${lesson.body()}</article>`
    + (next ? `<a class="nextlesson" href="#learn/${next.id}">Next: ${next.title} ›</a>` : "");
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
