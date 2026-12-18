// Lesson audio text helpers (app/src/listen.js): what the voice says for a line of lesson text, and its file hash.
// Run: node tests/unit/listen.test.js
const { speakable, hashText } = require("../../app/src/listen.js");
let fail = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); if (!c) fail++; };
const eq = (input, want) => { const got = speakable(input); ok(`speakable ${JSON.stringify(input)}`, got === want, got); };

eq("AKs", "אס מלך סוטד");
eq("AKo", "אס מלך אופסוט");
eq("Q5s", "מלכה חמש סוטד");
eq("KTo ב-CO", "מלך עשר אופסוט בקאטאוף");
eq("88: זוג שמיניות", "זוג שמיניות: זוג שמיניות");
eq("AA ו-KK", "זוג אסים וזוג מלכים");
eq("AQ או AK", "אס מלכה או אס מלך");
eq("רייז ל-2.5bb", "רייז ל-2.5 ביג בליינד");
eq("כולם מתחילים עם 100bb.", "כולם מתחילים עם 100 ביג בליינד.");
eq("UTG 17%", "אנדר דה גאן 17 אחוז");
eq("BTN מול BB", "באטון מול ביג בליינד");
eq("UTG, HJ, CO, BTN, SB ו-BB", "אנדר דה גאן, הייג'ק, קאטאוף, באטון, סמול בליינד וביג בליינד");
eq("3-בט", "תְרִי בט");
eq("4-בט", "פוֹר בט");
eq("EV = 0.18 × 15 − 0.82 × 5", "אי וי שווה 0.18 כפול 15 מינוס 0.82 כפול 5");
eq("5 ÷ 20 = 25%", "5 חלקי 20 שווה 25 אחוז");
eq("+2.2bb", "פלוס 2.2 ביג בליינד");
eq("−1.4bb", "מינוס 1.4 ביג בליינד");
eq("פלופ K♠ 7♥ 2♦", "פלופ מלך עלה, שבע לב, שתיים יהלום");
eq("K♠7♥2♦", "מלך עלה, שבע לב, שתיים יהלום");
eq("בבורד K-7-2", "בבורד מלך, שבע, שתיים");
eq("33% מהפעמים", "33 אחוז מהפעמים");
eq("או ללחוץ ? לרשימה המלאה.", "או ללחוץ סימן שאלה לרשימה המלאה.");
eq("RangeLab", "ריינג' לאב");
eq("למה לא קול?", "למה לא קול?");

const h = hashText("Ace King suited");
ok("hash is 16 hex", /^[0-9a-f]{16}$/.test(h), h);
ok("hash is stable", hashText("Ace King suited") === h);
ok("hash differs", hashText("Ace King offsuit") !== h);

console.log(fail ? `${fail} failed` : "all passed");
process.exit(fail ? 1 : 0);
