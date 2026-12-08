# Lesson audio: listen to every lesson — design

## Intent
Every lesson on the Learn tab gets a "Listen" option: a natural AI voice reads the lesson aloud. The listener
**listens and looks at the screen at the same time**, so the voice reads exactly what is on screen, and the screen
shows where the voice is. Visual parts (cards, range grids, flop charts) are seen, not described.

## Goals
- A Listen button on each lesson that has a body (20 of 21 today; `defend` has `body: null`).
- Voice reads the visible text of the lesson, in order, word for word (with pronunciation fixes, below).
- The paragraph being read is highlighted and kept in view.
- Pause / resume, previous / next paragraph, speed (1×, 1.25×, 1.5×).
- Same quality voice on every phone (pre-generated files, not the phone's built-in voice).
- Works offline once saved: a "Lesson audio" pack in the Play offline list (Progress tab, installed app).

## Non-goals
- Hebrew or other languages (lessons are English).
- Word-by-word highlighting.
- Describing the visuals in words.
- Audio for the /videos/ pages, the welcome dialog, drills or the glossary.
- Phone built-in voice (speechSynthesis) as a fallback.

## Anti-goals (a failure even if it "works")
- The voice says something different from the screen (old numbers, edited text not re-recorded).
- Website visitors download audio they didn't ask for (audio loads only when Listen is pressed, one paragraph at a time).
- Mispronounced poker terms ("A K s", "B B", "three dash bet").

## Approaches considered
| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Pre-generated TTS file per paragraph, made by a script from the rendered lesson | Good, same voice everywhere; ~10 MB; script must be re-run when lesson text changes |
| B | Phone's built-in speechSynthesis | Free, offline, always matches; voice quality varies by phone, poker terms garbled |
| C | A with B as fallback for paragraphs not yet recorded | More code and states, for a case the script + test already prevent |

The user picked A.

## Step 0: proofread the lesson text first (user's requirement)
Before any recording, review the text of every lesson for poker terms and wording that a beginner might not understand,
read or heard. Each unclear term is either explained where it first appears (or linked to the glossary with `T()`), or
replaced with plain words. Fixes go into `app/src/learn.js` in their own pull request, reviewed by the user, and land
before the first recording — otherwise the audio would preserve the unclear text. The same review feeds the
pronunciation table. Output: a list of findings per lesson (term, where, why unclear, proposed fix) for the user to
approve.

## How it works

### Reading units (shared by app and script)
One function, `sayUnits(container)` in `app/src/learn.js`, walks a rendered lesson body and returns its reading
units in screen order: each `h3`, `p`, and `li` with text, plus the text captions of examples (flop-example and
hand-example explanation lines). Card graphics, grids, charts, buttons ("Practice: …") and hidden elements are
skipped. Each unit gets `data-say="<n>"` on its element. Unit text = the element's `textContent`, whitespace
collapsed. Both the app (to play and highlight) and the generator (to record) call this same function, so they
always agree on what a unit is.

Cards and other graphics nested inside a `p`/`li` (`.card`, `.ex-cards`: rank + suit glyph) are removed from a
clone before reading `textContent`, so suit symbols are never read or hashed. Glossary terms (`button.term`) keep
their label text. No lesson's text depends on the user's progress or settings (checked), so one entry per lesson id
covers everyone.

Note: flop examples fill in their numbers after an async load (`lessonFlop(i).then(...)`). `sayUnits` must run
after those have resolved (the app runs it when Listen is pressed; the generator waits for the examples to fill).

### File naming and manifest
- Spoken text for a unit = `speakable(unitText)` (pronunciation fixes, below).
- Audio file: `app/audio/lessons/<hash>.mp3`, `<hash>` = a 64-bit string hash (cyrb53, hex) of the spoken text,
  computed by one JS function in the page — by the app at play time and by the generator through Playwright, so there
  is no second implementation in Python and no Web Crypto / secure-context dependency. Same text in two lessons →
  one file.
- Manifest `app/audio/lessons/index.json`: `{ "<lessonId>": ["<hash>", ...], ... }` in unit order, plus a `voice`
  field recording which voice/model made them.
- When a lesson opens, the app computes its unit hashes and compares them with the manifest entry. **Listen shows only
  when every unit's hash matches** (same list, same order). Anything else — lesson missing from the manifest, a unit
  edited, a unit added or removed — hides Listen for that lesson. The voice can never say something other than the
  screen. (User's decision: hide rather than block changes.)

### Pronunciation (`speakable`)
A small table applied only to the text sent to TTS (screen text is unchanged), shared via `app/src/learn.js` so
the hash is stable: hand names (`AKs` → "Ace King suited", `AKo` → "Ace King offsuit", `88` → "pair of eights",
`T` as a rank → "Ten"), `bb`/`100bb` → "big blinds", `3-bet`/`4-bet` → "three-bet"/"four-bet", seat names
(`UTG` → "under the gun", `HJ` → "hijack", `CO` → "cutoff", `BTN` → "Button", `SB`/`BB` → "Small Blind"/"Big Blind"),
`EV` → "E V", `%` → "percent", `c-bet` → "C-bet", board strings like `K-7-3` → "King, seven, three".
The table starts from an audit of the text of all lessons (before any recording), and the builder resolves ambiguous
tokens by context (`T` only inside a hand name or as a standalone rank; `BB` the seat vs `bb` the unit; numbers
followed by `%`/`bb` vs a pair like `88`). Changing the table changes hashes and re-records the affected units —
expected. The generator transcribes each take and flags units where the transcript doesn't match (as `gen_vo.py` does).

### Generator: `scripts/lesson_audio.py`
1. `python app/build.py`, serve `app/`, open each lesson in headless Chromium (Playwright, as the e2e tests do),
   wait for examples to fill, call `sayUnits` + `speakable` in the page, collect `(lessonId, units)`.
2. For each unit whose `<hash>.mp3` doesn't exist: TTS via Vertex (model chosen at runtime like
   `making-ai-videos/scripts/models.py`; same voice and English accent as the RangeLab YouTube narration if it can be
   found, otherwise a calm clear English voice, recorded in the manifest's `voice` field), transcribe-check, encode MP3
   mono 48 kbps.
3. Write the manifest; delete `.mp3` files no lesson uses any more.
4. `--only <lessonId>` to redo one lesson; `--dry-run` to list what would be recorded.
5. First run: record one lesson (`basics`) and stop for the user to listen and approve the voice and pronunciation
   before recording the rest.
The MP3s and manifest are committed (≈10 MB total, ~27 min of audio) and copied to the site by
`.github/workflows/pages.yml` (add `app/audio`). Not included in the itch.io build (`scripts/itch_build.py` skips
`audio`; Listen button hidden there because the manifest is absent).

### Player UI (in the lesson view)
- A "Listen" button under the lesson title (only when the manifest lists the lesson).
- Pressing it shows a small bar fixed above the bottom tabs: play/pause, previous, next, speed, close. Text sketch:
  ```
  ┌──────────────────────────────────────┐
  │  ⏮   ⏸   ⏭      1.25×          ✕   │
  └──────────────────────────────────────┘
  ```
- The unit being read gets a highlight (subtle background using the theme accent, works in light and dark) and is
  scrolled into view if off screen (smooth, only when needed — don't fight the user's own scrolling: if they scrolled
  in the last 3 s, don't auto-scroll).
- Tapping a paragraph while the bar is open jumps the audio there.
- Units play one after another with no gap; the next file is preloaded while the current plays.
- Leaving the lesson (route change, opening another lesson) stops playback. Speed is remembered (`S.audioRate`).
- Playback uses two `<audio>` elements (current + preloaded next); a short gap between paragraphs is fine.
- Media Session API (lock-screen controls): nice-to-have, not a requirement — the listener is looking at the screen.
- Tapping a glossary term, link or button inside the lesson keeps its own behaviour; only taps on plain text jump.
- If a file fails to load (offline, not saved): skip to the next unit and show a one-line note "Some parts aren't
  saved for offline."

### Offline
- `sw.js`: `audio/` goes to the DATA cache (cache-first, kept across versions), like `post/` and `fh/`.
- `offline.js`: a "Lesson audio" pack (all hashes in the manifest, ~10 MB, counted per file like the flop packs) in
  the Play offline list. Content-hash names mean a re-recorded paragraph is a new file; the pack's Delete removes the
  files the current manifest lists, and on Download/Finish also removes cached `audio/lessons/*.mp3` that the manifest
  no longer lists.
- `audio/lessons/index.json` handled network-first like `fh/index.json`.

### Keeping audio and text in sync (user's decision: hide Listen, and open a high-priority issue)
- New e2e test `tests/e2e/lesson-audio.test.js`:
  - Lists lessons whose units don't match the manifest ("stale"). Stale lessons do **not** fail the test; they are
    written to `lesson-audio-stale.json` and printed as a GitHub `::warning::` (visible on the pull request).
  - Fails on real breakage: Listen missing on a lesson that matches, playback doesn't start, highlight doesn't move on
    "next", close doesn't stop audio, page errors, Listen shown on a stale lesson.
- `.github/workflows/e2e.yml`, live-site run after each deploy: a step reads `lesson-audio-stale.json` and, with `gh`
  (job gets `issues: write`):
  - stale lessons → opens an issue "Lesson audio is out of date" labelled `priority-high` (label already exists),
    listing the lessons and the fix command (`py scripts/lesson_audio.py --only <id>`); if that issue is already open,
    updates its body instead of opening another;
  - nothing stale → closes that issue with a comment, if open.
- An empty manifest (before the first recording) counts every lesson as stale → the issue opens. Expected until the
  first full recording lands.

## Constraints
- Single-file app (`app/build.py` concatenates `app/src/*`); keep new code in `learn.js` / a new `app/src/listen.js`.
- English UI copy in the app's plain style (no jargon).
- TTS needs the user's Google Cloud (Vertex) credentials, so the generator runs locally, not in CI.

## Calls made by Claude (not discussed with the user)
- Hash in JS (cyrb53) rather than SHA-256, to avoid a second implementation and secure-context issues.
- Pronunciation table built from an audit of all lessons first; one lesson recorded first for the user to approve.
- Lock-screen controls optional; short gap between paragraphs acceptable.
- PRs show a warning only; the issue is opened from the live-site run after deploy.

## Left to the builder
- Exact voice name (match the video narration if discoverable).
- Exact highlight style, bar styling, icons (follow existing `.ghost`/`.iconbtn` styles).
- Whether example captions need extra selectors in `sayUnits`, after looking at the rendered DOM of each lesson.
