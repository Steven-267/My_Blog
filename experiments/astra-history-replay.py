log = [
    ('甲-时间', '定', '09:00'), ('甲-格式', '定', 'PDF'),
    ('乙-时间', '定', '18:00'), ('甲-时间', '定', '10:00'),
    ('甲-时间', '提', '11:00'), ('甲-格式', '提', '网页'),
    ('甲-时间', '提', '12:00'), ('乙-格式', '定', 'CSV'),
    ('甲-时间', '撤', 4),       ('甲-格式', '清', None),
    ('乙-时间', '定', '19:00'), ('甲-时间', '提', '08:00'),
    ('甲-时间', '提', '08:30'), ('乙-时间', '撤', 11),
    ('甲-格式', '提', '邮件'),  ('乙-格式', '定', 'JSON')
]
keys = ['甲-时间', '甲-格式', '乙-时间', '乙-格式']
expected = {4: [4, 2, 3, 0], 8: [4, 2, 3, 8],
            12: [1, 10, 11, 8], 16: [1, 10, 3, 16]}

def resolve(events, key):
    revoked = set()
    for i, (k, action, value) in reversed(events):
        if k != key:
            continue
        if action == '撤':
            revoked.add(value)
        elif action in ('定', '清') and i not in revoked:
            return i
    return 0

def answer(t, key, mode):
    history = list(enumerate(log[:t], 1))
    if mode == '最近4条':
        return resolve(history[-4:], key)
    hits = [e for e in history if e[1][0] == key]
    if mode == '只查定清':
        hits = [e for e in hits if e[1][1] in ("定", "清")][-1:]
    if mode == '按键取2':
        hits = hits[-2:]
    if mode == '按键取4':
        hits = hits[-4:]
    return resolve(hits, key)

for mode in ('最近4条', '只查定清', '按键取2', '按键取4', '按键回放'):
    ok = missed = wrong = 0
    for t, ids in expected.items():
        for key, target in zip(keys, ids):
            got = answer(t, key, mode)
            if got == target:
                ok += 1
            elif got == 0:
                missed += 1
            else:
                wrong += 1
    print(mode, ok, missed, wrong, answer(16, '甲-时间', mode))
