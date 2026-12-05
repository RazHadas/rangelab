// ===== Learning path: the card on Train, Continue, recording (logic in path_logic.js) =====
// Train opens on the path card: the current stage, progress to its bar, today's count and one Continue button.
// Continue runs the day's warm-up, then the stage's lesson (once), then its drill with the stage's options, so the
// player never picks a drill or touches a setting. "All stages" and "All drills" stay open to anyone who wants them.
const pathToday = () => dayStr();
const pathAvail = d => d === "math" ? true : drillAvailable(d);
const pathStages = () => availableStages(pathAvail);
const pathNum = st => pathStages().indexOf(st) + 1;
if (!S.path || typeof S.path !== "object") {
  S.path = freshPath();
  migrate(S.path, Object.assign({}, S.stats, { _ids: { vs: openIds(), vs3: reIds() } }), PATH);
  save();
}
S.path = Object.assign(freshPath(), S.path);

// the stage a Train answer belongs to right now (post: by the kind of spot dealt)
function pathStageNow(mode) {
  const kind = mode === "post" && spot && spot.path !== undefined ? nodeKind(spot.path) : null;
  return stageForAnswer(mode, kind);
}
// record one graded answer; returns the message to show (stage passed, warm-up over, done for today) or ""
function pathRecord(mode, ok) {
  const id = mode === "math" ? "odds" : pathStageNow(mode), P = S.path;
  const r = recordAnswer(P, id, ok, pathToday());
  let msg = "";
  if (P.warm.left > 0 && P.warm.day === pathToday() && id === P.warm.stage) {
    P.warm.left--;
    if (!P.warm.left) { const st = currentStage(P, pathStages()); msg = `<b>Warm-up done.</b>${st ? `Now: Stage ${pathNum(st)}, ${st.name}.<span class="sbtns"><button class="primary" data-path="${st.id}">Continue ›</button></span>` : ""}`; }
  }
  if (r.passedNow) {
    const st = pathStage(id), next = currentStage(P, pathStages());
    msg = `<b>Stage ${pathNum(st)} passed!</b>${next ? `Next: Stage ${pathNum(next)}, ${next.name}.<span class="sbtns"><button class="primary" data-path="${next.id}">Start ›</button><button class="ghost" data-keep>Keep practising</button></span>` : "That was the last stage. The path card now picks your weakest stage for practice."}`;
  }
  if (P.today >= PATH_DAILY && P.dailyShown !== pathToday()) {   // once a day, alongside any other message
    P.dailyShown = pathToday();
    msg += `<p class="pdaily"><b>Done for today: ${PATH_DAILY} hands.</b> Come back tomorrow, or keep going.</p>`;
  }
  save();
  return { msg, stage: id };
}
// what the drill bar says while a stage's drill runs: "Stage 2 · 18/30 · 78%"
function pathDrillLabel() {
  const id = pathStageNow(S.mode) || (S.mode === "post" ? (S.postKinds.every(k => ["first", "vsCheck"].includes(k)) ? "cbet" : S.postKinds.every(k => k === "vsBet") ? "defend" : null) : null);
  const st = id && pathStage(id); if (!st || !pathStages().includes(st)) return "";
  const pr = stageProgress(S.path, st);
  return `Stage ${pathNum(st)} · ${pr.passed ? "✓ passed" : pr.n < st.window ? `${pr.n}/${st.window}` : `${pr.pct}% · need ${Math.round(st.bar * 100)}%`}`;
}
function pathWeakest() {
  const list = pathStages().filter(s => s.drill !== "hand");
  return list.slice().sort((a, b) => (stageProgress(S.path, a).pct ?? 0) - (stageProgress(S.path, b).pct ?? 0))[0];
}
// start a stage's drill with the stage's options (all positions, spots and stacks; the stage's postflop kinds)
function pathStart(id) {
  const st = pathStage(id); if (!st) return;
  if (st.drill === "math") { S.mathMode = "odds"; save(); location.hash = "#math"; renderMath(); return; }
  S.positions = POSITIONS.slice(); S.vsSpots = openIds(); S.vs3Spots = reIds();
  S.pfRoles = ["push", "call"]; S.pfStacks = PF_STACKS.slice();
  if (st.kinds) S.postKinds = st.kinds.filter(k => POST_KINDS_PRESENT.includes(k));
  if (!S.postKinds.length) S.postKinds = POST_KINDS_PRESENT.slice();
  S.postSpots = POST_SPOTS_PRESENT.slice();
  if (window.FH && FH.index) S.handSpots = [...new Set(FH.index.map(x => x.s))].filter(sp => !/_LR?$/.test(sp));
  save();
  if (location.hash !== "#train") location.hash = "#train";
  startDrill(st.drill);
}
// any stage button: the stage's lesson the first time, its practice after that
function pathOpen(id) {
  const st = pathStage(id); if (!st) return;
  if (!S.path.read[st.id]) { S.path.read[st.id] = true; save(); location.hash = "#learn/" + st.lessons[0]; return; }
  pathStart(st.id);
}
function pathContinue() {
  const P = S.path, stages = pathStages();
  const warm = warmupPick(P, stages, pathToday(), Math.random);
  if (warm) { save(); pathStart(warm.id); return; }
  const st = currentStage(P, stages) || pathWeakest();
  if (!st) return;
  pathOpen(st.id);
}
function renderPathCard() {
  const box = $("#pathCard"); if (!box) return;
  const P = S.path, stages = pathStages(), cur = currentStage(P, stages), today = P.day === pathToday() ? P.today : 0;
  const warmDue = P.warm.day !== pathToday() && stages.some(s => P.passed[s.id] && s.drill !== "math" && s.drill !== "hand");
  let head, bar = "", sub;
  if (cur) {
    const pr = stageProgress(P, cur), need = Math.round(cur.bar * 100);
    head = `Stage ${pathNum(cur)} of ${stages.length} · ${cur.name}`;
    const fill = pr.n < cur.window ? pr.n / cur.window * 100 : Math.min(100, pr.pct / need * 100);
    bar = `<div class="pbar"><i style="width:${fill}%"></i></div>`;
    sub = !P.read[cur.id] ? "Starts with a short lesson." : pr.n < cur.window ? `${pr.n} of ${cur.window} hands played${pr.n ? ` · ${pr.pct}% right` : ""}` : `${pr.pct}% right · need ${need}% on the last ${cur.window}`;
  } else { head = "All stages passed"; sub = "Continue practises your weakest stage."; }
  const label = warmDue ? `Warm-up: ${PATH_WARMUP} hands ›` : cur && !P.read[cur.id] ? "Start the lesson ›" : "Continue ›";
  const rows = stages.map(s => { const pr = stageProgress(P, s), mark = pr.passed ? "✓" : s === cur ? "›" : "";
    return `<li class="${s === cur ? "cur" : ""}"><button data-path="${s.id}"><span class="pn">${mark || pathNum(s)}</span><span>${s.name}<small>${pr.passed ? "Passed" : pr.n ? `${pr.pct}% on ${pr.n}` : "Not started"}</small></span></button></li>`; }).join("");
  box.innerHTML = `<div class="ph"><b>${head}</b>${bar}<small>${sub}</small><small class="ptoday">Today: ${Math.min(today, PATH_DAILY)}/${PATH_DAILY} hands${today >= PATH_DAILY ? " ✓" : ""}</small></div>`
    + `<button class="primary pgo" id="pathGo">${label}</button>`
    + (warmDue ? `<button class="linkbtn" id="pathSkipWarm">Skip the warm-up</button>` : "")
    + `<details class="pstages"><summary>All stages</summary><ol>${rows}</ol></details>`
    + `<button class="linkbtn" id="pathAllDrills" aria-expanded="false">All drills</button>`;
}
document.addEventListener("click", e => {
  if (e.target.closest("#pathGo")) { pathContinue(); return; }
  if (e.target.closest("#pathSkipWarm")) { S.path.warm = { day: pathToday(), left: 0, stage: "" }; save(); renderPathCard(); return; }
  if (e.target.closest("#pathAllDrills")) { const open = trainView().classList.toggle("alldrills"); e.target.setAttribute("aria-expanded", open); return; }
  const go = e.target.closest("[data-pathstart]");        // the end of a stage lesson: straight to practice
  if (go) { S.path.read[go.dataset.pathstart] = true; save(); pathStart(go.dataset.pathstart); return; }
  const p = e.target.closest("[data-path]");
  if (p) pathOpen(p.dataset.path);
});
// picking a drill yourself skips today's warm-up
$("#drillList").addEventListener("click", e => { if (e.target.closest("[data-d]")) { S.path.warm = { day: pathToday(), left: 0, stage: "" }; save(); } }, true);

