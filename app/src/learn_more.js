// ===== Learn, part 2: lessons added after the map, and each lesson's closing check question =====
// Kept apart from learn.js so lesson text and lesson audio (which reads learn.js lessons) stay untouched.

// value sizing: how much to bet with a strong hand (numbers come from the solved flops when the lesson opens)
LESSONS.splice(LESSONS.findIndex(l => l.id === "bet-size") + 1, 0,
  { id: "value-sizing", title: "You have a strong hand: how much to bet?", blurb: "Small on dry boards to keep worse hands in, big on connected boards to charge draws.",
    body: () => `<p>You have a strong hand. You want the opponent to put in as many chips as possible. The question is not "how much can I win
      if they call?" but "<b>which worse hands can still call, and how much will they pay?</b>"</p>
      <h3>Before the flop: the size never changes</h3>
      <p>Perfect play opens to the same 2.5bb with aces and with 7-6 suited. If you raised bigger with your best hands, good players would read
      your cards from the size. Your strong hands make money later, when the opponent pairs up and keeps paying.</p>
      <h3>Dry board: bet small</h3>
      <p>On K♠7♥2♦ there are almost no draws. The hands that can call are a weaker king, a seven or a small pair. Bet big and they fold;
      bet small and they call, and often call again on the turn. The solver bets its sets and its best kings mostly <b>small</b>.</p>
      ${flopHandEx("BTN_BB", "Ks7h2d", "CHECK", "7s7d", "A set of sevens on a dry board: the small bet, most of the time. A big bet would fold out the weaker kings and sevens that pay.")}
      <h3>Connected board: bet big</h3>
      <p>On 8♠7♥4♦ the opponent has many straight draws and pairs with draws. Those hands call any size, and they can beat you on the turn.
      So the strong hands bet <b>big</b>: the draws pay a high price, and the pairs and two pairs that call lose more.</p>
      ${flopHandEx("BTN_BB", "8s7h4d", "CHECK", "4c4h", "The same kind of hand, a set, on a connected board: now it bets big most of the time. Draws must pay to see the next card.")}
      ${flopHandEx("BTN_BB", "9s8h7d", "CHECK", "JsTs", "A straight on 9-8-7: big bets almost every time. Two pairs, sets and draws will call.")}
      <h3>The rule</h3>
      <ul>
        <li><b>Few draws, few calling hands:</b> bet small, keep the worse hands in, and get more money on later streets.</li>
        <li><b>Many draws and strong calling hands:</b> bet big, charge the draws, and get paid by the hands that can't fold.</li>
      </ul>
      ${thumb("Dry board: small bet with your strong hands. Wet board, many draws: big bet.")}
      <p>Against a player who calls too much, bet bigger anyway: see "Against weaker players".</p>
      ${practice("Practice: betting first after the flop", { mode: "post", postKinds: ["first", "vsCheck"] })}` });

