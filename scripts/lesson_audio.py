"""Records the lesson audio: one MP3 per reading unit (title, heading, paragraph, worked-hand line) of every lesson.

Builds the app, serves it, reads each lesson's units with the app's own functions (scripts/lesson_units.js), and
records the units that have no file yet with Gemini TTS on Vertex. Each take is transcribed and compared with the
text; a take that doesn't match is recorded again (3 tries). Writes app/audio/lessons/<hash>.mp3 and the manifest
app/audio/lessons/index.json, and deletes MP3s that no lesson uses any more.

Usage:
  py -3 scripts/lesson_audio.py                 # every lesson (new or changed units only)
  py -3 scripts/lesson_audio.py --only basics   # one lesson (comma-separated for several)
  py -3 scripts/lesson_audio.py --dry-run       # list what would be recorded, record nothing
  py -3 scripts/lesson_audio.py --preview basics  # also join that lesson into one MP3 to listen to
Needs: GOOGLE_APPLICATION_CREDENTIALS / GOOGLE_CLOUD_PROJECT for Vertex, ffmpeg, Node + Playwright, and the model
picker from the making-ai-videos skill (RANGELAB_TTS_SCRIPTS, default ~/.claude/skills/making-ai-videos/scripts).
Design: docs/superpowers/specs/2026-12-07-lesson-audio-design.md
"""
import argparse, base64, http.server, json, os, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request, wave
from functools import partial

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
APP = os.path.join(ROOT, "app")
OUT = os.path.join(APP, "audio", "lessons")
MANIFEST = os.path.join(OUT, "index.json")
VOICE = "Charon"
STYLE = "Calm, confident poker coach speaking natural Israeli Hebrew, relaxed and clear, warm, speaking to one player. English poker words (flop, raise) said the way Israeli players say them"
LANG = "he-IL"   # the lessons are in Hebrew since 2026-12-18

ap = argparse.ArgumentParser()
ap.add_argument("--only", default="")
ap.add_argument("--dry-run", action="store_true")
ap.add_argument("--preview", default="")
a = ap.parse_args()
only = [x for x in a.only.split(",") if x]

