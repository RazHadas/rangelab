# Brief for translating RangeLab to Hebrew

Goal: every word a user sees in the app and on the site becomes Hebrew. English is gone (no language toggle).

Rules:
- Terms: follow docs/hebrew-glossary.md exactly. Do not invent other spellings.
- Translate only user-visible text: UI labels, buttons, tips, explanations, lesson text, page titles, meta
  descriptions, FAQ, JSON-LD names/descriptions, aria-labels, title= tooltips, alt text, toast/error messages.
- Never change: identifiers, function/variable names, object keys, CSS classes, ids, data-* values, URLs/slugs,
  localStorage keys, hand notation, seat codes, numbers. If code compares or parses a displayed string
  (e.g. `if (label === "Fold")`, regex on text), keep the logic working: translate both sides or compare by key.
- Keep HTML/template structure and `${...}` placeholders intact. Re-order words around placeholders for natural
  Hebrew word order.
- Natural, simple Israeli Hebrew for beginners. Short sentences. Not a word-by-word translation. Same meaning,
  same numbers.
- Card rows, boards, hand names and range grids must read left to right: wrap generated card/board/notation
  markup in an element with dir="ltr" (or add `direction:ltr` / `unicode-bidi:isolate` CSS for those classes).
- Plurals/gender: prefer forms that avoid gender (infinitive, plural, noun forms).
- Do not run git commit/push. Do not touch files outside your list.
- When done, run `node --check` on each JS file you changed (python: `python -m py_compile`), and report:
  files changed, any string you were unsure about, any place where code depends on English text.
