---
slug: "astra-history-replay"
title: "GPT-6 Astra can search old chats. Which version of a request still counts?"
description: "Replay 16 messages about two briefings at four points in time. A seemingly sensible retrieval filter gives an assistant the wrong time to send a report."
highlight: "Can an assistant tell a suggestion from a decision or a reversal? Pause one conversation at four points and check every field."
---

Imagine asking an assistant to send a daily briefing at nine. You later change the time to ten, discuss eleven and noon, and finally say, “Undo the change to ten. Go back to the original time.”

The next morning, the assistant sends the briefing at ten on the dot. When you ask why, it finds a message where you personally confirmed that time.

The tricky part is that the quotation is genuine. To show that ten is no longer valid, you need a second record. To establish that the current time should be nine, you have to go back even further.

## When conversation history becomes searchable

On September 3, 2026, [OpenAI announced GPT-6 Astra in its release notes](https://help.openai.com/en/articles/6825453-chatgpt-release-notes). The [launch post](https://openai.com/index/gpt-6-astra/) describes an experimental feature for long tasks. An assistant can carry notes across context windows and look up messages and tool outputs from earlier windows. A detail missing from a summary may still be available in the original exchange. This experiment applies to specific clients. An application using the model can only search the history it has retained.

[My earlier post on agent memory](./agent-memory-design.html) looked at context limits. Here's the next question. If every message survives and the search terms are exactly right, can the assistant still get the answer wrong?

[LongMemEval](https://arxiv.org/abs/2410.10813) evaluates temporal reasoning, knowledge updates and knowing when to abstain separately. Borrowing that idea, I split the problem in two. Did retrieval bring back the essential records? And which of those records still applied at the time of the question?

## Undoing a change and clearing a setting

I set up two briefings, A and B. Each has a send time and an attachment format. I manually classified each message as one of four operations.

| Operation | Example | Meaning in this experiment |
| --- | --- | --- |
| Confirm | “Make it ten. That's final.” | The new value takes effect. Keep the earlier records. |
| Suggest | “Would eleven work better?” | Discussion only. |
| Revoke | “Undo the change in message 4.” | Invalidate that change and restore the previous valid version. |
| Clear | “Remove the attachment format preference.” | Explicitly clear the field. Don't fall back to PDF. |

The last row deserves attention. “We never discussed a format” and “We decided to stop specifying a format” can look identical in an empty input box. In the first case there's no evidence. In the second there's an explicit decision. If an assistant tends to reuse old settings, the difference affects the next briefing.

Each operation has a message ID. Answers are IDs too. For briefing A's send time, `1` means that message 1 establishes nine o'clock. A `0` means there's no reliable record. If the user explicitly cleared a field, the correct answer is the ID of the message that cleared it.

## Pause the conversation at four points

The complete log contains 16 messages. After messages 4, 8, 12 and 16, I ask about all four fields, for 16 questions in total. I write down the expected IDs in `expected` by hand, then compare several retrieval strategies. Each query can see only what has happened so far. A later decision must never leak into an earlier answer.

The first strategy keeps the last four messages across the entire conversation. The second filters by briefing and field and keeps only the latest confirmation or clear operation. The third and fourth use the same field filter but retain all operation types, taking the two or four latest matches. The last strategy replays the entire history of the field.

Save the following as `history.py` and run `python3 history.py`. The structured log represents intents we've already identified. The script makes no model calls and doesn't attempt to reproduce any vendor's summarization algorithm. Its original labels are in Chinese. The key and operation labels follow the same order as the two briefings and four operations above.

```python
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
```

## Why did filtering for confirmed settings introduce three wrong answers?

“Missed” means the system failed to find evidence that existed. “Wrong” means it relied on a record that was no longer valid. After message 4 there was still no information about B's format, so saying “unknown” counted as correct.

| Retrieval strategy | Correct | Missed | Wrong | Final answer for A's send time |
| --- | ---: | ---: | ---: | --- |
| Last four messages overall | 8 | 8 | 0 | No evidence |
| Latest confirmation or clear | 13 | 0 | 3 | 10:00 |
| Last two for the field | 12 | 4 | 0 | No evidence |
| Last four for the field | 14 | 2 | 0 | No evidence |
| Full replay for the field | 16 | 0 | 0 | 09:00 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/history.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/history.en.svg')" loading="lazy" width="760" height="493" alt="Does finding a message in history mean its answer still applies?"/>
  </a>
  <figcaption>In 16 questions, filtering for the latest confirmed setting discarded revocations and caused three wrong answers.</figcaption>
</figure>

A filter for confirmed settings discards every revocation before retrieval. For A, message 9 revoked message 4. For B, message 14 revoked message 11. Two later queries for A and the final query for B therefore returned stale values. This strategy found a record in every one of the 15 cases that needed evidence. It was also the only strategy to report a wrong time.

Look at A's send time in isolation. Its last four relevant records are messages 7, 9, 12 and 13. Retrieval correctly found the revocation in message 9, and the resolver dismissed the other three as suggestions. But message 1, the only one containing nine o'clock, fell outside the candidate set. No amount of reranking those four messages can restore the missing time.

## Keep a traceable record of current settings

I'd store confirmed settings separately. Identify each setting by project, object and field. Keep the current value, source message ID, previous version and revocation links. Ordinary questions can read the current value. When someone asks why the schedule moved back to nine, follow the version links to the original text of messages 1, 4 and 9.

This resembles [event replay and query views in event sourcing](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing). For a long history, save the last processed ID and resume updates from that point.

Full replay got all 16 questions right largely because I'd already done the hardest part by hand. I translated ambiguous speech into explicit operations. The program also assumes each revocation targets one confirmed change to the same field. In real life, “go back to the old schedule” could refer to the previous version or to the schedule for the same day last week. If those lead to different outcomes, show the possible times and ask the user to choose before updating the setting.

I'd keep two test suites for this assistant. Feed the first one structured logs to test state calculation. Give the second only the original conversations and check whether it can distinguish suggestions, confirmations and revocations and identify their targets. If the first suite fails, check the version logic. If only the second fails, investigate intent recognition and retrieval.