// one question at the end of each lesson; a right answer marks the lesson ✓ on the map
// [question, [choices], index of the right one, why]
var LESSON_CHECKS = {
  basics: ["Your cards are the King of hearts and the Ten of clubs. What is the hand called?", ["KTs", "KTo", "TKo"], 1, "Highest rank first, and o because the suits differ."],
  "raise-first": ["Everyone folds to you on the Button. What does perfect play almost never do?", ["Raise", "Fold", "Limp (just call the big blind)"], 2, "From every seat but the Small Blind it raises or folds."],
  position: ["Of the first four seats (UTG to the Button), which opens the most hands?", ["UTG, the first seat", "The Button", "They all open the same"], 1, "The Button acts last after the flop, and only the blinds are left."],
  "three-or-fold": ["You are on the Button and the Cutoff opens. Why does perfect play almost never just call?", ["Calling is against the rules", "The blinds can still raise behind you", "The Button always folds"], 1, "A call can be squeezed by the blinds; a 3-bet often wins the pot right away."],
  mixing: ["The solver raises a hand 60% of the time and folds it 40%. You fold. Is that a mistake?", ["Yes, always raise", "No, both plays are fine", "Only if you are in the blinds"], 1, "Any play used at least 15% of the time is graded correct."],
  "pot-odds": ["The opponent bets two thirds of the pot. How often must you win to call?", ["20%", "29%", "40%"], 1, "Two thirds of the pot needs 29%, whatever size the pot is."],
  "quick-math": ["Flush draw (9 outs) on the flop, and the opponent is all-in. About how often do you hit by the river?", ["18%", "36%", "50%"], 1, "Two cards to come: 9 × 4 = 36%."],
  ev: ["A call wins on average +2bb, but this time you lost. Was it a bad call?", ["Yes, it lost", "No, it wins on average", "Can't tell"], 1, "Judge the decision, not one result."],
  "facing-3bet": ["You open AJo from the first seat and the Button 3-bets. What does perfect play do?", ["4-bet", "Call", "Fold"], 2, "The hands that 3-bet often have AQ or AK: AJo is dominated."],
  "push-fold": ["Small Blind with 8bb, everyone folds to you. What is usually the best play?", ["Raise small", "All-in or fold", "Limp"], 1, "With a short stack, all-in puts the most pressure on and you can't be bluffed later."],
  cbet: ["The flop is K♠7♥2♦ and you raised before the flop. How does perfect play bet?", ["Often, and small", "Rarely, and big", "Never"], 0, "The raiser has many more kings and big pairs here, so a small bet works."],
  "bet-size": ["On which board does the raiser use bigger bets?", ["K-K-5", "K-7-2", "8-7-4"], 2, "On connected middle boards the range is polarized: very strong hands and draws."],
  "value-sizing": ["You flop a set on 8♠7♥4♦. Why bet big?", ["To make everyone fold", "Draws and pairs call, so they pay more", "Big bets are always better"], 1, "Draws and two pairs call any size here, and they can beat you on the turn."],
  "which-hands": ["Which hand makes the best bluff on K♠7♥2♦?", ["5♣4♣", "J♠10♠", "A♣Q♣"], 1, "It has backdoor straight and flush draws, so it can improve if called."],
  textures: ["Three cards of one suit on the flop. What does the raiser do?", ["Bets more", "Checks more", "Always bets big"], 1, "Flush draws and made flushes bring the ranges closer."],
  defend: ["The opponent bets half the pot. About what share of your range should keep playing, at least?", ["About one third", "About two thirds", "All of it"], 1, "A bluff of B into P needs folds B ÷ (P + B) = 33%; defend about 67%."],
  "check-raise": ["On which flop does the Big Blind check-raise the most?", ["A-K-6", "6-5-2", "K-K-5"], 1, "Low connected boards hit the Big Blind's wide range."],
  "three-bet-pots": ["The Big Blind 3-bet and the Button called. Who usually bets the flop?", ["The Big Blind", "The Button", "Nobody, both check"], 0, "The last raiser before the flop has the stronger range."],
  slowplay: ["You have AA under the gun. What does perfect play do?", ["Limp to trap", "Raise", "Fold"], 1, "Raise every time: you want the pot big with the best hand."],
  "weak-players": ["The opponent calls too much. What do you change?", ["Bluff more", "Bluff less, bet good hands bigger", "Nothing"], 1, "Calling stations pay off value bets and call bluffs."],
  "turn-cards": ["The turn is an Ace after the Button raised and the Big Blind called. Who does it help more?", ["The Button", "The Big Blind", "Neither"], 0, "The preflop raiser holds more aces and kings."],
  "full-hand": ["The river is checked to you and you have a medium hand. What does perfect play often do?", ["Bet big", "Check and go to showdown", "Fold"], 1, "On the river, bets are polarized: very strong hands and bluffs. Medium hands check."],
};
