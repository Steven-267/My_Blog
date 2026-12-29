---
slug: "deepseek-reasoning-budget"
title: "DeepSeek V4-Pro has three reasoning levels. Where does scheduling get stuck?"
description: "Change search budgets and shift order separately on 1,000 solvable schedules. An independent checker shows why an exhausted search leaves feasibility open."
highlight: "More reasoning budget or a better search order? Among 1,000 scheduling problems, 13 cases push back against the usual heuristic."
---

There are three shifts. Chen and Lin can work the morning, only Chen can work at noon, and Lin and Zhou can work the evening. Each person gets one shift.

Fill the roster from morning to evening and casually put Chen in the first slot. You're stuck on the second. Start with the noon shift instead, give it to Chen, and the morning and evening assignments fall into place. The problem hasn't changed, yet the number of attempts has.

On August 13, 2026, [DeepSeek released the production version of V4-Pro](https://api-docs.deepseek.com/zh-cn/news/news260813/). The announcement described three reasoning settings for V4-Pro and V4-Flash in thinking mode, `low`, `high` and `max`. For a task with several constraints, I want to know **which step benefits from more reasoning room**. Sometimes the solver really does need to try more paths. Sometimes putting the most constrained shift first saves most of the detours.

## A tidy schedule that fails the check

Suppose the model assigns Chen, Chen and Zhou to the morning, noon and evening shifts. Check each row in isolation and every person is eligible for that shift. Look at all three rows together and Chen appears twice while Lin has no shift.

We need a clear acceptance rule. The schedule must have the required number of shifts, every slot must be filled, each person must appear exactly once, and every assignment must come from the corresponding eligibility list. Relax a few availability constraints and several schedules may satisfy all the rules. Comparing the answer word for word with one stored solution would reject other valid schedules.

This is a simplified [assignment problem](https://developers.google.com/optimization/assignment/assignment_example). Set aside working hours, preferences and fairness for now. We'll check only whether the shifts can be filled, so a program can verify whether an attempt produced a valid solution.

## Test the search limit and the order separately

I built a controlled experiment in Python. First, randomly permute nine people and assign one to each of nine shifts. That guarantees a feasible schedule. Then make each additional person eligible for each shift with a probability of 30%. The solver sees only the final eligibility lists. It has no access to the original assignment.

Count one attempt whenever the search places an unused person into a shift. At a dead end, undo the last placement and try the next candidate. Stop as soon as all nine shifts are filled. With a budget of nine, one wrong choice leaves no spare attempt to fix it.

Both experiments use the same tasks. The first fills shifts in their original order. The second sorts them once by increasing number of candidates. This simplifies the [minimum remaining values heuristic](https://inst.eecs.berkeley.edu/~cs188/textbook/csp/ordering.html). A full implementation can recalculate the remaining choices at every step. Here the order stays fixed throughout the search.

Save the whole block as `shifts.py` and run `python3 shifts.py`. **The limits of 9, 48 and 512 attempts were chosen to study backtracking. There is no numerical mapping to the vendor's three settings.** This experiment makes no model API calls and cannot observe how a model reasons internally.

```python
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
```

## Another 191 solutions with the same 48 attempts

Here are my results with Python 3.14.5. Every setting ran on 1,000 tasks. For the last column, I sorted the attempt counts in ascending order and took the 950th value, including tasks that exhausted the budget.

| Shift order | Attempt limit | Valid schedules | Total attempts | P95 attempts |
| --- | ---: | ---: | ---: | ---: |
| Original | 9 | 177 | 9,000 | 9 |
| Original | 48 | 783 | 23,927 | 48 |
| Original | 512 | 992 | 43,029 | 163 |
| Fewest candidates first | 9 | 454 | 9,000 | 9 |
| Fewest candidates first | 48 | 974 | 13,672 | 37 |
| Fewest candidates first | 512 | 1,000 | 15,108 | 37 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/reasoning.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/reasoning.en.svg')" loading="lazy" width="760" height="532" alt="Should we schedule the hardest shifts first or give the search more steps?"/>
  </a>
  <figcaption>Each budget was tested on 1,000 scheduling problems. At a fixed limit of 48 attempts, reordering the shifts solved 191 additional cases.</figcaption>
</figure>

Raising the limit from 48 to 512 solved 209 more cases in the original order. Some tasks clearly benefit from more search. Now compare the two rows with a budget of 48. Reordering the shifts increased the number of valid answers from 783 to 974 and reduced total attempts by 10,255. The count measures placements. Sorting and checking eligibility also take time, so we can't translate those savings directly into runtime or model usage.

The final two rows have the same P95 of 37, yet their successful counts differ by 26. Watching just one percentile can hide the cases that genuinely require more attempts.

## Find the 13 regressions

The last line of the script prints `13 75`. At a limit of 48, the original order solves 13 cases that the new order misses. The first counterexample is task 75. Try `tasks[74]` on its own. The original order succeeds in nine attempts. With the new order, raise the limit to see the solution appear after 79 attempts.

That's why I keep results for individual tasks. The net gain of 191 consists of 204 recoveries and 13 losses. If those 13 losses happen to cluster around a particular kind of shift, that group needs attention regardless of the average.

To test the actual reasoning settings, I'd hold the model version, tasks and output format fixed. Run each level several times with the original order and with the fewest candidates first. Keep the original shift IDs when reordering and restore them before validation. Record parse failures, constraint violations, missing proposals and verified schedules separately. Once input and parsing problems are ruled out, we can investigate which tasks higher reasoning effort recovers.

One final distinction matters. Every task in this experiment contains a known feasible solution. Exhausting the search budget means only that the solver hasn't found it. In a real schedule, suppose two shifts can be covered only by Chen while Chen can work just one. Now we have a concrete conflict to show the user. For hard constraints like these, I'd have the model extract rules and explain conflicts, then leave the final feasibility decision to a solver.
