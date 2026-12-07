# Lesson Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Listen button on every lesson that plays a pre-recorded AI voice reading the on-screen text, paragraph by paragraph, with the current paragraph highlighted.

**Architecture:** One in-page module (`app/src/listen.js`) defines the reading units, the spoken-text transform and the hash; the app uses it to play and highlight, and a local Python generator drives the same functions through Playwright to record MP3s via Vertex TTS. A manifest gates the Listen button per lesson; CI opens a `priority-high` issue when lesson text and audio drift apart.

**Tech Stack:** Vanilla JS single-file app (`app/build.py`), Playwright 1.61.1, Python 3 (`py -3` locally), Vertex AI TTS (model picked at runtime like `~/.claude/skills/making-ai-videos/scripts/models.py`), ffmpeg for MP3, GitHub Actions + `gh`.

**Spec:** `docs/superpowers/specs/2026-12-07-lesson-audio-design.md`

## Global Constraints
- Task 1 (proofread) lands, user-approved, before any recording (Task 3 step "record basics" onward).
- Audio files: `app/audio/lessons/<hash>.mp3`, MP3 mono 48 kbps; manifest `app/audio/lessons/index.json` = `{ "voice": "...", "lessons": { "<lessonId>": ["<hash>", ...] } }`.
- Hash: cyrb53 of the spoken text, 16 hex chars, computed only in JS.
- Listen shows only when every unit hash of the lesson matches the manifest list (same order).
- Stale lessons never fail CI; they produce a `::warning::` on PRs and a single `priority-high` issue "Lesson audio is out of date" after deploys, closed automatically when clean.
- First recording run records `basics` only and stops for the user to approve voice and pronunciation.
- UI copy in English, plain words, app style. No audio in the itch.io build.

## Review Focus
1. Flop/hand examples that fill in after an async load: units must be collected after they render, or hashes differ between generator and app → test: `lesson-audio` waits for examples then checks `cbet` matches manifest.
2. Switching lessons or tabs while audio plays → audio stops, no highlight left behind → test in `lesson-audio.test.js` ("route away stops audio").
3. Tapping a glossary term while playing → glossary opens, audio does not jump → test ("term tap keeps position").
4. Offline without the audio pack → failed unit is skipped with the one-line note, no page error → test with `ctx.setOffline(true)`.
5. Dark mode highlight readable → covered by screenshot check in Task 4 (light + dark).

---

### Task 1: Proofread lesson text for unclear poker terms (separate PR, user approves)

**Files:**
- Modify: `app/src/learn.js` (lesson bodies), `app/src/ui.js:167+` (`GLOSSARY`, new terms)
- Test: `tests/e2e/lessons.test.js` (existing), plus new check below

- [ ] **Step 1:** Apply the findings list the user approved (see the review in the conversation / PR body): inline explanations at first use per lesson, new glossary entries linked with `T()`, and the wording fixes.
- [ ] **Step 2:** Add to `tests/e2e/lessons.test.js`: every `button.term[data-t]` in every lesson has a `GLOSSARY` entry (`ok("terms in glossary", missing.length === 0, missing.join())`).
- [ ] **Step 3:** `py -3 app/build.py`, serve `app/`, `node tests/e2e/run.js http://127.0.0.1:8765/index.html --no-fh` → `all passed`.
- [ ] **Step 4:** Commit, PR "Lessons: explain poker terms at first use", user reviews and merges.

### Task 2: Reading units, spoken text and hash (`app/src/listen.js`)

**Files:**
- Create: `app/src/listen.js`; Modify: `app/build.py` (append `src("listen.js")` after `offline.js`)
- Test: `tests/unit/listen.test.js`

**Interfaces — Produces:**
- `sayUnits(container: Element) -> Array<{el: Element, text: string}>` — h3/p/li + example caption lines, screen order; clones and removes `.card, .ex-cards, svg, button:not(.term)` before `textContent`; collapses whitespace; skips empty; sets `el.dataset.say = n`.
- `speakable(text: string) -> string` — pronunciation table from the spec + Task 1 audit (hand names, seats, `bb`, `3-bet`/`4-bet`, `EV`, `%`, `×`, `÷`, `−`, board strings like `K-7-2`, suits ♠♥♦♣ → spades/hearts/diamonds/clubs).
- `hashText(s: string) -> string` — cyrb53, 16 lowercase hex.
- `lessonHashes(container) -> string[]` = `sayUnits(container).map(u => hashText(speakable(u.text)))`.
- Module tail `if (typeof module !== "undefined") module.exports = { speakable, hashText };` (build strips after `if (typeof module`, like `core.js`).

