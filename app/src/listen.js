// ===== Listen: lesson audio =====
// Every lesson can be read aloud by a pre-recorded voice, one file per paragraph ("reading unit"). The same
// functions decide what a unit is, what the voice says for it, and the file name (a hash of the spoken text),
// here in the app and in the recording script (scripts/lesson_audio.py drives them through a browser), so the
// two always agree. Design: docs/superpowers/specs/2026-12-07-lesson-audio-design.md

// ---- what the voice says (pronunciation; the screen text is unchanged) ----
const SAY_RANK = { A: "Ace", K: "King", Q: "Queen", J: "Jack", T: "Ten", "10": "Ten", 9: "nine", 8: "eight", 7: "seven", 6: "six", 5: "five", 4: "four", 3: "three", 2: "two" };
const SAY_RANKS = { A: "Aces", K: "Kings", Q: "Queens", J: "Jacks", T: "Tens", 9: "nines", 8: "eights", 7: "sevens", 6: "sixes", 5: "fives", 4: "fours", 3: "threes", 2: "twos" };
const SAY_SUIT = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" };
const SAY_SEAT = { UTG: "under the gun", HJ: "hijack", CO: "cutoff", BTN: "Button", SB: "Small Blind", BB: "Big Blind" };

function speakable(text) {
  let s = " " + text + " ";
  // cards with a suit, alone or in a row: "K♠ 7♥ 2♦" -> "King of spades, seven of hearts, two of diamonds"
  s = s.replace(/(?:10|[AKQJT2-9])[♠♥♦♣](?:\s*(?:10|[AKQJT2-9])[♠♥♦♣])*/g,
    run => run.match(/(?:10|[AKQJT2-9])[♠♥♦♣]/g).map(c => `${SAY_RANK[c.slice(0, -1)]} of ${SAY_SUIT[c.slice(-1)]}`).join(", "));
  // boards written with dashes: "K-7-2" -> "King, seven, two"
  s = s.replace(/\b[AKQJT2-9](?:-[AKQJT2-9]){2,}\b/g, b => b.split("-").map(r => SAY_RANK[r]).join(", "));
  // hand names: AKs, KTo, Q5s, AQ, 88, AA (two digits only as a pair, and not a number like 22bb or 33%)
  s = s.replace(/(^|[^\w.])([AKQJT2-9])([AKQJT2-9])([so])?(?![\w.%])/g, (m, pre, a, b, so) => {
    const digits = /\d/.test(a) && /\d/.test(b);
    if (a === b) return `${pre}pocket ${SAY_RANKS[a]}`;
    if (!so && digits) return m;
    return `${pre}${SAY_RANK[a]} ${SAY_RANK[b]}${so === "s" ? " suited" : so === "o" ? " offsuit" : ""}`;
  });
  s = s.replace(/\b(UTG|HJ|CO|BTN|SB|BB)\b/g, (m, p) => SAY_SEAT[p]);
  s = s.replace(/(\d+(?:\.\d+)?)bb\b/g, (m, n) => `${n} big blind${n === "1" ? "" : "s"}`).replace(/\bbb\b/g, "b b");
  s = s.replace(/\b3-bet/g, "three-bet").replace(/\b4-bet/g, "four-bet");
  s = s.replace(/\bEV\b/g, "E V").replace(/\bvs\.?(?=\s)/g, "versus");
  s = s.replace(/\+(?=\d)/g, " plus ").replace(/−/g, " minus ").replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/ = /g, " equals ");
  s = s.replace(/%/g, " percent").replace(/\bpress \? /g, "press the question mark key ");
  return s.replace(/\s+/g, " ").replace(/ ([,.:;)])/g, "$1").trim();
}

// cyrb53 (public domain), as 16 hex characters: short, stable file names without Web Crypto
function hashText(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

// ---- reading units: the lesson's visible text in screen order, one unit per title, heading, paragraph, list item
// and worked-hand header. Bars, charts, card pictures and buttons are skipped; dotted glossary words keep their text.
function sayUnits(root) {
  const els = [...root.querySelectorAll("#learnTitle, .lesson h3, .lesson p, .lesson li, .lesson .ex-head")]
    .filter(el => !el.classList.contains("note") && !el.closest(".strat, .pbars"));
  const units = [];
  for (const el of els) {
    let text;
    if (el.classList.contains("ex-head")) text = [...el.querySelectorAll("b, small")].map(e => e.textContent.trim()).join(". ");
    else {
      const c = el.cloneNode(true);
      c.querySelectorAll(".card, .ex-cards, svg, button:not(.term)").forEach(e => e.remove());
      text = c.textContent;
    }
    text = text.replace(/\s+/g, " ").trim();
    if (!text) { delete el.dataset.say; continue; }
    el.dataset.say = units.length;
    units.push({ el, text });
  }
  return units;
}
const lessonHashes = root => sayUnits(root).map(u => hashText(speakable(u.text)));
// true once every worked example of the open lesson has loaded (they fill in after their data arrives)
const lessonReady = root => !root.querySelector(".lesson .ex .note");

if (typeof module !== "undefined") module.exports = { speakable, hashText };
