// Injected by hands/freeze.js into a RangeLab page that has the full-hand data (fh/). Uses the app's own globals
// (hand.js, ui.js, core.js) so the numbers match the drills: preflop charts, flop/turn strategies, the river worker.
// window.computeHand(hand, trace) -> per step { eq, solver?, rangeEq?, need? }
//   trace = replayBetting(hand) from hands/validate.js: [{ pot, folded }] per step
(() => {
  const BOARD_N = { pre: 0, flop: 3, turn: 4, river: 5 };
  const cardsOf = s => (s.match(/../g) || []).map(cardOf);
  const round100 = xs => xs.map(x => Math.round(x));

  // exact (core.js enumerates every board), and computed once per street and set of live players
  const eqCache = new Map();
  function tvEquity(h, st, tr, board) {
    const live = h.seats.filter(s => !tr.folded.includes(s.seat));
    if (live.length === 1) return { [live[0].seat]: 100 };
    const key = h.id + "|" + st.street + "|" + live.map(s => s.seat).join(",");
    if (!eqCache.has(key)) eqCache.set(key, round100(equityMulti(live.map(s => cardsOf(s.cards)), board.slice(0, BOARD_N[st.street]))));
    const eq = eqCache.get(key);
    return Object.fromEntries(live.map((s, i) => [s.seat, eq[i]]));
  }

  // ---- preflop: the charts the drills use ----
  function preSolver(h, st, raisesBefore) {
    const L = PRE_LINES[h.spot === "SB_BB" ? "SB" : h.spot.startsWith("CO") ? "CO" : "BTN"];
    const seat = h.seats.find(s => s.seat === st.actor), key = comboKey(seat.cards);
    let f = null, names;
    if (raisesBefore === 0 && st.actor === L.opener) { const o = openFreq(L.opener, key); f = o && [o[0], o[1], o[2]]; names = ["Raise", "Limp", "Fold"]; }
    else if (raisesBefore === 1 && st.actor === "BB") { f = vsFreq(L.open, key); names = ["3-bet", "Call", "Fold"]; }
    else if (raisesBefore === 2 && st.actor === L.opener) { f = vsFreq(L.re, key); names = ["4-bet", "Call", "Fold"]; }
    if (!f) return null;
    const w = st.action.split(" ")[0], mine = w === "raise" || w === "allin" ? 0 : w === "fold" ? 2 : 1;
    return [2, 1, 0].filter(i => names[i] !== "Limp" || f[1] > 0 || mine === 1).map(i => [names[i], Math.round(f[i]), i === mine]);
  }

  // ---- the river: same worker and settings as the full-hand drill ----
  function solveRiver(S, board) {
    const blocked = new Set(board);
    const players = [1, 0].map(p => {
      const w = S.W[p], keep = []; let max = 0;
      for (const c in w) if (!comboCards(c).some(x => blocked.has(x))) { keep.push(c); max = Math.max(max, w[c]); }
      const hands = [], weights = [];
      for (const c of keep) {
        let x = w[c];
        if (c === S.combos[p]) x = Math.max(x, max * 0.001);
        if (x < max * 0.002 && c !== S.combos[p]) continue;
        hands.push(c); weights.push(+x.toPrecision(4));
      }
      return { hands, weights };
    });
    const config = { board: board.map(cardStr), pot: Math.round(S.pot * 100), stack: Math.round(S.stack * 100),
      bet_sizes: RIVER_SIZES, include_all_in: true, max_raises: 2, players };
    return new Promise((res, rej) => {
      const wk = new Worker("river/worker.js", { type: "module" });
      wk.onmessage = e => { wk.terminate(); e.data.error ? rej(new Error("river solver: " + e.data.error)) : res(e.data); };
      wk.postMessage({ id: 1, config, iters: RIVER_ITERS });
    });
  }
  function riverNode(S) {
    const key = S.tok || "root";
    for (let pl = 0; pl < 2; pl++) {
      const prof = S.riv.players[pl].profile[key];
      if (!prof) continue;
      const p = pl === 0 ? 1 : 0, c = streetCommits(S.path), toCall = Math.max(0, c[1 - p] - c[p]);
      const a = prof.actions.map(t => t === "f" ? "FOLD" : t === "c" ? (toCall > 0 ? "CALL" : "CHECK")
        : t[0] === "b" ? `BET ${+(+t.slice(1) / 100).toFixed(1)}` : `RAISE ${+(c[1 - p] + +t.slice(1) / 100).toFixed(1)}`);
      const s = {};
      S.riv.players[pl].hands.forEach((hs, i) => { s[handKey(hs)] = prof.strategy[i].map(x => Math.round(x * 100)); });
      return { a, p, s, tokens: prof.actions, river: true };
    }
    return null;
  }
  // the node action that matches a scripted action ("bet 1.8" -> "BET 1.800000")
  function matchAction(node, action, stack, at) {
    const [w, x] = action.split(" "), W = w.toUpperCase();
    const amt = a => +a.split(" ")[1];
    let i = -1;
    if (W === "ALLIN") i = node.a.findIndex(a => /^(BET|RAISE)/.test(a) && amt(a) >= stack - 0.01);
    else if (W === "BET" || W === "RAISE") {
      let best = 1e9;
      node.a.forEach((a, j) => { if (a.startsWith(W) && Math.abs(amt(a) - +x) < best) { best = Math.abs(amt(a) - +x); i = j; } });
      if (best > 0.1) i = -1;
    } else i = node.a.findIndex(a => a.startsWith(W));
    if (i < 0) throw new Error(`${at}: "${action}" isn't in the solver tree here (options: ${node.a.join(", ")})`);
    return i;
  }

  window.computeHand = async function (h, trace) {
    const board = cardsOf(h.board), out = [];
    if (h.kind === "famous") return h.steps.map((st, i) => ({ eq: tvEquity(h, st, trace[i], board) }));
    if (!FH.index) await new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (FH.index) { clearInterval(t); res(); } else if (++n > 100) { clearInterval(t); rej(new Error("fh/index.json didn't load")); } }, 100); });
    let raises = 0, S = null;
    for (let i = 0; i < h.steps.length; i++) {
      const st = h.steps[i], at = `${h.id} step ${i + 1}`, r = { eq: null };
      if (st.street === "pre") {
        r.solver = preSolver(h, st, raises);
        if (/^(raise|allin)/.test(st.action)) raises++;
      } else {
        if (!S) {                                       // first postflop step: load the flop like goFlop does
          const set = board.slice(0, 3).map(cardStr).sort().join("");
          const ix = FH.index.find(x => x.s === h.spot && (x.b.match(/../g) || []).sort().join("") === set);
          if (!ix) throw new Error(`${at}: flop ${h.board.slice(0, 6)} isn't solved for ${h.spot}`);
          const f = await fhLoad(ix.s, ix.b), m = spotMeta(f);
          const rangeOf = p => { const nd = Object.values(f.n).find(n => n.p === p); return nd ? Object.keys(nd.s) : []; };
          const W = [0, 1].map(p => Object.fromEntries(rangeOf(p).map(c => [c, f.R && f.R[p][comboKey(c)] !== undefined ? f.R[p][comboKey(c)] : 1])));
          const pOf = seat => seat === m.ip ? 0 : seat === m.oop ? 1 : -1;
          const combos = [];
          for (const s of h.seats) {
            const p = pOf(s.seat), cs = [s.cards, s.cards.slice(2) + s.cards.slice(0, 2)];
            if (p < 0) throw new Error(`${at}: ${s.seat} isn't a player in ${h.spot}`);
            combos[p] = cs.find(c => W[p][c] > 0);
            if (!combos[p]) throw new Error(`${at}: perfect play never reaches this flop with ${s.seat}'s ${s.cards}`);
          }
          const prePot = trace[i - 1] ? trace[i - 1].pot : 0;
          if (Math.abs(prePot - f.pot) > 0.05) throw new Error(`${at}: the preflop pot is ${prePot}bb but ${h.spot} flops have ${f.pot}bb`);
          S = { f, m, pOf, W, combos, street: "flop", path: "", tok: "", line: null, turnCard: null, pot: f.pot, stack: f.stack, riv: null };
        }
        if (st.street !== S.street) throw new Error(`${at}: the ${S.street} isn't over yet`);
        const p = S.pOf(st.actor), ctx = { pot: S.pot, stack: S.stack, spot: S.f.spot };
        if (S.street === "river" && !S.riv) S.riv = await solveRiver(S, board);
        const node = S.street === "flop" ? S.f.n[S.path] || null : S.street === "turn" ? S.f.turn(S.line, S.turnCard, S.path) : riverNode(S);
        let ai = -1, label = null;
        if (!node) {
          // single-action nodes aren't stored: the out-of-position player's forced check
          if (!(S.path === "" && S.street !== "river" && st.action === "check" && p === 1)) throw new Error(`${at}: no solver node at "${S.path}"`);
          label = "CHECK";
        } else {
          if (node.p !== p) throw new Error(`${at}: the solver has the other player to act`);
          ai = matchAction(node, st.action, S.stack, at); label = node.a[ai];
          const fr = stratOf(node, S.combos[p]);
          if (!fr) throw new Error(`${at}: no strategy for ${st.actor}'s hand`);
          r.solver = postOrder(node.a).map(j => [actLabel(node.a[j], ctx, S.path, p)[0], fr[j], j === ai]);
          const toCall = toCallAt(S.path, p);
          r.need = toCall > 0 ? Math.round(toCall / (potAt(ctx, S.path) + toCall) * 100) : null;
          r.rangeEq = equityVsRange(comboCards(S.combos[p]), board.slice(0, BOARD_N[S.street]), S.W[1 - p], 3000);
          // narrow the actor's range by what this action says (as handApply)
          const w = S.W[p], nw = {}; let any = false;
          for (const c in w) { const x = stratOf(node, c); nw[c] = x ? w[c] * x[ai] / 100 : 0; if (nw[c] > 0) any = true; }
          if (any) Object.assign(w, nw);
        }
        const prev = S.path, w0 = label.split(" ")[0];
        S.path = prev ? prev + "/" + label : label;
        if (node && node.river) S.tok = S.tok ? S.tok + "/" + node.tokens[ai] : node.tokens[ai];
        if (w0 === "CALL" || (w0 === "CHECK" && prev !== "")) {   // street over (as handEndStreet)
          const c = streetCommits(S.path);
          S.pot += c[0] + c[1]; S.stack -= Math.max(c[0], c[1]);
          if (S.street === "flop") { S.line = S.path; S.turnCard = cardStr(board[3]); S.street = "turn"; }
          else if (S.street === "turn") { S.street = "river"; S.riv = null; }
          else S.street = "done";
          S.path = ""; S.tok = "";
        }
      }
      r.eq = tvEquity(h, st, trace[i], board);
      out.push(r);
    }
    return out;
  };
})();
