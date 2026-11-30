# Push/fold Nash

`compute.js` rebuilds `app/src/nash_data.js`: the heads-up push/fold equilibrium for the Small Blind against
the Big Blind (no antes, no rake) at 5, 8, 10, 12, 15 and 20bb, and for every hand the EV of the aggressive
play minus folding.

1. **Equity table:** every hand class against every other, with card removal (each pair of non-overlapping
   combos counts once), boards sampled with a fixed random seed.
2. **Fictitious play:** each side best-responds to the other's average strategy, 3,000 rounds per stack.

```bash
node nash/compute.js 20000 > nash/out.js            # ~20,000 boards per class pair; minutes on one core
node nash/compare.js nash/out.js app/src/nash_data.js
```

The **Push/fold Nash check** workflow (`.github/workflows/nash.yml`) runs both in the cloud whenever this
folder changes. The original scripts were lost when the project was first downloaded; these were rewritten
from the method notes and checked against the stored data: all-in decisions all agree, call decisions agree except one borderline hand
(Q8s at 12bb). See the workflow log for the latest comparison.
