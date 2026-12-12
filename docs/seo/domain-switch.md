# Moving RangeLab to rlpoker.org

Today the site is `https://razhadas.github.io/rangelab/` (GitHub Pages, repo `RazHadas/rangelab`, deployed by
`.github/workflows/pages.yml` with "Source: GitHub Actions"). The address lives in **one constant**:
`SITE_URL` in `app/build_seo.py`. Canonicals, Open Graph, JSON-LD, `sitemap.xml`, `robots.txt`, `llms.txt`, the topic
pages, the video pages (rewritten on build) and the app's own `<head>` (`{{SITE_URL}}` in `app/src/shell.html`) all
come from it.

Why it matters: `robots.txt` and `llms.txt` only count at the **root of a host**. On `razhadas.github.io/rangelab/`
crawlers look for `razhadas.github.io/robots.txt`, not ours, so they start working only on the custom domain.

## 1. Buy the domain (owner)

Buy `rlpoker.org` at any registrar (Cloudflare Registrar sells at cost). Nothing else in this repo needs money.

## 2. DNS (at the registrar or Cloudflare DNS)

Apex `rlpoker.org`:

| Type | Name | Value |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| AAAA | @ | 2606:50c0:8000::153 |
| AAAA | @ | 2606:50c0:8001::153 |
| AAAA | @ | 2606:50c0:8002::153 |
| AAAA | @ | 2606:50c0:8003::153 |
| CNAME | www | razhadas.github.io |

On Cloudflare: set these records to **DNS only (grey cloud)** until GitHub has issued the HTTPS certificate; you can
turn the proxy on later (then use SSL mode "Full", not "Flexible"). Optional but recommended: verify the domain for
your account in GitHub (Settings → Pages → Add a verified domain → TXT record `_github-pages-challenge-razhadas`), which
stops anyone else from claiming it.

## 3. Tell GitHub Pages

```bash
gh api -X PUT repos/RazHadas/rangelab/pages -f cname=rlpoker.org
# wait until the certificate exists (a few minutes to an hour), then:
gh api -X PUT repos/RazHadas/rangelab/pages -F https_enforced=true
gh api repos/RazHadas/rangelab/pages   # check: "cname": "rlpoker.org", "https_enforced": true, status "built"
```

(Or Settings → Pages → Custom domain → `rlpoker.org` → Save, then tick **Enforce HTTPS**.) With the Actions deploy no
`CNAME` file is needed. GitHub then redirects `razhadas.github.io/rangelab/*` to `rlpoker.org/*` with 301s, so old
links and the YouTube/itch links keep working.

## 4. Flip the constant and rebuild

```bash
# app/build_seo.py
SITE_URL = os.environ.get("RANGELAB_SITE_URL", "https://rlpoker.org").rstrip("/")
# and add the old address to OLD_BASES if it is not there yet (it is: "https://razhadas.github.io/rangelab/")
py -3 app/build.py          # with the local video content folder present, so app/videos/ and sitemap.xml are rewritten too
git grep -n "razhadas.github.io/rangelab" -- app ':!app/build_seo.py'   # should print nothing
```

Also update the hard-coded live URLs outside the build: `README.md`, `tests/e2e/README.md` and the live-site step of
`.github/workflows/e2e.yml` (`https://razhadas.github.io/rangelab/index.html` → `https://rlpoker.org/index.html`),
the YouTube channel/video descriptions, the itch.io page, the GitHub repo "Website" field
(`gh repo edit RazHadas/rangelab --homepage https://rlpoker.org`).

## 5. Manifest, service worker, installed apps

- `app/manifest.webmanifest` uses relative `start_url: "./index.html#train"` and `scope: "./"`: correct on the new
  host, no change needed.
- The service worker is per origin. People who installed the PWA from `razhadas.github.io` keep that install; it is
  redirected to the new domain when online, but its offline cache, progress (localStorage) and saved flops stay on the
  old origin and cannot be moved automatically. Say so in a short note (e.g. on the Progress tab or the next video):
  "RangeLab moved to rlpoker.org: open it there and Add to Home Screen again".
- No code change needed in `app/sw.js`: it uses relative paths and only treats `./` and `./index.html` as the app shell.

## 6. Search engines

1. **Google Search Console**: add a *Domain property* `rlpoker.org` (DNS TXT verification), submit
   `https://rlpoker.org/sitemap.xml`. Keep the old property (`https://razhadas.github.io/rangelab/`, already verified via
   the meta tag in `app/src/analytics_head.html`).
   *Change of Address* only works between domain-level properties, so it can't be used from a `github.io/rangelab`
   URL-prefix property; the 301 redirects plus the new canonicals do the job. Use URL Inspection → Request indexing on
   the home page and the main topic pages.
2. **Bing Webmaster Tools**: import from Google Search Console (or verify with DNS), submit the sitemap. Bing's Site
   Move tool also needs a verified old *domain*; rely on the 301s.
3. **IndexNow** (optional, Bing/Yandex): add a key file and ping after deploys.
4. Google Analytics: add `rlpoker.org` to the GA4 web stream's domain list if cross-domain is configured (the tag itself
   is the same).

## 7. Check after the switch

```bash
curl -sI https://razhadas.github.io/rangelab/pot-odds-chart/ | grep -i "^location"   # → https://rlpoker.org/pot-odds-chart/
curl -s https://rlpoker.org/robots.txt | tail -1                                     # Sitemap: https://rlpoker.org/sitemap.xml
curl -s https://rlpoker.org/ | grep -o '<link rel="canonical"[^>]*>'
curl -s https://rlpoker.org/llms.txt | head -3
```
