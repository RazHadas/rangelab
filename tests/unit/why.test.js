// Plain-words reasons for facing a raise (app/src/core.js handClass / handWhy). Run: node tests/unit/why.test.js
const C = require("../../app/src/core.js");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const cls = { AA: "premium", AKo: "premium", JJ: "strong", AQs: "strong", "77": "pair", "22": "pair", A5s: "wheel", A2s: "wheel", A9s: "sace",
  KJs: "sbroad", T9s: "sconn", "75s": "sconn", KJo: "obroad", A7o: "oace", "72o": "other", K4s: "other" };
const bad = Object.entries(cls).filter(([k, v]) => C.handClass(k) !== v);
ok("hand_classes", !bad.length, JSON.stringify(bad.map(([k]) => k + "=" + C.handClass(k))));
ok("every_hand_has_reason", C.ALL_KEYS.every(k => ["3", "C", "F"].every((_, i) => { const f = [0, 0, 0]; f[i] = 100; return typeof C.handWhy(k, f) === "string" && C.handWhy(k, f).length > 20; })));
ok("no_percent_in_reasons", C.ALL_KEYS.every(k => !/%/.test(C.handWhy(k, [40, 40, 20]))));
ok("pure_play_no_mix_note", !/close one/.test(C.handWhy("77", [0, 100, 0])));
ok("mixed_play_says_close", /mixes call and fold/.test(C.handWhy("98s", [0, 55, 45])), C.handWhy("98s", [0, 55, 45]));
ok("wheel_bluff_mentions_blocker", /block/.test(C.handWhy("A5s", [100, 0, 0])));
process.exit(fail ? 1 : 0);
