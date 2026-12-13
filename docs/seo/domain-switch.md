# Hosting: rlpoker.org on Cloudflare

Since 2026-12-13 the site lives at `https://rlpoker.org/`. The address is **one constant**: `SITE_URL` in
`app/build_seo.py` (canonicals, Open Graph, JSON-LD, `sitemap.xml`, `robots.txt`, `llms.txt`, topic and video pages,
the app's `<head>`).

## How it is served

- Cloudflare Worker `rangelab` with static assets only (`wrangler.jsonc`, folder `site/`). Custom domains
  `rlpoker.org` and `www.rlpoker.org` are attached in `wrangler.jsonc`, so DNS is managed by Cloudflare.
- `scripts/cf_build.sh` builds `site/`: the app, the topic pages, videos, audio, fonts and the full-hand data
  (`fh/`, downloaded from the `fullhand-data` release). Cache rules are in `app/_headers`.
- Cloudflare zone settings (dashboard): "Always Use HTTPS" on (http → https 301); Redirect Rule "Redirect from WWW to
  root" (`https://www.*` → `https://${1}`, 301, keeps the query string). Certificate: Universal SSL (Google Trust Services).
- Search: Google Search Console Domain property (TXT record `google-site-verification=...` in DNS) with
  `sitemap.xml` submitted; IndexNow (`scripts/indexnow.py`, key in `app/indexnow-key.txt`) runs after each deploy.
- Limits: 20,000 files and 25 MiB per file (the site is about 3,400 files).

## Deploying

- Automatic: Cloudflare Workers Builds (Worker "rangelab" → Settings → Builds, connected to this repo, branch `main`,
  build `bash scripts/cf_build.sh`, deploy `npx wrangler deploy`). No Cloudflare secrets in GitHub.
  `.github/workflows/cloudflare.yml` only waits for that deploy and pings IndexNow.
- By hand: `bash scripts/cf_build.sh && npx -y wrangler@latest deploy` (after `npx wrangler login`).
- After a deploy, `.github/workflows/e2e.yml` runs the browser tests against `https://rlpoker.org/`.

## The old address

`razhadas.github.io/rangelab/` is still deployed by `.github/workflows/pages.yml`, but only with redirect pages from
`scripts/old_site.py`:

- every old page sends the visitor to the same path on rlpoker.org (meta refresh + script, canonical to the new page,
  `noindex,follow`), so search engines move the ranking over;
- on the app page the saved progress (`localStorage "rangelab.v1"`) is carried along in `#move=<base64>`; the inline
  script at the top of `app/src/shell.html` stores it before the app starts (it keeps the longer save if both exist);
- a new `sw.js` removes the old installed app's cache and service worker, so old phone installs reach the redirect.

Players who installed the app on a phone should open it once (it then moves them) and install it again from
rlpoker.org.

## Checks

```bash
curl -sI https://rlpoker.org/ | head -1                                  # 200
curl -s https://rlpoker.org/robots.txt | grep Sitemap                     # https://rlpoker.org/sitemap.xml
curl -s https://razhadas.github.io/rangelab/pot-odds-chart/ | grep refresh  # → https://rlpoker.org/pot-odds-chart/
```
