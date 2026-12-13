#!/usr/bin/env bash
# Cloudflare Pages build (Workers & Pages project "rangelab", build output directory: site).
# Makes the same site as .github/workflows/pages.yml: builds app/, collects the files into site/ and adds the
# full-hand data from the public fullhand-data release.
set -euo pipefail
PY() { if command -v python3 >/dev/null && python3 -c "" 2>/dev/null; then python3 "$@"; else py -3 "$@"; fi; }
PY app/build.py
rm -rf site && mkdir site
cp app/index.html app/sw.js app/manifest.webmanifest app/icon-*.png app/og-image.jpg app/sitemap.xml site/
cp -r app/videos site/
for f in $(PY app/build_seo.py --list); do cp -r "app/$f" site/; done
cp -r app/fonts site/
[ -d app/post ] && cp -r app/post site/ || true
cp -r app/privacy site/
PY -c "import sys;p=\"site/privacy/index.html\";h=open(p,encoding=\"utf-8\").read().replace(\"<!--ANALYTICS-->\",open(\"app/src/analytics_head.html\",encoding=\"utf-8\").read());open(p,\"w\",encoding=\"utf-8\").write(h)"
cp -r app/river site/
[ -d app/audio ] && cp -r app/audio site/ || true
[ -f app/_headers ] && cp app/_headers site/ || true
cp app/indexnow-key.txt site/   # IndexNow key (public by design), see scripts/indexnow.py
if [ -s /tmp/fullhand-data.tar ] || curl -sSfL -o /tmp/fullhand-data.tar https://github.com/RazHadas/rangelab/releases/download/fullhand-data/fullhand-data.tar; then
  mkdir -p site/fh && tar -xf /tmp/fullhand-data.tar -C site/fh
  PY -c "import json,glob,os; ix=[{'s':p.split(os.sep)[-2],'b':os.path.basename(p)[:-8]} for p in sorted(glob.glob('site/fh/*/*.json.gz'))]; json.dump(ix,open('site/fh/index.json','w'),separators=(',',':')); print(len(ix),'full-hand flops')"
else echo "no fullhand-data release; full-hand mode stays hidden"; fi
echo "site files: $(find site -type f | wc -l)"
