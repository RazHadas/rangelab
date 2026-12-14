// ===== Learning path: the card on Train, the map, Continue, recording (logic in path_logic.js) =====
// The map (Learn tab and the Train card): stages as chapters, each lesson ✓ / ▶ / 🔒, then the stage's practice.
// Train opens on the path card: the current stage, progress to its bar, today's count and one Continue button.
// Continue runs the day's warm-up, then the stage's lesson (once), then its drill with the stage's options, so the
// player never picks a drill or touches a setting. "All stages" and "All drills" stay open to anyone who wants them.
const pathToday = () => dayStr();
const pathAvail = d => d === "math" ? true : drillAvailable(d);
const pathStages = () => availableStages(pathAvail);
const pathNum = st => PATH.indexOf(st) + 1;
const lessonTitle = id => ((window.LESSONS || []).find(l => l.id === id) || {}).title || id;
const pathMap = () => mapState(S.path, pathAvail);
if (!S.path || typeof S.path !== "object") {
  S.path = freshPath();
  migrate(S.path, Object.assign({}, S.stats, { _ids: { vs: openIds(), vs3: reIds() } }), PATH);
  save();
}
S.path = Object.assign(freshPath(), S.path);
if (migrateRead(S.path)) save();

// the stage a Train answer belongs to right now (post: by the kind of spot dealt)
function pathStageNow(mode) {
  const kind = mode === "post" && spot && spot.path !== undefined ? nodeKind(spot.path) : null;
  return stageForAnswer(mode, kind);
}
// stars: "★★☆", and the line a running stage shows: "★★☆ · 73% · 2% more for ★★★" (or "12/20" while the window fills).
// Stars and star targets appear only once the stage is passed; before that the line is just "12/20" or "73% right".
const starStr = k => "★".repeat(k) + "☆".repeat(3 - k);
function stageLine(st) {
  const pr = stageProgress(S.path, st), nx = nextStar(st, pr);
  if (!pr.passed) return pr.n < st.window ? `${pr.n}/${st.window}` : `${pr.pct}% right`;
  if (pr.n < st.window) return (pr.stars ? starStr(pr.stars) + " · " : "") + `${pr.n}/${st.window}`;
  return `${starStr(pr.stars)} · ${pr.pct}%` + (nx ? ` · ${Math.max(1, nx.need - pr.pct)}% more for ${starStr(nx.stars)}` : "");
}
// the buttons under a star message: back to the path card (the app's start) or keep going
const HOME_BTNS = `<span class="sbtns"><button class="primary" data-home>Back to the path</button><button class="ghost" data-keep>Keep practising</button></span>`;
// all three stars on a stage: its own, bigger message (the stage is mastered)
function starsAllHTML(st, passed) {
  return `<div class="star3" role="status"><span class="s3">★★★</span><b>Stage ${pathNum(st)} ${passed ? "passed and " : ""}mastered!</b><small>${st.name}: ${starNeed(st, 3)}% or better on the last ${st.window}.</small></div>`
    + (passed ? "" : HOME_BTNS);
}
// record one graded answer; returns the message to show (stage passed, warm-up over, done for today) or ""
function pathRecord(mode, ok) {
  const id = mode === "math" ? "odds" : pathStageNow(mode), P = S.path;
  const r = recordAnswer(P, id, ok, pathToday());
  let msg = "";
  const t = skipTestAnswer(P, id, ok, pathToday());
  if (t) {
    const tg = pathStage(t.target);
    msg = t.passed ? `<b>Skip test passed: ${t.c} of ${t.n}.</b>Stage ${pathNum(tg)}, ${tg.name}, is open.<span class="sbtns"><button class="primary" data-path="${tg.id}">Go to Stage ${pathNum(tg)} ›</button><button class="ghost" data-keep>Keep practising</button></span>`
      : `<b>Skip test: ${t.c} of ${t.n}.</b>You need ${SKIP_PASS} of ${SKIP_TEST}. Practise this stage a bit more, then try again from the map.`;
  }
  if (P.warm.left > 0 && P.warm.day === pathToday() && id === P.warm.stage) {
    P.warm.left--;
    if (!P.warm.left) { const st = currentStage(P, pathStages()); msg = `<b>Warm-up done.</b>${st ? `Now: Stage ${pathNum(st)}, ${st.name}.<span class="sbtns"><button class="primary" data-path="${st.id}">Continue ›</button></span>` : ""}`; }
  }
  if (r.starsNow && !r.passedNow && !t) {
    const st = pathStage(id);
    msg = r.starsNow === 3 ? starsAllHTML(st)
      : `<b>${starStr(r.starsNow)} on Stage ${pathNum(st)}!</b>Keep going for ${starStr(r.starsNow + 1)}: ${starNeed(st, r.starsNow + 1)}% on the last ${st.window}.${HOME_BTNS}`;
  }
  if (r.passedNow && !t) {
    const st = pathStage(id), next = currentStage(P, pathStages());
    msg = (r.starsNow === 3 ? starsAllHTML(st, true) : `<b>Stage ${pathNum(st)} passed: ${starStr(r.starsNow)}</b><span class="pmore">Come back any time from the map for more stars.</span>`)
      + (next ? `Next: Stage ${pathNum(next)}, ${next.name}.<span class="sbtns"><button class="primary" data-path="${next.id}">Start ›</button><button class="ghost" data-home>Back to the path</button><button class="ghost" data-keep>Keep practising</button></span>`
        : `That was the last stage. The path card now picks your weakest stage for practice.${HOME_BTNS}`);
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
  if (S.path.test && S.path.test.stage === id) return `Skip test · ${S.path.test.n}/${SKIP_TEST} · need ${SKIP_PASS}`;
  const pr = stageProgress(S.path, st);
  return `Stage ${pathNum(st)} · ${stageLine(st)}`;
}
function pathWeakest() {
  const list = pathStages().filter(s => s.drill !== "hand");
  const key = st => { const pr = stageProgress(S.path, st); return pr.stars * 1000 + (pr.pct ?? 0); };   // fewest stars, then lowest %
  return list.slice().sort((a, b) => key(a) - key(b))[0];
}
// start a stage's drill with the stage's options (all positions, spots and stacks; the stage's postflop kinds)
function pathStart(id) {
  const st = pathStage(id); if (!st) return;
  if (st.drill === "math") { S.mathMode = "dec"; save(); location.hash = "#math"; renderMath(); return; }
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
  const ch = pathMap().chapters.find(c => c.id === id), l = ch && ch.lessons.find(x => x.state !== "done");
  if (l) { S.path.read[st.id] = true; save(); location.hash = "#learn/" + l.id; return; }
  pathStart(st.id);
}
// back to the start of the app: the Train tab's path card
function pathHome() {
  ["#suggest", "#pathMathMsg"].forEach(q => { const el = $(q); if (el) el.hidden = true; });
  if (location.hash !== "#train") location.hash = "#train";
  showPicker();
}
function pathContinue() {
  const P = S.path, stages = pathStages();
  const warm = warmupPick(P, stages, pathToday(), Math.random);
  if (warm) { save(); pathStart(warm.id); return; }
  const nx = pathMap().next;
  if (nx && nx.kind === "lesson") { location.hash = "#learn/" + nx.id; return; }
  if (nx) { pathStart(nx.stage); return; }
  const st = pathWeakest(); if (st) pathStart(st.id);
}
// the map: one entry per stage; the current one open, done ones ✓, later ones 🔒 with a skip test
const MARK = { done: "✓", current: "▶", locked: "🔒" };
// every other drill sits in the stage it practises, as extra practice (it doesn't count toward the stars)
const PATH_EXTRA = {
  open: [["Build the chart: no raise yet", { tab: "build", buildMode: "rfi" }]],
  "vs-raise": [["Build the chart: facing a raise", { tab: "build", buildMode: "vs" }]],
  odds: [["Who wins? (all-in guesses)", { tab: "math", mathMode: "eq" }], ["Pot odds and outs quiz", { tab: "math", mathMode: "odds" }]],
  "vs-3bet": [["Facing a 4-bet", { mode: "vs4" }]],
};
function extraHTML(id, locked) {
  return (PATH_EXTRA[id] || []).filter(([, set]) => !set.mode || drillAvailable(set.mode))
    .map(([l, set]) => `<li class="nd extra"><button data-extra='${JSON.stringify(set)}'${locked ? " disabled" : ""}><span class="nm">+</span><span>Extra practice: ${l}</span></button></li>`).join("");
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-extra]"); if (!b) return;
  const set = JSON.parse(b.dataset.extra);
  if (set.tab === "math") { S.mathMode = set.mathMode; save(); location.hash = "#math"; renderMath(); return; }
  if (set.tab === "build") { S.buildMode = set.buildMode; save(); location.hash = "#build"; renderBuild(); return; }
  if (location.hash !== "#train") location.hash = "#train";
  startDrill(set.mode);
});
function mapHTML() {
  const P = S.path;
  return `<ol class="amap">` + pathMap().chapters.map((c, i) => {
    const st = PATH[i], pr = stageProgress(P, st), nDone = c.lessons.filter(l => l.state === "done").length;
    const sub = c.state === "done" ? (c.boss ? `Done · ${starStr(pr.stars)}` : "Done") : c.state === "locked" ? `Locked · ${c.lessons.length} lesson${c.lessons.length > 1 ? "s" : ""}`
      : c.bossState === "current" ? (pr.n ? `Practice: ${pr.pct}% right on ${pr.n}` : "Lessons done. Practice next.") : `${nDone} of ${c.lessons.length} lessons done`;
    const nodes = c.lessons.map(l => {
      const t = `<span class="nm">${MARK[l.state]}</span><span>${lessonTitle(l.id)}</span>`;
      return `<li class="nd ${l.state}">${c.state === "locked" ? `<span class="ndi">${t}</span>` : `<a href="#learn/${l.id}">${t}</a>`}</li>`;
    }).join("") + (c.boss ? `<li class="nd boss ${c.bossState}"><button data-boss="${c.id}"${c.state === "locked" ? " disabled" : ""}><span class="nm">${MARK[c.bossState]}</span><span>Practice: ${st.window} ${st.drill === "math" ? "questions" : "hands"}${pr.passed ? ` · ★ ${starNeed(st, 1)}% · ★★ ${starNeed(st, 2)}% · ★★★ ${starNeed(st, 3)}%` : ""}</span></button></li>` : "")
      + extraHTML(c.id, c.state === "locked");
    const skip = c.state === "locked" && skipTestFor(c.id, pathAvail)
      ? `<button class="linkbtn skipbtn" data-skiptest="${c.id}">Know this already? Skip test: ${SKIP_PASS} of ${SKIP_TEST} right opens it ›</button>` : "";
    return `<li class="ch ${c.state}"><details${c.state === "current" ? " open" : ""}><summary><span class="cn">${MARK[c.state]}</span><span><b>Stage ${i + 1} · ${st.name}</b><small>${sub}</small></span></summary><ol class="nodes">${nodes}</ol>${skip}</details></li>`;
  }).join("") + `</ol>`;
}
function renderPathCard() {
  const box = $("#pathCard"); if (!box) return;
  const P = S.path, stages = pathStages(), nx = pathMap().next, cur = nx ? pathStage(nx.stage) : null, today = P.day === pathToday() ? P.today : 0;
  const warmDue = P.warm.day !== pathToday() && stages.some(s => P.passed[s.id] && s.drill !== "math" && s.drill !== "hand");
  let head, bar = "", sub;
  if (cur) {
    const pr = stageProgress(P, cur), need = starNeed(cur, 1);
    head = `Stage ${pathNum(cur)} of ${PATH.length} · ${cur.name}`;
    const fill = pr.n < cur.window ? pr.n / cur.window * 100 : Math.min(100, pr.pct / need * 100);
    bar = `<div class="pbar"><i style="width:${fill}%"></i></div>`;
    sub = nx.kind === "lesson" ? `Next: the lesson “${lessonTitle(nx.id)}”` : pr.n < cur.window ? `${pr.n} of ${cur.window} hands played${pr.n ? ` · ${pr.pct}% right` : ""}` : `${pr.pct}% right on the last ${cur.window}`;
  } else { head = "All stages passed"; sub = "Continue practises your weakest stage."; }
  const label = warmDue ? `Warm-up: ${PATH_WARMUP} hands ›` : nx && nx.kind === "lesson" ? "Start the lesson ›" : "Continue ›";
  box.innerHTML = `<div class="ph"><b>${head}</b>${bar}<small>${sub}</small><small class="ptoday">Today: ${Math.min(today, PATH_DAILY)}/${PATH_DAILY} hands${today >= PATH_DAILY ? " ✓" : ""}</small></div>`
    + `<button class="primary pgo" id="pathGo">${label}</button>`
    + (warmDue ? `<button class="linkbtn" id="pathSkipWarm">Skip the warm-up</button>` : "")
    + `<div class="pmap">${mapHTML()}</div>`
    + `<button class="linkbtn" id="pathAllDrills" aria-expanded="false">All drills</button>`;
}
document.addEventListener("click", e => {
  if (e.target.closest("#pathGo")) { pathContinue(); return; }
  if (e.target.closest("[data-home]")) { pathHome(); return; }
  if (e.target.closest("#pathSkipWarm")) { S.path.warm = { day: pathToday(), left: 0, stage: "" }; save(); renderPathCard(); return; }
  if (e.target.closest("#pathAllDrills")) { const open = trainView().classList.toggle("alldrills"); e.target.setAttribute("aria-expanded", open); return; }
  const dn = e.target.closest("[data-done]");               // finishing a lesson marks it ✓ on the map
  if (dn) { S.path.done[dn.dataset.done] = S.path.done[dn.dataset.done] || pathToday(); save(); }
  const sk = e.target.closest("[data-skiptest]");
  if (sk) { const t = skipTestFor(sk.dataset.skiptest, pathAvail); if (t) { S.path.test = t; save(); pathStart(t.stage); } return; }
  const bs = e.target.closest("[data-boss]");
  if (bs) { pathStart(bs.dataset.boss); return; }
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
  const id = location.hash.split("/")[1];
  if (!id) { const ol = $("#learnBody ol.lessons"); if (ol) ol.outerHTML = mapHTML(); return; }   // the lesson list is the map
  const st = PATH.find(s => s.lessons.includes(id));
  if (!st || !$("#learnBody .lesson")) return;
  const boss = pathStages().includes(st);
  document.querySelectorAll("#learnBody .nextlesson").forEach(b => b.remove());   // the stage decides what comes next
  const back = $("#learnBody .back"); if (back) back.textContent = "‹ The map";
  // one way to practise: the stage button replaces the lesson's own practice buttons
  document.querySelectorAll("#learnBody .lesson .practice").forEach(b => b.remove());
  const more = st.hand && HANDS.some(h => h.id === st.hand) ? [`<a class="chip" href="#learn/hands/${st.hand}">Example hand: ${HANDS.find(h => h.id === st.hand).title}</a>`] : [];
  // a stage with two lessons: the first one leads on to the second, the last one to practice
  const nextId = st.lessons[st.lessons.indexOf(id) + 1], next = nextId && LESSONS.find(l => l.id === nextId);
  const main = next ? `<a class="primary" href="#learn/${next.id}">Next: ${next.title} ›</a>` + (boss ? `<button class="linkbtn" data-pathstart="${st.id}">Skip to practice</button>` : "")
    : boss ? `<button class="primary" data-pathstart="${st.id}">Start practising: Stage ${pathNum(st)} ›</button>`
    : `<a class="primary" href="#learn">Back to the map</a>`;
  const done = !!S.path.done[id] || !!S.path.passed[st.id];
  $("#learnBody .lesson").insertAdjacentHTML("afterend", checkHTML(id, done) + `<div class="pathend">${main}${more.length ? `<div class="pmore">${more.join("")}</div>` : ""}</div>`);
  const was = S.lastLesson && S.lastLesson.id === id ? S.lastLesson.step : 0;
  S.lastLesson = { id, step: was }; save();
  lessonSteps(done, was);
};
// Leaving a lesson half way (to Charts, Train...) and tapping Learn or Lessons again opens it where you stopped.
// "‹ The map" forgets it, so the map stays one tap away.
function learnTarget() {
  const l = S.lastLesson;
  return l && window.LESSONS && LESSONS.some(x => x.id === l.id) ? "#learn/" + l.id : "#learn";
}
document.addEventListener("click", e => {
  const a = e.target.closest('.tabs a[href="#learn"], #chartsSeg [data-m="lessons"]');
  if (a && !location.hash.startsWith("#learn")) { e.preventDefault(); e.stopPropagation(); location.hash = learnTarget(); return; }
  if (e.target.closest("#learnBody .back")) { S.lastLesson = null; save(); }
}, true);
// ===== Lessons in steps =====
// The lesson opens one step at a time (a step = a heading and what follows it, or one worked example), so a new
// player meets one idea at a time. "Next step" opens the next; the check question and the way on come after the last.
// A lesson already done opens whole. Steps only hide parts of the rendered page; the lesson text is unchanged.
function lessonSteps(done, upTo = 0) {
  const art = $("#learnBody .lesson"); if (!art) return;
  const kids = [...art.children], steps = [];
  const heads = kids.filter(k => k.tagName === "H3").length;
  for (const k of kids) {
    const brk = heads >= 2 ? k.tagName === "H3" : k.classList.contains("ex");
    if (!steps.length || (brk && steps[steps.length - 1].some(x => x.tagName !== "H3"))) steps.push([]);
    steps[steps.length - 1].push(k);
  }
  const after = ["#learnBody .lcheck", "#learnBody .pathend"].map(q => $(q)).filter(Boolean);
  if (done || steps.length < 2) return;
  // each step goes into its own box, so an example that loads later (and replaces its placeholder) stays in its step
  steps.forEach((g, i) => { const sec = document.createElement("section"); sec.className = "lstep"; sec.dataset.step = i; sec.hidden = i > 0; g[0].before(sec); g.forEach(k => sec.append(k)); });
  after.forEach(el => el.hidden = true);
  art.insertAdjacentHTML("afterbegin", `<div class="lsteps" aria-live="polite"><span class="lsdots">${steps.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</span><small>Step <b>1</b> of ${steps.length}</small></div>`);
  art.insertAdjacentHTML("beforeend", `<button class="primary lnext" data-steps="${steps.length}">Next step ›</button>`);
  for (let i = 0; i < Math.min(upTo, steps.length - 1); i++) nextStep(true);   // back where you stopped
}
document.addEventListener("click", e => { if (e.target.closest(".lnext")) nextStep(false); });
function nextStep(quiet) {
  const b = $("#learnBody .lnext"); if (!b) return;
  const art = $("#learnBody .lesson"), n = +b.dataset.steps;
  const shown = art.querySelectorAll(".lstep:not([hidden])").length;
  art.querySelectorAll(`.lstep[data-step="${shown}"]`).forEach(k => k.hidden = false);
  art.querySelectorAll(".lsdots i").forEach((d, i) => d.classList.toggle("on", i <= shown));
  art.querySelector(".lsteps b").textContent = shown + 1;
  const first = art.querySelector(`.lstep[data-step="${shown}"]`);
  if (shown + 1 >= n) { b.remove(); ["#learnBody .lcheck", "#learnBody .pathend"].forEach(q => { const el = $(q); if (el) el.hidden = false; }); }
  if (S.lastLesson) { S.lastLesson.step = shown; save(); }
  if (first && !quiet) first.scrollIntoView({ behavior: "smooth", block: "start" });
}
// the check question at the end of a lesson: a right answer marks the lesson ✓ on the map
function checkHTML(id, done) {
  const c = window.LESSON_CHECKS && LESSON_CHECKS[id]; if (!c) return "";
  const [q, opts] = c;
  return `<div class="lcheck" data-lesson="${id}"><b>Check: ${q}</b><div class="lcopts">${opts.map((o, i) => `<button class="opt" data-ci="${i}">${o}</button>`).join("")}</div>`
    + `<p class="lcres" ${done ? "" : "hidden"}>${done ? "✓ Lesson done." : ""}</p></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest(".lcheck [data-ci]"); if (!b) return;
  const box = b.closest(".lcheck"), id = box.dataset.lesson, [, , right, why] = LESSON_CHECKS[id], ok = +b.dataset.ci === right;
  box.querySelectorAll("[data-ci]").forEach(x => x.classList.remove("right", "wrong"));
  b.classList.add(ok ? "right" : "wrong");
  const res = box.querySelector(".lcres"); res.hidden = false;
  res.innerHTML = ok ? `✓ Right. ${why} <b>Lesson done.</b>` : `Not quite. Try another answer.`;
  if (ok) { box.querySelectorAll("[data-ci]").forEach(x => x.disabled = true); S.path.done[id] = S.path.done[id] || pathToday(); S.lastLesson = null; save(); }
});
// the Math tab: progress for stage 3 above the question, messages under the answer
const pathRenderMath = renderMath;
renderMath = function () { pathRenderMath(); pathMathLine(); };
function pathMathLine() {
  const el = $("#pathMath"), st = pathStage("odds");
  if (!el) return;
  const on = S.mathMode === "dec" && pathStages().includes(st);   // the stage counts call-or-fold answers only
  el.hidden = !on; if (!on) return;
  const pr = stageProgress(S.path, st);
  if (S.path.test && S.path.test.stage === "odds") { el.innerHTML = `Skip test · ${S.path.test.n}/${SKIP_TEST} · need ${SKIP_PASS}`; return; }
  el.innerHTML = `Stage ${pathNum(st)} · ${st.name} · ${stageLine(st)}`;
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
if (location.hash.startsWith("#learn")) renderLearn();   // the map or a lesson opened directly was drawn before the wrapper above
if (trainView().classList.contains("picking")) renderPathCard();
renderTop();
