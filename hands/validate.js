// Checks that an authored example hand (hands/<id>.json, format in hands/README.md) is a legal hand of poker:
// known cards with no duplicates, actions in turn order, bets within stacks, the board dealt for every street played.
// Usage: node hands/validate.js hands/*.json   (prints each error, exits 1 if any)
const SEAT_ORDER = ["UTG", "UTG+1", "UTG+2", "LJ", "HJ", "CO", "BTN", "SB", "BB"];   // preflop order; postflop starts at SB
const TEACHING_SPOTS = ["BTN_BB", "CO_BB", "SB_BB", "BTN_BB_3B"];
const STREETS = ["pre", "flop", "turn", "river"], BOARD_LEN = { pre: 0, flop: 3, turn: 4, river: 5 };
const CARD = /^[23456789TJQKA][shdc]$/;

const stack0 = (seats, name) => seats.some(s => s.seat === name);
function check(h) {
  const err = [], cards = [], trace = [];
  const addCards = (s, where) => {
    const list = (s || "").match(/../g) || [];
    if ((s || "").length % 2) err.push(`${where}: bad card string "${s}"`);
    list.forEach(c => { if (!CARD.test(c)) err.push(`${where}: bad card "${c}"`); cards.push(c); });
    return list;
  };
  if (!/^[a-z0-9-]+$/.test(h.id || "")) err.push("id: lowercase letters, digits and dashes only");
  if (!["teaching", "famous"].includes(h.kind)) err.push(`kind: "teaching" or "famous", not "${h.kind}"`);
  if (!h.title) err.push("title: missing");
  const seats = h.seats || [];
  if (h.kind === "teaching") {
    if (!TEACHING_SPOTS.includes(h.spot)) err.push(`spot: "${h.spot}" is not one of ${TEACHING_SPOTS.join(", ")}`);
    if (seats.length !== 2) err.push("seats: a teaching hand has exactly two players");
  }
  if (h.kind === "famous") {
    if (!Array.isArray(h.sources) || h.sources.length < 2) err.push("sources: a famous hand needs at least two public sources");
    if (!h.event) err.push("event: missing");
    if (seats.length < 2) err.push("seats: at least two players");
    if (h.headsUp && !(seats.length === 2 && stack0(seats, "SB") && stack0(seats, "BB"))) err.push("headsUp: needs exactly the SB (button) and the BB");
  }
  seats.forEach(s => {
    if (!SEAT_ORDER.includes(s.seat)) err.push(`seats: unknown seat "${s.seat}"`);
    if (!(s.stack > 0)) err.push(`seats: ${s.seat} needs a stack in bb`);
    if (addCards(s.cards, s.seat).length !== 2) err.push(`seats: ${s.seat} needs two cards`);
  });
  if (new Set(seats.map(s => s.seat)).size !== seats.length) err.push("seats: a seat appears twice");
  const board = addCards(h.board, "board");
  const seen = new Set();
  cards.forEach(c => { if (seen.has(c)) err.push(`duplicate card ${c}`); seen.add(c); });

  // replay the betting
  const pre = seats.map(s => s.seat).sort((a, b) => SEAT_ORDER.indexOf(a) - SEAT_ORDER.indexOf(b));
  // after the flop the small blind acts first, except heads-up, where the small blind is the button and acts last
  const post = h.headsUp ? ["BB", "SB"]
    : pre.filter(s => s === "SB" || s === "BB").concat(pre.filter(s => s !== "SB" && s !== "BB"));
  const stack = Object.fromEntries(seats.map(s => [s.seat, s.stack])), folded = new Set(), allin = new Set();
  let street = null, order = pre, put = {}, last = null;
  // the pot: blinds of seats not in the hand are dead money (a teaching hand lists only the two players)
  let pot = (h.dead || 0) + (h.kind === "teaching" && stack.SB === undefined ? 0.5 : 0);
  const live = s => !folded.has(s) && !allin.has(s);
  const inHand = () => Object.keys(stack).filter(s => !folded.has(s));
  let toAct = new Set();                                // who still has to act before this betting round is over
  const roundOpen = () => toAct.size > 0;
  (h.steps || []).forEach((st, i) => {
    const at = `step ${i + 1}`;
    if (!st.text) err.push(`${at}: text missing`);
    if (!STREETS.includes(st.street)) { err.push(`${at}: unknown street "${st.street}"`); return; }
    if (street && STREETS.indexOf(st.street) < STREETS.indexOf(street)) err.push(`${at}: streets go backwards`);
    if (board.length < BOARD_LEN[st.street]) err.push(`${at}: the board has no ${st.street} card(s)`);
    if (street !== null && inHand().length <= 1) { err.push(`${at}: the hand is over, everyone else folded`); return; }
    if (st.street !== street) {                         // new street: blinds preflop, nothing after
      if (street !== null && roundOpen()) err.push(`${at}: the ${street} betting round is still open (${[...toAct].join(", ")} to act)`);
      street = st.street; order = street === "pre" ? pre : post; last = null; put = {};
      toAct = new Set(Object.keys(stack).filter(live));
      if (street === "pre" && h.blindsPosted !== false) { if (stack.SB !== undefined) { put.SB = 0.5; stack.SB -= 0.5; pot += 0.5; } if (stack.BB !== undefined) { put.BB = 1; stack.BB -= 1; pot += 1; } }
    }
    if (st.action === "deal") {                         // the board is dealt with nobody acting (everyone is all in)
      if (st.actor) err.push(`${at}: a deal step has no actor`);
      if (inHand().filter(s => !allin.has(s)).length > 1) err.push(`${at}: deal only when everyone (or all but one) is all in`);
      toAct = new Set();
      trace.push({ pot: trace.length ? trace[trace.length - 1].pot : +pot.toFixed(2), folded: [...folded] });
      return;
    }
    if (!stack.hasOwnProperty(st.actor)) { err.push(`${at}: "${st.actor}" is not at the table`); return; }
    if (!roundOpen()) err.push(`${at}: the ${street} betting round is already closed`);
    // expected actor: the first live seat in street order, then the next live seat after the last actor
    const start = last === null ? 0 : order.indexOf(last) + 1;
    let exp = null;
    for (let k = 0; k < order.length; k++) { const s = order[(start + k) % order.length]; if (live(s)) { exp = s; break; } }
    if (st.actor !== exp) err.push(`${at}: turn order — ${exp} acts before ${st.actor}`);
    last = st.actor;
    const m = /^(fold|check|call|allin|bet|raise)(?: ([\d.]+))?$/.exec(st.action || "");
    if (!m || ((m[1] === "bet" || m[1] === "raise") !== (m[2] !== undefined))) { err.push(`${at}: bad action "${st.action}"`); return; }
    const mine = put[st.actor] || 0, top = Math.max(0, ...Object.values(put));
    let to = mine;
    if (m[1] === "fold") folded.add(st.actor);
    else if (m[1] === "check") { if (top > mine + 1e-9) err.push(`${at}: ${st.actor} can't check facing a bet`); }
    else if (m[1] === "call") { if (top <= mine + 1e-9) err.push(`${at}: ${st.actor} has nothing to call`); to = Math.min(top, mine + stack[st.actor]); }
    else if (m[1] === "allin") to = mine + stack[st.actor];
    else {
      to = +m[2];
      if (m[1] === "bet" && top > 1e-9) err.push(`${at}: ${st.actor} can't bet facing a bet (use raise)`);
      if (m[1] === "raise" && !(to > top + 1e-9)) err.push(`${at}: a raise must be to more than the current ${+top.toFixed(2)}`);
    }
    const add = to - mine;
    if (add > stack[st.actor] + 1e-6) err.push(`${at}: ${st.actor} puts in ${+add.toFixed(2)}bb with a ${+stack[st.actor].toFixed(2)}bb stack`);
    stack[st.actor] -= Math.max(0, add); put[st.actor] = to; pot += Math.max(0, add);
    if (stack[st.actor] <= 1e-6 && m[1] !== "fold") allin.add(st.actor);
    toAct.delete(st.actor);
    if (to > top + 1e-9) toAct = new Set(Object.keys(stack).filter(x => x !== st.actor && live(x)));   // a raise reopens the round
    if (inHand().length <= 1) toAct = new Set();
    // chips nobody can call go back to the bettor: when the top bettor faces only folded or all-in players
    const live2 = Object.keys(stack).filter(x => !folded.has(x)), topP = Object.keys(put).sort((a, b) => put[b] - put[a])[0];
    let shown = pot;
    if (topP && live2.filter(x => x !== topP).every(x => allin.has(x))) {
      const next = Math.max(0, ...Object.keys(put).filter(x => x !== topP).map(x => put[x]));
      shown -= Math.max(0, put[topP] - next);
    }
    trace.push({ pot: +shown.toFixed(2), folded: [...folded] });
  });
  return { err, trace };
}
const validateHand = h => check(h).err;
// after each step: the pot (bb) and the seats that have folded
const replayBetting = h => check(h).trace;

if (typeof module !== "undefined") module.exports = { validateHand, replayBetting, SEAT_ORDER, TEACHING_SPOTS };
if (typeof require !== "undefined" && require.main === module) {
  const fs = require("fs"); let bad = 0;
  for (const f of process.argv.slice(2)) {
    const e = validateHand(JSON.parse(fs.readFileSync(f, "utf8")));
    e.forEach(x => console.log(`${f}: ${x}`)); bad += e.length;
  }
  console.log(bad ? `${bad} error(s)` : "all hands valid");
  process.exit(bad ? 1 : 0);
}