// the end of a stage's lesson: a button back to practice, and the stage's other lesson / example hand
const pathRenderLearn = renderLearn;
renderLearn = function () {
  pathRenderLearn();
  const id = location.hash.split("/")[1], st = PATH.find(s => s.lessons.includes(id) && pathStages().includes(s));
  if (!st || !$("#learnBody .lesson")) return;
  // one way to practise: the stage button replaces the lesson's own practice buttons
  document.querySelectorAll("#learnBody .lesson .practice").forEach(b => b.remove());
  const more = st.hand && HANDS.some(h => h.id === st.hand) ? [`<a class="chip" href="#learn/hands/${st.hand}">Example hand: ${HANDS.find(h => h.id === st.hand).title}</a>`] : [];
  // a stage with two lessons: the first one leads on to the second, the last one to practice
  const nextId = st.lessons[st.lessons.indexOf(id) + 1], next = nextId && LESSONS.find(l => l.id === nextId);
  const main = next ? `<a class="primary" href="#learn/${next.id}">Next: ${next.title} ›</a><button class="linkbtn" data-pathstart="${st.id}">Skip to practice</button>`
    : `<button class="primary" data-pathstart="${st.id}">Start practising: Stage ${pathNum(st)} ›</button>`;
  $("#learnBody .lesson").insertAdjacentHTML("afterend", `<div class="pathend">${main}${more.length ? `<div class="pmore">${more.join("")}</div>` : ""}</div>`);
};
// the Math tab: progress for stage 3 above the question, messages under the answer
const pathRenderMath = renderMath;
renderMath = function () { pathRenderMath(); pathMathLine(); };
function pathMathLine() {
  const el = $("#pathMath"), st = pathStage("odds");
  if (!el) return;
  const on = (S.mathMode === "odds" || S.mathMode === "dec") && pathStages().includes(st);
  el.hidden = !on; if (!on) return;
  const pr = stageProgress(S.path, st);
  el.innerHTML = `Stage ${pathNum(st)} · ${st.name} · ${pr.passed ? "✓ passed" : pr.n < st.window ? `${pr.n}/${st.window}` : `${pr.pct}% · need ${Math.round(st.bar * 100)}%`}`;
}
function pathMathAnswer(ok) {
  const r = pathRecord("math", ok), box = $("#pathMathMsg");
  pathMathLine();
  if (box) { box.innerHTML = r.msg; box.hidden = !r.msg; }
}
$("#pathMathMsg") && $("#pathMathMsg").addEventListener("click", e => { if (e.target.closest("[data-keep]")) $("#pathMathMsg").hidden = true; });
// the landing: the path card first; the picker list only behind "All drills"
const pathRenderPicker = renderPicker;
renderPicker = function () { pathRenderPicker(); renderPathCard(); };
var PATH_READY = true;
// a returning player resumes their drill only if it is the current stage's (and no warm-up is due); otherwise the card
function pathShouldResume() {
  const P = S.path, stages = pathStages(), cur = currentStage(P, stages);
  if (!cur || (P.warm.day !== pathToday() && stages.some(s => P.passed[s.id] && s.drill !== "math" && s.drill !== "hand"))) return false;
  return cur.drill === S.mode && (cur.drill !== "post" || S.postKinds.every(k => (cur.kinds || []).includes(k)));
}
if (S.drill && !trainView().classList.contains("picking") && !pathShouldResume()) showPicker();
pathMathLine();
if (location.hash.startsWith("#learn/")) renderLearn();   // a lesson opened directly was drawn before the wrapper above
if (trainView().classList.contains("picking")) renderPathCard();
renderTop();
