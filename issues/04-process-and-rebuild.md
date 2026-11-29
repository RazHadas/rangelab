# Process solver results and rebuild the app
Labels: solver, app

## Steps
- [ ] `cd solver && python process.py` → writes `app/src/post_data.js`
- [ ] Check the printed size (should be a few MB at most; the page limit for hosting is 16MB)
- [ ] `python app/build.py`
- [ ] Commit `app/src/post_data.js` and `app/index.html` (not the raw `results/`)

## If the file is too big
Round frequencies to steps of 5%, or store only hands that are in each range with non-zero weight.
