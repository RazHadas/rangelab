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
{ // heads-up: the small blind is the button, first preflop and last after the flop
  const h = base(); Object.assign(h, { kind: "famous", spot: null, event: "HU", blinds: "1/2", headsUp: true, sources: ["a", "b"],
    seats: [{ seat: "SB", name: "A", stack: 100, cards: "Ks7h" }, { seat: "BB", name: "B", stack: 100, cards: "Qs9h" }], board: "9s2d6s8s3h",
    steps: [{ street: "pre", actor: "SB", action: "raise 2.5", text: "a" }, { street: "pre", actor: "BB", action: "call", text: "b" },
      { street: "flop", actor: "BB", action: "check", text: "c" }, { street: "flop", actor: "SB", action: "check", text: "d" }] });
  ok("heads_up_bb_first_after_flop", validateHand(h).length === 0, JSON.stringify(validateHand(h)));
  delete h.headsUp; ok("sb_vs_bb_without_headsUp_sb_first", validateHand(h).some(e => e.includes("turn order")), JSON.stringify(validateHand(h))); }
{ // blinds not reported: amounts in another unit, nothing posted automatically
  const h = base(); Object.assign(h, { kind: "famous", spot: null, event: "X", blinds: null, headsUp: true, unit: "M", blindsPosted: false, sources: ["a", "b"],
    seats: [{ seat: "SB", name: "A", stack: 119.8, cards: "9c9d" }, { seat: "BB", name: "B", stack: 75, cards: "QdJd" }], board: "8c2c7sKh7c",
    steps: [{ street: "pre", actor: "SB", action: "raise 3", text: "a" }, { street: "pre", actor: "BB", action: "raise 8", text: "b" },
      { street: "pre", actor: "SB", action: "allin", text: "c" }, { street: "pre", actor: "BB", action: "call", text: "d" }] });
  const e = validateHand(h), r = replayBetting(h);
  ok("no_blinds_posted_when_unreported", e.length === 0 && r[0].pot === 3 && r[1].pot === 11, JSON.stringify([e, r.map(x => x.pot)]));
  ok("uncalled_part_of_allin_not_in_pot", r[3].pot === 150, JSON.stringify(r.map(x => x.pot))); }
{ // a bet nobody calls goes back to the bettor: BB folds to a 9bb turn bet, the pot stays 13.5 + nothing
  const h = base(); h.steps = h.steps.concat([{ street: "turn", actor: "BTN", action: "bet 9", text: "g" }, { street: "turn", actor: "BB", action: "fold", text: "h" }]);
  const r = replayBetting(h); ok("uncalled_bet_returned_on_fold", r[6].pot === 18.1 && r[7].pot === 9.1, JSON.stringify(r.map(x => x.pot))); }
{ // all in: the board is dealt with "deal" steps, no actor
  const h = base(); h.steps = [{ street: "pre", actor: "BTN", action: "allin", text: "a" }, { street: "pre", actor: "BB", action: "call", text: "b" }, { street: "flop", actor: null, action: "deal", text: "x" }];
  ok("deal_step_valid", validateHand(h).length === 0, JSON.stringify(validateHand(h)));
  h.steps[2].actor = "BB"; ok("deal_step_has_no_actor", validateHand(h).some(e => e.includes("deal")), JSON.stringify(validateHand(h))); }
{ // illegal betting the validator must catch (final review)
  const bad = (name, steps, word) => { const h = base(); h.steps = steps; const e = validateHand(h); ok(name, e.some(x => x.includes(word)), JSON.stringify(e)); };
  const P = (street, actor, action) => ({ street, actor, action, text: "t" });
  bad("raise_below_current_bet", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "raise 2")], "raise");
  bad("raise_zero", [P("pre", "BTN", "raise 0")], "raise");
  bad("bet_facing_bet", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "call"), P("flop", "BB", "check"), P("flop", "BTN", "bet 2"), P("flop", "BB", "bet 4")], "bet");
  bad("call_with_nothing_to_call", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "call"), P("flop", "BB", "call")], "call");
  bad("street_change_with_open_bet", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "call"), P("flop", "BB", "check"), P("flop", "BTN", "bet 2"), P("turn", "BB", "check")], "round");
  bad("action_after_round_closed", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "call"), P("pre", "BTN", "check")], "round");
  bad("action_after_everyone_folded", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "fold"), P("flop", "BTN", "check")], "over");
  bad("deal_without_allin", [P("pre", "BTN", "raise 2.5"), P("pre", "BB", "call"), { street: "flop", actor: null, action: "deal", text: "t" }], "deal");
}
process.exit(fail ? 1 : 0);
