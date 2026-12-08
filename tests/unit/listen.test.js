// Lesson audio text helpers (app/src/listen.js): what the voice says for a line of lesson text, and its file hash.
// Run: node tests/unit/listen.test.js
const { speakable, hashText } = require("../../app/src/listen.js");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const eq = (input, want) => { const got = speakable(input); ok(`speakable ${JSON.stringify(input)}`, got === want, got); };

eq("AKs", "Ace King suited");
eq("AKo", "Ace King offsuit");
eq("Q5s", "Queen five suited");
eq("KTo in the CO", "King Ten offsuit in the cutoff");
eq("88: a pair of eights", "pocket eights: a pair of eights");
eq("AA and KK", "pocket Aces and pocket Kings");
eq("AQ or AK", "Ace Queen or Ace King");
eq("raise to 2.5bb", "raise to 2.5 big blinds");
eq("you already paid 1bb", "you already paid 1 big blind");
eq("Everyone starts with 100bb.", "Everyone starts with 100 big blinds.");
eq("about 22bb in the middle and 89bb behind", "about 22 big blinds in the middle and 89 big blinds behind");
eq("UTG 17%", "under the gun 17 percent");
eq("the BB's whole range", "the Big Blind's whole range");
eq("BTN vs BB", "Button versus Big Blind");
eq("UTG, HJ, CO, BTN, SB and BB", "under the gun, hijack, cutoff, Button, Small Blind and Big Blind");
eq("a 3-bet", "a three-bet");
eq("it 4-bets", "it four-bets");
eq("3-bettor", "three-bettor");
eq("EV = 0.18 × 15 − 0.82 × 5", "E V equals 0.18 times 15 minus 0.82 times 5");
eq("5 ÷ 20 = 25%", "5 divided by 20 equals 25 percent");
eq("+2.2bb", "plus 2.2 big blinds");
eq("−1.4bb", "minus 1.4 big blinds");
eq("flop K♠ 7♥ 2♦", "flop King of spades, seven of hearts, two of diamonds");
eq("J♠ T♠", "Jack of spades, Ten of spades");
eq("K♠7♥2♦", "King of spades, seven of hearts, two of diamonds");
eq("On K-7-2", "On King, seven, two");
eq("like 9-8-6-5 needing a 7", "like nine, eight, six, five needing a 7");
eq("33% of the time", "33 percent of the time");
eq("1.5 ÷ 5.5", "1.5 divided by 5.5");
eq("or press ? for the full list.", "or press the question mark key for the full list.");
eq("Why not call?", "Why not call?");

const h = hashText("Ace King suited");
ok("hash is 16 hex", /^[0-9a-f]{16}$/.test(h), h);
ok("hash is stable", hashText("Ace King suited") === h);
ok("hash differs", hashText("Ace King offsuit") !== h);

console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
