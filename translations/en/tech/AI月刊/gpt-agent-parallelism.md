---
slug: gpt-agent-parallelism
title: "When can two agents finish faster than four?"
description: "Schedule 32 units of work in five different ways. A small Python simulation shows how slow branches, tool limits and dependencies change the time to a finished answer."
highlight: "The same four tasks take 13 or 37 time units, depending on which ones have to wait for the others."
---

To compare public documentation from four shipping companies, I would ask four people to look up one company each. To investigate a delayed shipment, I would first match the waybill to a parcel, trace the stops it passed through and finally locate the delay. Both jobs fit on a four-item checklist. The amount of work that can start immediately is very different.

On July 9, 2026, OpenAI introduced `ultra` in its [GPT-5.6 release post](https://openai.com/index/gpt-5-6/). At launch the mode coordinated four agents in parallel by default, at a higher token cost. The post also compared scores and elapsed time at different levels of parallelism on benchmarks such as BrowseComp.

For everyday work I want to spot the branches that will have to wait for somebody else. Once a user clicks the button, the clock runs until the report is usable. Finishing a subtask ten seconds earlier might save the user zero seconds.

## Two costs of parallel work

Simplify the schedule until we can draw it on paper. Each case has four tasks totaling 32 time units. An agent works on one task at a time. Once a task starts, nobody can split off a piece. All prerequisites must finish before the task can begin.

I added two assumptions to expose the costs.

- One agent working sequentially pays no coordination overhead. With multiple agents, splitting the job takes one unit and the final review takes one unit per assigned agent, in sequence.
- Each task holds a slot on an external tool from start to finish. If the tool allows two concurrent calls, assigning four agents still permits only two active tasks.

The second assumption deliberately models an extreme case. A brief tool call followed by independent analysis would occupy the slot for less time, so this model would overestimate waiting. A limit on calls per minute would require a different model as well.

## Advance the clock only when a task finishes

Save the following as `agents.py` and run it with Python 3. Each task is a pair containing its duration and a list of prerequisite task IDs, numbered from zero. For example, `(8, [1, 2])` means eight units of work after tasks 1 and 2 finish.

```python
def makespan(jobs, workers, limit=4):
    pending = set(range(len(jobs)))
    running, done = {}, set()
    t = 0
    while len(done) < len(jobs):
        for i in sorted(pending):
            if len(running) == min(workers, limit):
                break
            duration, depends = jobs[i]
            if done.issuperset(depends):
                running[i] = t + duration
                pending.remove(i)
        if not running:
            raise ValueError("unresolved dependency")
        t = min(running.values())
        for i in list(running):
            if running[i] == t:
                done.add(i)
                del running[i]
    return t + (1 + workers if workers > 1 else 0)

even = [(8, [])] * 4
skew = [(26, []), (2, []), (2, []), (2, [])]
chain = [(8, []), (8, [0]), (8, [1]), (8, [2])]
fork = [(8, []), (8, [0]), (8, [0]), (8, [1, 2])]

for name, jobs, limit in [
    ("even", even, 4), ("skew", skew, 4), ("cap2", even, 2),
    ("fork", fork, 4), ("chain", chain, 4)
]:
    print(name, *(makespan(jobs, w, limit) for w in (1, 2, 4)))
```

The scheduler fills open slots with ready tasks in ID order. It jumps to the next completion time and removes all tasks ending at that instant. The results reflect those scheduling rules. The script makes no network requests or model calls, and the time units are hypothetical.

| Workload | 1 agent | 2 agents | 4 agents |
| --- | ---: | ---: | ---: |
| Four equal, independent tasks | 32 | 19 | 13 |
| One task takes 26, the others 2 each | 32 | 29 | 31 |
| Four equal tasks, two tool slots | 32 | 19 | 21 |
| Locate, investigate in parallel, reconcile | 32 | 27 | 29 |
| Four tasks in a chain | 32 | 35 | 37 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/agents.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/agents.en.svg')" loading="lazy" width="760" height="521" alt="Completion time across five workloads with one, two or four agents"/>
  </a>
  <figcaption>Each row holds the workload fixed and varies the number of agents. The times include coordination. Shorter is better.</figcaption>
</figure>

Look at the second row. With two agents, one works for 26 units and the other finishes all three small jobs in six. With two extra agents those small jobs finish in two units, but the large task still takes 26. All four saved units fall inside time the team would have spent waiting anyway. The two extra reviews now cost more.

Task order matters here. The scheduler assigns tasks by ID and the large task happens to come first. Move the 26 in `skew` to the end. With two agents, two small tasks now take both slots. The large task waits until time 2 to start, pushing delivery from 29 to 31 without changing the work or team size.

## Find the path every schedule has to respect

The fourth row has a small dependency graph.

```text
                   Check shipment history
                 ↗                        ↘
Locate parcel                                Reconcile evidence
                 ↘                        ↗
                   Check station notices
```

Either path contains three steps of eight units each. The middle steps can overlap, yet the work still takes at least 24 units. Two agents already reach that bound. Four agents also need 24. Add coordination and the totals become 27 and 29.

The longest dependency path is the critical path. Divide the total work by the effective concurrency to get a second lower bound. Taking the larger of the two rules out some optimistic schedules before a run starts. Long indivisible steps, retries and tool queues can all keep actual execution above that bound.

## What would I split first?

[Anthropic’s account of its multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system) also describes why independent research directions lend themselves to parallel work. Having every branch read all the material or exchange frequent interim conclusions can spend the time saved on communication.

For the shipping comparison I’d ask for four fields from each branch. Return the service name, regions covered, promised delivery time and a link to the source. The final review can compare those fields and reopen the sources where they disagree. Four long reports could make the final review the most time-consuming step.

The table only answers a timing question. If the value lies in independent verification, a second agent might catch missing evidence without reducing elapsed time. In a production comparison I’d record completion time, total tokens and the fraction of cases missing evidence separately on the same tasks. Then I could decide whether to spend the next available slot on retrieval or review.
