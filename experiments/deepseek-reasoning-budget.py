from random import Random
from math import ceil

n = 9
people = set(range(n))
rnd = Random(813)

def instance():
    plan = rnd.sample(range(n), n)
    return [[p for p in range(n) if p == assigned or rnd.random() < .30]
            for assigned in plan]

def solve(slots, budget, fewest):
    order = list(range(n))
    if fewest:
        order.sort(key=lambda i: len(slots[i]))
    steps = 0

    def visit(plan):
        nonlocal steps
        if len(plan) == n:
            return plan
        for p in slots[order[len(plan)]]:
            if steps >= budget:
                return None
            if p in plan:
                continue
            steps += 1
            result = visit(plan + [p])
            if result is not None:
                return result

    chosen = visit([])
    if chosen is None:
        return None, steps
    plan = [None] * n
    for i, p in zip(order, chosen):
        plan[i] = p
    return plan, steps

def valid(slots, plan):
    return (plan is not None and len(plan) == n and set(plan) == people
            and all(p in s for p, s in zip(plan, slots)))

tasks = [instance() for _ in range(1000)]
for fewest in (False, True):
    for budget in (9, 48, 512):
        solved, costs = 0, []
        for slots in tasks:
            plan, steps = solve(slots, budget, fewest)
            assert steps <= budget
            if plan is not None:
                assert valid(slots, plan)
                solved += 1
            costs.append(steps)
        p95 = sorted(costs)[ceil(.95 * len(costs)) - 1]
        print(fewest, budget, solved, sum(costs), p95)

# 找出新顺序反而解不出的题，编号从 1 开始
losses = []
for i, slots in enumerate(tasks, 1):
    a, _ = solve(slots, 48, False)
    b, _ = solve(slots, 48, True)
    if valid(slots, a) and b is None:
        losses.append(i)
print(len(losses), losses[0] if losses else None)
