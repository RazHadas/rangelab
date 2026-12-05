// ===== Learning path: the stages and the bookkeeping (no DOM; tested by tests/unit/path.test.js) =====
// Eight stages, each a lesson, a drill and a pass bar on the most recent answers. Guided, not locked: path.js
// shows the current stage, but every stage and drill stays open. A passed stage is never un-passed.
var PATH = [
  { id: "open", name: "Opening when everyone folded", lessons: ["raise-first", "position"], drill: "rfi", window: 30, bar: 0.85 },
  { id: "vs-raise", name: "Facing a raise", lessons: ["three-or-fold"], drill: "vs", window: 30, bar: 0.8 },
  { id: "odds", name: "Math: pot odds", lessons: ["pot-odds", "quick-math"], drill: "math", window: 20, bar: 0.8 },
  { id: "vs-3bet", name: "Facing a 3-bet", lessons: ["facing-3bet"], drill: "vs3", window: 30, bar: 0.8 },
  { id: "cbet", name: "After the flop: betting first", lessons: ["cbet"], hand: "cbet-k73", drill: "post", kinds: ["first", "vsCheck"], window: 30, bar: 0.75 },
  { id: "defend", name: "After the flop: facing a bet", lessons: ["defend"], hand: "defend-k73", drill: "post", kinds: ["vsBet"], window: 30, bar: 0.75 },
  { id: "full", name: "A whole hand", lessons: ["full-hand"], drill: "hand", window: 10, bar: 0.6 },
  { id: "short", name: "Short stacks (tournaments)", lessons: ["push-fold"], drill: "pf", window: 30, bar: 0.85 },
];
const PATH_DAILY = 30, PATH_WARMUP = 5;

function freshPath() { return { recent: {}, passed: {}, read: {}, day: "", today: 0, warm: { day: "", left: 0, stage: "" } }; }
// which stage an answer belongs to: the drill played and, after the flop, the kind of spot dealt
function stageForAnswer(mode, kind) {
  if (mode === "post") return kind === "first" || kind === "vsCheck" ? "cbet" : kind === "vsBet" ? "defend" : null;
  return { rfi: "open", vs: "vs-raise", vs3: "vs-3bet", hand: "full", pf: "short", math: "odds" }[mode] || null;
}
const pathStage = id => PATH.find(s => s.id === id);
function rollDay(P, today) { if (P.day !== today) { P.day = today; P.today = 0; } }
// one graded answer: counts toward today and the stage's recent window; passes the stage when the bar is met
function recordAnswer(P, stageId, ok, today) {
  rollDay(P, today); P.today++;
  const st = pathStage(stageId); if (!st) return { passedNow: false };
  const r = P.recent[stageId] = (P.recent[stageId] || []).concat(ok ? 1 : 0).slice(-st.window);
  if (!P.passed[stageId] && r.length >= st.window && r.reduce((a, b) => a + b, 0) / st.window >= st.bar - 1e-9) { P.passed[stageId] = today; return { passedNow: true }; }
  return { passedNow: false };
}
function stageProgress(P, st) {
  const r = P.recent[st.id] || [], n = r.length;
  return { n, window: st.window, pct: n ? Math.round(r.reduce((a, b) => a + b, 0) / n * 100) : null, passed: !!P.passed[st.id] };
}
const availableStages = avail => PATH.filter(s => avail(s.drill));
const currentStage = (P, stages) => stages.find(s => !P.passed[s.id]) || null;
// players who trained before the path: a stage their lifetime stats already pass (on a window's worth) counts as passed
function migrate(P, stats, stages) {
  const sum = list => list.reduce((a, b) => ({ n: a.n + (b ? b.n : 0), c: a.c + (b ? b.c : 0) }), { n: 0, c: 0 });
  const ids = stats._ids || { vs: [], vs3: [] }, post = stats.post || {};
  const kinds = ks => sum(Object.keys(post).filter(k => ks.includes(k.split(":")[1])).map(k => post[k]));
  const of = {
    open: () => sum(Object.values(stats.pos || {})), "vs-raise": () => sum(ids.vs.map(i => (stats.vs || {})[i])),
    "vs-3bet": () => sum(ids.vs3.map(i => (stats.vs || {})[i])), odds: () => sum([stats.odds, stats.dec]),
    cbet: () => kinds(["first", "vsCheck"]), defend: () => kinds(["vsBet"]), full: () => stats.hands || { n: 0, c: 0 },
    short: () => sum(Object.values(stats.pf || {})),
  };
  const out = [];
  for (const st of stages) {
    if (P.passed[st.id]) continue;
    const s = of[st.id]();
    if (s.n >= st.window && s.c / s.n >= st.bar - 1e-9) { P.passed[st.id] = "migrated"; out.push(st.id); }
  }
  return out;
}
// the day's warm-up: once a day, a passed quick stage (not the math tab, not whole hands)
function warmupPick(P, stages, today, rng) {
  if (P.warm.day === today) return null;
  const pool = stages.filter(s => P.passed[s.id] && s.drill !== "math" && s.drill !== "hand");
  if (!pool.length) return null;
  const st = pool[Math.floor(rng() * pool.length)];
  P.warm = { day: today, left: PATH_WARMUP, stage: st.id };
  return st;
}

if (typeof module !== "undefined") module.exports = { PATH, PATH_DAILY, PATH_WARMUP, freshPath, stageForAnswer, recordAnswer, stageProgress, availableStages, currentStage, migrate, warmupPick };
