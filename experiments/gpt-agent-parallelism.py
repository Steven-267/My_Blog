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
