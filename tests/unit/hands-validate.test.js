// validateHand: an authored hand script is legal. Run: node tests/unit/hands-validate.test.js
const { validateHand } = require("../../hands/validate.js");
let fail = 0;
const ok = (n, cond, d = "") => { console.log(`${cond ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!cond) fail++; };
const base = () => ({ id: "defend-k72", kind: "teaching", title: "Defend vs a c-bet", level: "Beginner", lesson: "defend", drill: "hand", spot: "BTN_BB",
  event: null, blinds: null,
  seats: [{ seat: "BTN", name: null, stack: 100, cards: "KsQs" }, { seat: "BB", name: null, stack: 100, cards: "9h7h" }],
  board: "Kd7c2h5s9d",
  steps: [{ street: "pre", actor: "BTN", action: "raise 2.5", text: "a" }, { street: "pre", actor: "BB", action: "call", text: "b" },
    { street: "flop", actor: "BB", action: "check", text: "c" }, { street: "flop", actor: "BTN", action: "bet 1.8", text: "d" },
    { street: "flop", actor: "BB", action: "call", text: "e" }, { street: "turn", actor: "BB", action: "check", text: "f" }] });
const expectErr = (name, mut, word) => { const h = base(); mut(h); const e = validateHand(h); ok(name, e.some(x => x.includes(word)), JSON.stringify(e)); };
ok("valid_hand_has_no_errors", validateHand(base()).length === 0, JSON.stringify(validateHand(base())));
expectErr("duplicate_card", h => { h.seats[1].cards = "Kd7h"; }, "duplicate");
expectErr("turn_order", h => { h.steps[2].actor = "BTN"; }, "turn order");
expectErr("bet_over_stack", h => { h.steps[3].action = "bet 150"; }, "stack");
expectErr("board_missing_street", h => { h.board = "Kd7c"; }, "board");
expectErr("famous_needs_two_sources", h => { Object.assign(h, { kind: "famous", spot: null, sources: ["https://example.com/a"] }); }, "sources");
expectErr("teaching_spot_known", h => { h.spot = "UTG_BB"; }, "spot");
expectErr("bad_action_word", h => { h.steps[3].action = "shove"; }, "action");
expectErr("step_needs_text", h => { h.steps[0].text = ""; }, "text");
const fam = base(); Object.assign(fam, { kind: "famous", spot: null, event: "Example Main Event", blinds: "1/2", sources: ["https://a.example/x", "https://b.example/y"],
  seats: [{ seat: "UTG", name: "A", stack: 40, cards: "AsAh" }, { seat: "BTN", name: "B", stack: 60, cards: "KsKh" }, { seat: "BB", name: "C", stack: 30, cards: "QsQh" }],
  board: "2c7d9hJsTd",
  steps: [{ street: "pre", actor: "UTG", action: "raise 2.2", text: "a" }, { street: "pre", actor: "BTN", action: "raise 6", text: "b" },
    { street: "pre", actor: "BB", action: "allin", text: "c" }, { street: "pre", actor: "UTG", action: "allin", text: "d" }, { street: "pre", actor: "BTN", action: "call", text: "e" }] });
ok("famous_three_way_valid", validateHand(fam).length === 0, JSON.stringify(validateHand(fam)));
const { replayBetting } = require("../../hands/validate.js");
{ const r = replayBetting(base());   // BTN 2.5, BB calls: 5 + dead SB 0.5 = 5.5; flop bet 1.8 called -> 9.1
  ok("pot_after_preflop_includes_dead_sb", Math.abs(r[1].pot - 5.5) < 1e-9, JSON.stringify(r[1]));
  ok("pot_after_flop_call", Math.abs(r[4].pot - 9.1) < 1e-9, JSON.stringify(r[4])); }
{ const h = base(); h.steps = h.steps.slice(0, 4).concat([{ street: "flop", actor: "BB", action: "fold", text: "x" }]);
  const r = replayBetting(h); ok("fold_listed", r[4].folded.includes("BB") && !r[3].folded.includes("BB"), JSON.stringify(r)); }
process.exit(fail ? 1 : 0);
