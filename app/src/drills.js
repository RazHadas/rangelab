
// ===== Train: the drill picker =====
// Train opens on the last drill you played (S.drill); new players, and anyone who taps "‹ Drills", see the picker:
// one card per drill in a suggested order, with your accuracy. Inside a drill the filter chips sit behind Options.
var DRILLS = [
  { id: "rfi", group: "Preflop", name: "No raise yet", blurb: "Everyone folded to you: raise, limp or fold.", lesson: "raise-first" },
  { id: "vs", group: "Preflop", name: "Facing a raise", blurb: "Someone opened: 3-bet, call or fold.", lesson: "three-or-fold" },
  { id: "vs3", group: "Preflop", name: "Facing a 3-bet", blurb: "You opened and got re-raised: 4-bet, call or fold.", lesson: "facing-3bet" },
  { id: "vs4", group: "Preflop", name: "Facing a 4-bet", blurb: "You 3-bet and the opener raised again: 5-bet, call or fold.", lesson: "facing-3bet" },
  { id: "pf", group: "Preflop", name: "Short stack", blurb: "15bb or less: all-in or fold, with exact answers.", lesson: "push-fold" },
  { id: "post", group: "After the flop", name: "After the flop", blurb: "Solver flop spots: check, bet, call or raise.", lesson: "cbet" },
  { id: "hand", group: "After the flop", name: "Full hand", blurb: "Play a whole hand, from your two cards to the river.", lesson: "full-hand" },
];
const trainView = () => document.querySelector('.view[data-view="train"]');
function drillAvailable(id) {
  return id === "post" ? HAS_POST : id === "hand" ? !!(window.FH && FH.index) : id === "vs3" ? reIds().length > 0 : id === "vs4" ? re4Ids().length > 0 : true;
}
// hands played and right in a drill, from the saved stats
function drillStats(id) {
  const st = S.stats, sum = list => list.reduce((a, b) => ({ n: a.n + (b ? b.n : 0), c: a.c + (b ? b.c : 0) }), { n: 0, c: 0 });
  if (id === "rfi") return sum(POSITIONS.map(p => st.pos[p]));
  if (id === "vs") return sum(openIds().map(i => st.vs[i]));
  if (id === "vs3") return sum(reIds().map(i => st.vs[i]));
  if (id === "vs4") return sum(re4Ids().map(i => st.vs[i]));
  if (id === "pf") return sum(PF_STACKS.map(x => st.pf[x]));
  if (id === "post") return sum(Object.values(st.post || {}));
  return st.hands || { n: 0, c: 0 };                     // full hands played (right = no mistakes)
}
const drillPct = s => (s.n ? Math.round(s.c / s.n * 100) : null);
// the first drill you haven't settled yet: under 20 hands, or under 80% right
const recommendedDrill = () => (DRILLS.find(d => drillAvailable(d.id) && (drillStats(d.id).n < 20 || drillPct(drillStats(d.id)) < 80)) || {}).id;

function renderPicker() {
  const rec = recommendedDrill();
  let h = "", group = "";
  DRILLS.filter(d => drillAvailable(d.id)).forEach((d, i) => {
    if (d.group !== group) { group = d.group; h += `<h3 class="dgroup">${group}</h3>`; }
    const s = drillStats(d.id), pct = drillPct(s);
    h += `<button class="drill${d.id === rec ? " rec" : ""}" data-d="${d.id}"><span class="dn">${i + 1}</span>`
      + `<span class="dt"><b>${d.name}</b><small>${d.blurb}</small></span>`
      + `<span class="ds">${d.id === rec ? `<em>Recommended</em>` : ""}${s.n ? `${pct}% · ${s.n} hand${s.n > 1 ? "s" : ""}` : "New"}</span></button>`;
  });
  $("#drillList").innerHTML = h;
}
function showPicker() {
  trainView().classList.add("picking");
  renderPicker(); renderDailyCard();
  try { window.scrollTo(0, 0); } catch (e) {}
}
function leavePicker() { trainView().classList.remove("picking"); }
function startDrill(id) {
  if (!drillAvailable(id)) id = "rfi";
  S.drill = id; S.mode = id; save();
  Object.assign(run, { drill: id, n: 0, c: 0, shown: false });
  leavePicker(); trainView().classList.remove("opts-open");
  renderTop(); nextSpot();
  try { window.scrollTo(0, 0); } catch (e) {}
}
// After 20 hands in a drill: 80%+ right suggests the next drill, under 60% the drill's lesson. Once per run.
var run = { drill: "", n: 0, c: 0, shown: false };
const SUGGEST_AT = 20;
function drillTick(ok) {
  if (spot && spot.daily) return;                      // today's hand belongs to no drill
  if (run.drill !== S.mode) Object.assign(run, { drill: S.mode, n: 0, c: 0, shown: false });
  run.n++; if (ok) run.c++;
  const box = $("#suggest"); box.hidden = true;
  // a drill that is a path stage: the path's messages (stage passed, warm-up over, done for today) replace the suggestion
  const pr = window.PATH_READY ? pathRecord(S.mode, ok) : { stage: null, msg: "" };
  if (pr.msg) { box.innerHTML = pr.msg; box.hidden = false; return; }
  if (run.n !== SUGGEST_AT || run.shown) return;
  const pct = Math.round(run.c / run.n * 100), i = DRILLS.findIndex(d => d.id === S.mode), d = DRILLS[i];
  if (pct >= 80 && pr.stage) return;                   // a path stage moves on by its own bar (path.js)
  if (pct >= 80) {
    const next = DRILLS.slice(i + 1).find(x => drillAvailable(x.id));
    if (!next) return;
    box.innerHTML = `<b>${pct}% right over ${SUGGEST_AT} hands.</b>Ready for the next drill?<span class="sbtns"><button class="primary" data-switch="${next.id}">Try ${next.name} ›</button><button class="ghost" data-keep>Keep going</button></span>`;
  } else if (pct < 60 && d && window.LESSONS) {
    const l = LESSONS.find(x => x.id === d.lesson);
    if (!l) return;
    box.innerHTML = `<b>${pct}% right over ${SUGGEST_AT} hands.</b>This one is tricky. The lesson explains the idea behind the answers.<br><a href="#learn/${l.id}">Read: ${l.title} ›</a>`;
  } else return;
  run.shown = true; box.hidden = false;
}
$("#suggest").addEventListener("click", e => {
  const s = e.target.closest("[data-switch]");
  if (s) { startDrill(s.dataset.switch); return; }
  if (e.target.closest("[data-keep]")) $("#suggest").hidden = true;
});
$("#drillList").addEventListener("click", e => { const b = e.target.closest("[data-d]"); if (b) startDrill(b.dataset.d); });
$("#drillBack").onclick = showPicker;
$("#optsBtn").onclick = () => {
  const open = trainView().classList.toggle("opts-open");
  $("#optsBtn").setAttribute("aria-expanded", open);
};
if (!S.drill) showPicker();   // new players land on the learning path card (path.js); returning ones resume their drill
if (S.drill) renderTop();   // the drill name in the header needs DRILLS, defined just above
