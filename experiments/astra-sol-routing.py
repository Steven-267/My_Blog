# 风险，两个都过，只有 Sol 过，只有 Astra 过，两个都没过
groups = [(0, 36, 3, 1, 0),
          (1, 27, 1, 2, 0),
          (2, 11, 2, 5, 2),
          (3, 0, 0, 8, 2)]
rows = []
for risk, *counts in groups:
    for count, (sol, astra) in zip(counts, [(1, 1), (1, 0), (0, 1), (0, 0)]):
        rows.extend([(risk, sol, astra)] * count)

def price(rate_in, rate_out, inputs=2000, outputs=600):
    return (inputs * rate_in + outputs * rate_out) / 1_000_000

s, a = price(2, 10), price(8, 40)
n = len(rows)
sol_pass = sum(sol for _, sol, _ in rows)
for threshold in (4, 3, 2, 1, 0):
    retry = [(x, y) for risk, x, y in rows if risk >= threshold]
    wins = retry.count((0, 1))
    losses = retry.count((1, 0))
    passed = sol_pass + wins - losses
    cost = n * s + len(retry) * a
    print(threshold, len(retry), wins, losses, passed, f"{cost:.2f}")

print("直接用 Astra", sum(y for _, _, y in rows), f"{n * a:.2f}")
