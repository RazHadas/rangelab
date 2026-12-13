// Extra numbers for the static topic pages (app/build_seo.py), computed once and cached in app/seo_extra.json:
//   cbet:     Button vs Big Blind c-bet by flop texture, from the 1,755 solved flops in app/post/BTN_BB (each flop weighted by
//             how many of the 22,100 real flops it stands for)
//   matchups: exact preflop all-in equity for well-known hand matchups (every board dealt, with the app's eval7)
//   flopOdds: exact chance to flop a pair, a set, a flush draw and more
//   norake:   the no-rake preflop solve's opening and defending numbers, for the rake comparison page
// Usage: node app/seo_extra.js > app/seo_extra.json   (build_seo.py runs it when the json is missing or older than the data)
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = f => fs.readFileSync(path.join(__dirname, "src", f), "utf8");
const ctx = vm.createContext({ console, Math, JSON, Set, Object, Array, Number, String, Map });
vm.runInContext(src("core.js").split("if (typeof module")[0] + "\n" + src("preflop_norake.js") + "\nglobalThis.K = { eval7, equityMulti, applyPreflop, rangeStats, vsStats, VS_SPOTS: () => VS_SPOTS, ALL_KEYS, RFI_FREQ: () => RFI_FREQ, VS_FREQ: () => VS_FREQ, POSITIONS, PN: PREFLOP_NORAKE };", ctx);
const K = ctx.K, RANKS = "23456789TJQKA", SU = "shdc";
const card = s => RANKS.indexOf(s[0]) * 4 + SU.indexOf(s[1]);

// ---- c-bet by texture
const dir = path.join(__dirname, "post", "BTN_BB");
const stored = new Set(fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5)));
// canonical name of a flop: try every suit relabelling and card order, keep the one that is a stored file
const perms = []; (function p(a, r) { if (!r.length) perms.push(a); r.forEach((x, i) => p([...a, x], r.filter((_, j) => j !== i))); })([], [0, 1, 2, 3]);
const weight = {};
for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) {
  let name = null;
  for (const pm of perms) {
    const cs = [a, b, c].map(x => (x >> 2) * 4 + pm[x & 3]).sort((x, y) => (y >> 2) - (x >> 2) || (x & 3) - (y & 3));
    const n = cs.map(x => RANKS[x >> 2] + SU[x & 3]).join("");
    if (stored.has(n)) { name = n; break; }
  }
  if (!name) throw new Error("no stored flop for " + [a, b, c]);
  weight[name] = (weight[name] || 0) + 1;
}
const keyOf = c => { const r1 = RANKS.indexOf(c[0]), r2 = RANKS.indexOf(c[2]); if (r1 === r2) return c[0] + c[2];
  return RANKS[Math.max(r1, r2)] + RANKS[Math.min(r1, r2)] + (c[1] === c[3] ? "s" : "o"); };
function texture(b) {
  const cs = b.match(/../g), rs = cs.map(c => RANKS.indexOf(c[0])).sort((x, y) => y - x), ss = new Set(cs.map(c => c[1])).size;
  const paired = new Set(rs).size < 3, hi = rs[0];
  const span = rs[0] - rs[2], conn = !paired && (span <= 4 || (rs[0] === 12 && rs[1] <= 3));
  return {
    high: hi === 12 ? "Ace-high" : hi === 11 ? "King-high" : hi === 10 ? "Queen-high" : hi === 9 ? "Jack-high" : hi === 8 ? "Ten-high" : "Nine-high or lower",
    suits: ss === 1 ? "One suit (monotone)" : ss === 2 ? "Two suits (flush draw possible)" : "Three suits (rainbow)",
    shape: paired ? "Paired" : conn ? "Connected (straight draws)" : "Unconnected",
  };
}
const groups = {}; let all = { w: 0, bet: 0, small: 0, big: 0 };
const add = (g, k, w, sh) => { const o = (groups[g] = groups[g] || {})[k] = (groups[g] || {})[k] || { w: 0, bet: 0, small: 0, big: 0, n: 0 };
  o.w += w; o.n++; o.bet += w * (sh.small + sh.big); o.small += w * sh.small; o.big += w * sh.big; };
