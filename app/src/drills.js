
// ===== Train: the drill picker =====
// Train opens on the last drill you played (S.drill); new players, and anyone who taps "‹ Drills", see the picker:
// one card per drill in a suggested order, with your accuracy. Inside a drill the filter chips sit behind Options.
var DRILLS = [
  { id: "rfi", group: "Preflop", name: "No raise yet", blurb: "Everyone folded to you: raise, limp or fold.", lesson: "raise-first" },
  { id: "vs", group: "Preflop", name: "Facing a raise", blurb: "Someone opened: 3-bet, call or fold.", lesson: "three-or-fold" },
  { id: "vs3", group: "Preflop", name: "Facing a 3-bet", blurb: "You opened and got re-raised: 4-bet, call or fold.", lesson: "facing-3bet" },
  { id: "pf", group: "Preflop", name: "Short stack", blurb: "15bb or less: all-in or fold, with exact answers.", lesson: "push-fold" },
  { id: "post", group: "After the flop", name: "After the flop", blurb: "Solver flop spots: check, bet, call or raise.", lesson: "cbet" },
  { id: "hand", group: "After the flop", name: "Full hand", blurb: "Play flop, turn and river against the solver.", lesson: "full-hand" },
];
const trainView = () => document.querySelector('.view[data-view="train"]');
const drillOf = id => DRILLS.find(d => d.id === id);
function drillAvailable(id) {
  return id === "post" ? HAS_POST : id === "hand" ? !!(window.FH && FH.index) : id === "vs3" ? reIds().length > 0 : true;
}
// hands played and right in a drill, from the saved stats
function drillStats(id) {
  const st = S.stats, sum = list => list.reduce((a, b) => ({ n: a.n + (b ? b.n : 0), c: a.c + (b ? b.c : 0) }), { n: 0, c: 0 });
  if (id === "rfi") return sum(POSITIONS.map(p => st.pos[p]));
  if (id === "vs") return sum(openIds().map(i => st.vs[i]));
  if (id === "vs3") return sum(reIds().map(i => st.vs[i]));
  if (id === "pf") return sum(PF_STACKS.map(x => st.pf[x]));
  if (id === "post") return sum(Object.values(st.post || {}));
  return st.hand || { n: 0, c: 0 };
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
  leavePicker(); trainView().classList.remove("opts-open");
  renderTop(); nextSpot();
  try { window.scrollTo(0, 0); } catch (e) {}
}
$("#drillList").addEventListener("click", e => { const b = e.target.closest("[data-d]"); if (b) startDrill(b.dataset.d); });
$("#drillBack").onclick = showPicker;
$("#optsBtn").onclick = () => {
  const open = trainView().classList.toggle("opts-open");
  $("#optsBtn").setAttribute("aria-expanded", open);
};
if (!S.drill) showPicker();
if (S.drill) renderTop();   // the drill name in the header needs DRILLS, defined just above
