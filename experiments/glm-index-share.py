N, K, L = 256, 32, 12

def run(step, focus):
    picks = 0
    overlap = mass = 0
    for layer in range(L):
        score = [1] * (K - 1) + [0] * (N - K + 1)
        score[K - 1 + layer] = focus
        ideal = set(sorted(range(N), key=score.__getitem__, reverse=True)[:K])
        if layer % step == 0:
            saved = ideal
            picks += 1
        overlap += len(saved & ideal) / K
        mass += sum(score[i] for i in saved) / sum(score)
    return picks, overlap / L, mass / L

for step in (1, 2, 4):
    picks, overlap, light = run(step, 1)
    _, _, heavy = run(step, 31)
    print(step, picks, f"{overlap:.2%}", f"{light:.2%}", f"{heavy:.2%}")