const examples = [];
for (const name of stored) {
  const f = JSON.parse(fs.readFileSync(path.join(dir, name + ".json"), "utf8"));
  const n = f.n.CHECK; if (!n) continue;
  const hands = f.H[n.h].match(/..../g), k = n.a.length;
  let W = 0; const sums = n.a.map(() => 0);
  hands.forEach((c, j) => { const key = keyOf(c); const wv = f.R && f.R[n.p][key] !== undefined ? f.R[n.p][key] : 1; W += wv;
    for (let i = 0; i < k; i++) sums[i] += wv * n.s[j * k + i] / 100; });
  const sh = { small: 0, big: 0 };
  const bets = n.a.map((a, i) => [a, i]).filter(x => x[0].startsWith("BET")).sort((x, y) => +x[0].split(" ")[1] - +y[0].split(" ")[1]);
  if (bets[0]) sh.small = sums[bets[0][1]] / W; if (bets[1]) sh.big = sums[bets[1][1]] / W;
  const w = weight[name], t = texture(name);
  all.w += w; all.bet += w * (sh.small + sh.big); all.small += w * sh.small; all.big += w * sh.big;
  for (const g of ["high", "suits", "shape"]) add(g, t[g], w, sh);
  examples.push({ b: name, bet: sh.small + sh.big, small: sh.small, big: sh.big, w });
}
const fin = o => ({ share: o.w / 22100 * 100, bet: o.bet / o.w * 100, small: o.small / o.w * 100, big: o.big / o.w * 100, flops: o.n });
const cbet = { all: fin(all), groups: Object.fromEntries(Object.entries(groups).map(([g, v]) => [g, Object.fromEntries(Object.entries(v).map(([k, o]) => [k, fin(o)]))])),
  most: examples.sort((a, b) => b.bet - a.bet).filter(e => new Set(e.b.match(/../g).map(c => c[0])).size > 1).slice(0, 8).map(e => ({ b: e.b, bet: e.bet * 100, small: e.small * 100, big: e.big * 100 })),
  least: examples.slice(-8).reverse().map(e => ({ b: e.b, bet: e.bet * 100, small: e.small * 100, big: e.big * 100 })),
  pick: ["Ks7h2d", "As8h3d", "9s8h7d", "Js9s3s", "KsKh5s", "9s9h2s", "6s5h2h", "QsJhTd"].filter(b => stored.has(b)).map(b => { const e = examples.find(x => x.b === b); return { b, bet: e.bet * 100, small: e.small * 100, big: e.big * 100 }; }) };

// ---- exact preflop matchups
const M = [["As", "Ah", "Ks", "Kh", "AA vs KK"], ["Qs", "Qh", "As", "Kd", "QQ vs AKo"], ["Qs", "Qh", "As", "Ks", "QQ vs AKs"], ["2s", "2h", "As", "Kd", "22 vs AKo"],
  ["As", "Kd", "Ac", "Qh", "AKo vs AQo"], ["As", "Kd", "Js", "Th", "AKo vs JTo"], ["Js", "Jh", "8d", "7d", "JJ vs 87s"], ["As", "Ah", "8d", "7d", "AA vs 87s"],
  ["Ks", "Qd", "Ac", "2h", "KQo vs A2o"], ["Ts", "Th", "As", "Kd", "TT vs AKo"], ["As", "Kd", "Qs", "Jh", "AKo vs QJo"], ["7s", "7h", "Ac", "Kd", "77 vs AKo"]];
const matchups = M.map(([a, b, c, d, name]) => { const e = K.equityMulti([[card(a), card(b)], [card(c), card(d)]], []); return { name, a: a + b, b: c + d, ea: e[0], eb: e[1] }; });

// ---- exact flop odds (from your two cards, 50 unseen, 19,600 flops)
const C3 = 19600;
const comb = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
const flopOdds = {
  setOrBetterWithPair: (1 - comb(48, 3) / C3) * 100,        // a pocket pair: at least one more card of its rank
  pairOrBetterUnpaired: (1 - comb(44, 3) / C3) * 100,       // two different ranks: at least one card of either rank
  flushWithSuited: comb(11, 3) / C3 * 100,                  // suited cards: three more of the suit
  flushDrawWithSuited: comb(11, 2) * 39 / C3 * 100,         // exactly two more of the suit
  backdoorWithSuited: 11 * comb(39, 2) / C3 * 100,          // exactly one more of the suit
};
// ---- no-rake solve: opening and defending numbers
K.applyPreflop(K.PN);
const norake = { rfi: Object.fromEntries(K.POSITIONS.map(p => { const s = K.rangeStats(p); return [p, { pct: s.pct, limpPct: s.limpPct }]; })),
  vs: Object.fromEntries(K.VS_SPOTS().filter(s => !s.re && !s.re4).map(s => { const v = K.vsStats(s.id); return [s.id, { three: v.three, call: v.call, defend: v.defend }]; })),
  hands: Object.fromEntries(K.POSITIONS.map(p => [p, K.RFI_FREQ()[p]])), vsHands: { BB_vs_BTN: K.VS_FREQ().BB_vs_BTN, BTN_vs_CO: K.VS_FREQ().BTN_vs_CO } };
process.stdout.write(JSON.stringify({ cbet, matchups, flopOdds, norake }));
