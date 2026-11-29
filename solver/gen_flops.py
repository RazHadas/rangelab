"""Lists all 1,755 strategically distinct flops (suit-isomorphic boards) with their weights,
and writes an evenly spread subset for batch solving.
Usage: python gen_flops.py [count]     (default 200)
Writes flops_all.txt ("board weight" per line) and flops_<count>.txt (one board per line)."""
import os, sys
from itertools import combinations, permutations

here = os.path.dirname(os.path.abspath(__file__))
RANKS = "AKQJT98765432"   # high to low
SUITS = "shdc"


def canonical(cards):
    """Smallest form of a board over all 24 suit relabelings: cards sorted high to low, suits s < h < d < c."""
    best = None
    for perm in permutations(range(4)):
        form = tuple(sorted((RANKS.index(r), perm[SUITS.index(s)]) for r, s in cards))
        if best is None or form < best:
            best = form
    return best


def name(form):
    return ",".join(RANKS[r] + SUITS[s] for r, s in form)


def all_flops():
    """[(board, number of the 22,100 real flops it stands for)], ordered by ranks, then suits."""
    deck = [(r, s) for r in RANKS for s in SUITS]
    count = {}
    for c in combinations(deck, 3):
        k = canonical(c)
        count[k] = count.get(k, 0) + 1
    order = sorted(count, key=lambda f: ([r for r, _ in f], [s for _, s in f]))
    return [(name(k), count[k]) for k in order]


if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 200
    flops = all_flops()
    assert len(flops) == 1755 and sum(w for _, w in flops) == 22100
    with open(os.path.join(here, "flops_all.txt"), "w", newline="\n") as f:
        f.writelines(f"{b} {w}\n" for b, w in flops)
    subset = [flops[int(j * len(flops) / n)][0] for j in range(n)]
    with open(os.path.join(here, f"flops_{n}.txt"), "w", newline="\n") as f:
        f.writelines(b + "\n" for b in subset)
    print(len(flops), "flops ->", f"flops_all.txt, flops_{n}.txt")