- [ ] **Step 1:** Unit tests: `speakable("AKs")==="Ace King suited"`, `speakable("raise to 2.5bb")==="raise to 2.5 big blinds"`, `speakable("UTG 17%")==="under the gun 17 percent"`, `speakable("3-bet")==="three-bet"`, `speakable("K-7-2")==="King, seven, two"`, `speakable("88: a pair")` keeps "eighty-eight"→ `"pair of eights: a pair"`, `speakable("BB")==="Big Blind"`, `speakable("100bb")==="100 big blinds"`; `hashText("a")` is 16 hex and stable; `hashText("a")!==hashText("b")`.
- [ ] **Step 2:** Run `node tests/unit/listen.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS. Build, run `lessons` e2e → PASS.
- [ ] **Step 5:** Commit.

### Task 3: Generator `scripts/lesson_audio.py` + record `basics`

**Files:** Create `scripts/lesson_audio.py`, `scripts/lesson_units.js` (Node+Playwright helper that serves nothing; takes a base URL, prints JSON `{lessonId: [{hash, spoken}]}` after examples render), `app/audio/lessons/index.json`

**Interfaces — Consumes:** `sayUnits`, `speakable`, `hashText` in the page. **Produces:** manifest format (Global Constraints).

- [ ] **Step 1:** `lesson_units.js`: open `#learn/<id>` for each `LESSONS` entry with a body, wait until no `[data-loading]`/empty example containers remain (2 s max per lesson), output units.
- [ ] **Step 2:** `lesson_audio.py`: build, start `http.server` on a free port, run `lesson_units.js`, for each missing `<hash>.mp3`: TTS (model via `models.py` role `tts`; English voice; style "calm, clear teacher"), transcribe-check (as `gen_vo.py`), retry ≤3, ffmpeg → MP3 mono 48k. Flags: `--only <id>`, `--dry-run`, `--limit-lessons basics` default on first run when manifest is empty. Writes manifest; deletes unreferenced mp3s.
- [ ] **Step 3:** `py -3 scripts/lesson_audio.py --dry-run` → prints units of all lessons, 0 errors.
- [ ] **Step 4:** `py -3 scripts/lesson_audio.py --only basics` → mp3s + manifest entry for `basics`.
- [ ] **Step 5:** Stop. Send the user the basics audio (concatenated preview mp3 in scratchpad) to approve voice and pronunciation. Adjust `speakable`/voice and re-run until approved.
- [ ] **Step 6:** Commit generator + basics audio.

### Task 4: Player UI

**Files:** Modify `app/src/listen.js`, `app/src/shell.html` (bar markup + CSS), `app/src/learn.js` (Listen button under lesson title, call on lesson render), `app/src/ui.js` (route change → `listenStop()`); Test: create `tests/e2e/lesson-audio.test.js`

**Interfaces — Produces:** `listenInit(lessonId, container)` (shows Listen iff hashes match manifest), `listenStop()`, `S.audioRate` (1 | 1.25 | 1.5).

- [ ] **Step 1:** Tests (against local build with the `basics` audio): Listen visible on `basics`, hidden on a lesson not in the manifest; press → `audio.paused===false` within 3 s and `[data-say="0"].saying`; next → `[data-say="1"].saying`; speed button cycles `playbackRate` 1→1.25→1.5→1; tap plain paragraph 3 → `.saying` on 3; tap a `button.term` → glossary dialog open and `.saying` unchanged; `location.hash="#train"` → audio paused, no `.saying`; offline + uncached unit → skipped, note visible, no page errors; stale: edit a unit's text in the page and re-run `listenInit` → Listen hidden.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement: manifest fetched once (`audio/lessons/index.json`, cached promise); two `<audio>` elements (current + preload next); highlight class `.saying` (theme accent background, both themes); auto-scroll `scrollIntoView({block:"nearest", behavior:"smooth"})` unless user scrolled in last 3 s; Media Session if available.
- [ ] **Step 4:** Run → PASS; screenshots 390px light + dark of the bar and a highlighted paragraph, checked by eye.
- [ ] **Step 5:** Commit.

### Task 5: Offline, deploy, itch

**Files:** Modify `app/sw.js` (`audio/` → DATA cache, cache-first; `audio/lessons/index.json` network-first), `app/src/offline.js` (pack `{id:"audio", name:"Lesson audio", kb: <avg>, urls: manifest mp3s, extra: ["audio/lessons/index.json"]}`, on Download remove cached `audio/lessons/*.mp3` not in manifest), `.github/workflows/pages.yml` (`cp -r app/audio site/`), `scripts/itch_build.py` (`skip_dirs` += `"audio"`); Test: `tests/e2e/offline.test.js`

- [ ] **Step 1:** Test: audio pack row present when manifest exists; download (sliced as other packs) → saved; offline reload → `fetch(<saved mp3>)` ok.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run offline + full suite → PASS. Bump `CACHE` to `rangelab-v6`.
- [ ] **Step 5:** Commit.

### Task 6: Stale guard + issue automation

**Files:** Modify `tests/e2e/lesson-audio.test.js` (write `lesson-audio-stale.json` = `[lessonId...]` to cwd; print `::warning::Lesson audio out of date: <ids>` when non-empty), `.github/workflows/e2e.yml` (live job: `permissions: issues: write`; step after tests)

- [ ] **Step 1:** Workflow step (live-site run only), using `gh issue list --label priority-high --search "Lesson audio is out of date in:title" --state open`: stale non-empty → create (title "Lesson audio is out of date", label `priority-high`, body lists lessons + `py -3 scripts/lesson_audio.py --only <id>` per lesson) or `gh issue edit --body`; empty → `gh issue close --comment "All lesson audio matches the text again."`.
- [ ] **Step 2:** Verify locally: edit one sentence in a recorded lesson, run test → warning line + file lists it; Listen hidden on that lesson. Revert.
- [ ] **Step 3:** After merge, `gh workflow run e2e.yml` is local-mode; instead check the first post-deploy run: issue appears listing all unrecorded lessons (expected until Task 7).
- [ ] **Step 4:** Commit.

### Task 7: Record all lessons

- [ ] **Step 1:** `py -3 scripts/lesson_audio.py` → all lessons; transcribe-check failures listed = 0.
- [ ] **Step 2:** Full local suite → `all passed`; lesson-audio reports 0 stale.
- [ ] **Step 3:** Commit audio + manifest, PR, merge; after deploy the issue closes itself.