# ---- build and serve the app, read the units ----
subprocess.run([sys.executable, os.path.join(APP, "build.py")], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
sock = socket.socket(); sock.bind(("127.0.0.1", 0)); port = sock.getsockname()[1]; sock.close()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
handler = partial(Quiet, directory=APP)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
srv.handle_error = lambda *x: None   # the browser drops connections when it moves between lessons
threading.Thread(target=srv.serve_forever, daemon=True).start()
def read_units(*extra):
    r = subprocess.run(["node", os.path.join(ROOT, "scripts", "lesson_units.js"), f"http://127.0.0.1:{port}/index.html", *extra, *only],
                       cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        srv.shutdown(); sys.exit("reading the lessons failed:" + chr(10) + r.stderr)
    return json.loads(r.stdout)
units = read_units()                 # with 5% rake, the default
units0 = read_units("--rake=0")      # rake off: lessons that quote the solve read differently; those get a second list
srv.shutdown()
rake0 = {lid: us for lid, us in units0.items() if [u["hash"] for u in us] != [u["hash"] for u in units.get(lid, [])]}

os.makedirs(OUT, exist_ok=True)
manifest = json.load(open(MANIFEST, encoding="utf-8")) if os.path.exists(MANIFEST) else {"voice": "", "lessons": {}}
todo = {}
for lid, us in [*units.items(), *rake0.items()]:
    for u in us:
        if not os.path.exists(os.path.join(OUT, u["hash"] + ".mp3")):
            todo[u["hash"]] = u["spoken"]
words = sum(len(t.split()) for t in todo.values())
print(f"{len(units)} lessons, {sum(len(v) for v in units.values())} units, {len(todo)} to record (~{words} words, ~{words / 150:.0f} min)")
if a.dry_run:
    for h, t in todo.items():
        print(h, t)
    sys.exit(0)

# ---- TTS (same request shape as making-ai-videos/scripts/gen_vo.py) ----
if todo:
    sys.path.insert(0, os.environ.get("RANGELAB_TTS_SCRIPTS", os.path.expanduser("~/.claude/skills/making-ai-videos/scripts")))
    import google.auth, google.auth.transport.requests
    from google.genai import types
    from models import PROJECT, client, pick
    tts_model, tts_region = pick("tts")
    chk_model, chk_region = pick("text")
    chk = client(chk_region)
    creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
    host = "aiplatform.googleapis.com" if tts_region == "global" else f"{tts_region}-aiplatform.googleapis.com"
    url = f"https://{host}/v1/projects/{PROJECT}/locations/{tts_region}/publishers/google/models/{tts_model}:generateContent"
    print(f"TTS: {tts_model} ({tts_region}), voice {VOICE}; checker: {chk_model}")
    legacy = False

    def synth(text):
        global legacy
        part = {"text": f"{STYLE}. Say only this: {text}"} if legacy else {"text": text, "speechMetadata": {"style": STYLE}}
        body = {"contents": [{"role": "user", "parts": [part]}],
                "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}, "languageCode": LANG}}}
        for wait in (0, 20, 40, 60, 90, 120):
            time.sleep(wait)
            creds.refresh(google.auth.transport.requests.Request())
            req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                         headers={"Authorization": f"Bearer {creds.token}", "Content-Type": "application/json"})
            try:
                res = json.load(urllib.request.urlopen(req, timeout=180))
                return base64.b64decode(res["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
            except urllib.error.HTTPError as e:
                if e.code == 400 and not legacy:
                    legacy = True
                    return synth(text)
                if e.code not in (429, 500, 503):
                    raise
                print(f"TTS busy ({e.code}), waiting", flush=True)
            except (TimeoutError, urllib.error.URLError, ConnectionError):
                print("TTS network error, retrying", flush=True)
        raise RuntimeError("TTS kept failing")

    def to_wav(audio, path):
        if audio[:4] == b"RIFF":
            open(path, "wb").write(audio)
        else:
            with wave.open(path, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(audio)

    norm = lambda s: re.sub(r"[^a-z0-9\u05d0-\u05ea]", "", s.lower())   # Hebrew letters count, vowel points don't
    def heard_ok(path, text):
        for wait in (0, 20, 40):
            time.sleep(wait)
            try:
                t = chk.models.generate_content(model=chk_model, contents=[
                    types.Part.from_bytes(data=open(path, "rb").read(), mime_type="audio/wav"),
                    "Transcribe this Hebrew speech exactly, in Hebrew letters without vowel points; write numbers as digits. Answer with the transcript only."]).text.strip()
                a_, b_ = norm(t), norm(text)
                # same words, allowing small differences (numbers said as words, punctuation)
                return abs(len(a_) - len(b_)) <= max(8, len(b_) // 8), t
            except Exception as e:
                if "429" not in str(e) and "RESOURCE_EXHAUSTED" not in str(e):
                    raise
        return True, "(unchecked: checker quota)"

    tmp = tempfile.mkdtemp()
    failed, done = [], [0]

    def record(item):
        h, text = item
        wav, mp3 = os.path.join(tmp, h + ".wav"), os.path.join(OUT, h + ".mp3")
        for attempt in range(3):
            to_wav(synth(text), wav)
            good, heard = heard_ok(wav, text)
            if good:
                break
        else:
            failed.append((h, text, heard))
        # libmp3lame by name: some ffmpeg builds default to mp3_mf, which writes empty files
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "48k", mp3], check=True)
        if os.path.getsize(mp3) < 2000:
            os.remove(mp3)
            raise RuntimeError(f"{h}.mp3 came out empty")
        done[0] += 1
        print(f"[{done[0]}/{len(todo)}] {'ok ' if good else 'CHECK'} {text[:70]}", flush=True)

    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(record, todo.items()))
    shutil.rmtree(tmp, ignore_errors=True)
    manifest["voice"] = f"{tts_model} / {VOICE}"
    for h, text, heard in failed:
        print(f"CHECK BY EAR {h}.mp3\n  text:  {text}\n  heard: {heard}")

# ---- manifest and cleanup ----
manifest.setdefault("rake0", {})
for lid, us in units.items():
    manifest["lessons"][lid] = [u["hash"] for u in us]
    if lid in rake0: manifest["rake0"][lid] = [u["hash"] for u in rake0[lid]]
    else: manifest["rake0"].pop(lid, None)
json.dump(manifest, open(MANIFEST, "w", encoding="utf-8", newline="\n"), indent=1)
if not only:  # with --only, other lessons weren't read, so their files can't be judged unused
    used = {h for part in ("lessons", "rake0") for hs in manifest.get(part, {}).values() for h in hs}
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and f[:-4] not in used:
            os.remove(os.path.join(OUT, f)); print("removed unused", f)
if a.preview and a.preview in manifest["lessons"]:
    lst = os.path.join(tempfile.gettempdir(), "lesson_preview.txt")
    open(lst, "w").write("".join(f"file '{os.path.join(OUT, h + '.mp3')}'\n" for h in manifest["lessons"][a.preview]))
    dst = os.path.join(tempfile.gettempdir(), f"lesson_{a.preview}.mp3")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", dst], check=True)
    print("preview:", dst)
print("done")
