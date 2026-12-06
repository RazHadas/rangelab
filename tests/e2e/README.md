# Browser tests

Headless Playwright tests that drive the real page: every drill and tab at phone and desktop sizes, every
postflop spot, the drill picker, the 20-hand suggestion, the 3-bet / 4-bet drills, the rake option,
borderline short-stack hands, all lessons, full hands, and saving flops for offline play.

```bash
npm i -D playwright@1.61.1 && npx playwright install chromium   # once
python app/build.py && (cd app && python -m http.server 8765 &)
node tests/e2e/run.js http://127.0.0.1:8765/index.html --no-fh     # a local build has no full-hand data
node tests/e2e/run.js https://razhadas.github.io/rangelab/index.html # everything, against the live site
```

CI: `.github/workflows/e2e.yml` runs the local suite on every pull request that touches `app/` or
`tests/`, and the full suite against the live site after every Pages deploy.
