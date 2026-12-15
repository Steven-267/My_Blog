from math import comb

def cdf(k, n, p):
    return sum(comb(n, i) * p**i * (1 - p)**(n - i) for i in range(k + 1))

def invert(k, n, target):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if cdf(k, n, mid) > target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2

def compare(both, losses, wins, neither):
    total = both + losses + wins + neither
    old = (both + losses) / total
    new = (both + wins) / total
    print(f"{old:.1%} -> {new:.1%}", "分歧", wins + losses)
    n = wins + losses
    if not n:
        print("没有分歧，无法估计条件胜率")
        return
    p_value = min(1, 2 * cdf(min(wins, losses), n, 0.5))
    low = 0 if wins == 0 else invert(wins - 1, n, 0.975)
    high = 1 if wins == n else invert(wins, n, 0.025)
    print(f"p={p_value:.4f} 条件胜率={wins/n:.1%} 区间=[{low:.1%}, {high:.1%}]")

compare(80, 0, 4, 16)
compare(64, 16, 20, 0)

import json
from collections import Counter
from urllib.request import urlopen

rev = "40f164d5b8f1d249bf95a6df8b74b577fd8e519d"
base = (f"https://raw.githubusercontent.com/SWE-bench/experiments/{rev}"
        "/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11")

def load(suffix):
    with urlopen(base + suffix + "/per_instance_details.json", timeout=25) as r:
        rows = json.load(r)
    assert len(rows) == 500 and all(type(r["resolved"]) is bool for r in rows.values())
    return {key: row["resolved"] for key, row in rows.items()}

a, b = load(""), load("-high")
assert a.keys() == b.keys()
counts = Counter((a[k], b[k]) for k in a)
cells = [counts[pair] for pair in [(1, 1), (1, 0), (0, 1), (0, 0)]]
print(cells)
compare(*cells)
