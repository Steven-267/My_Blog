def block(name, version, size):
    return [(name, version, i) for i in range(size)]

def request(mode, t):
    guide = block("guide", 0, 2048)
    stamp = block("now", t, 1)
    cut = 0
    if mode == "rolling":
        cut = max(0, t - 1)
    if mode == "batch3":
        cut = t // 3 * 3
    history = block("summary", cut, 128) if cut else []
    for j in range(cut, t + 1):
        history.extend(block("result", j, 512))
    if mode == "front":
        return stamp + guide + history
    return guide + history + stamp

def lcp(a, b):
    for i, (x, y) in enumerate(zip(a, b)):
        if x != y:
            return i
    return min(len(a), len(b))

for mode in ["front", "append", "rolling", "batch3"]:
    prev, total, same, peak = [], 0, 0, 0
    for t in range(12):
        cur = request(mode, t)
        total += len(cur)
        same += lcp(prev, cur)
        peak = max(peak, len(cur))
        prev = cur
    print(mode, total, same, total - same, peak)
