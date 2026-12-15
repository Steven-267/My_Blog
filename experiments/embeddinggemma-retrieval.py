from math import sqrt
from random import Random

rnd = Random(1006)

def unit(v):
    length = sqrt(sum(x*x for x in v))
    return [x / length for x in v]

def dot(a, b):
    return sum(x*y for x, y in zip(a, b))

def noise():
    return rnd.gauss(0, 1)

docs, queries = [], []
for _ in range(12):
    topic = [noise() for _ in range(768)]
    for _ in range(8):
        v = [a + (.15 if i < 128 else .33) * noise()
             for i, a in enumerate(topic)]
        docs.append(unit(v))
        queries.append(unit([x + 2.2 * noise() for x in v]))

for d in (128, 256, 512, 768):
    short = [unit(v[:d]) for v in docs]
    direct = found = rerank = 0
    for target, q in enumerate(queries):
        prefix = unit(q[:d])
        scores = [dot(prefix, v) for v in short]
        ids = sorted(range(len(docs)), key=scores.__getitem__, reverse=True)
        candidates = ids[:4]
        best = max(candidates, key=lambda i: dot(q, docs[i]))
        direct += int(ids[0] == target)
        found += int(target in candidates)
        rerank += int(best == target)
    print(d, direct, found, rerank)
