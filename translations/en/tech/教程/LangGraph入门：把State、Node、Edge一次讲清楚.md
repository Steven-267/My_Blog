---
slug: "langgraph-email-approval"
title: "Understanding LangGraph state, nodes and edges through email approval"
description: "Follow an email draft through conditional routing, review and resumption. See why the version matters when an interrupted node runs again."
revisionNote: "Followed a draft through state, nodes and conditional routing, and added a check for repeated work when an interrupted node resumes."
---

An assistant has drafted an email. An internal announcement can go straight to the send queue. A message to an external customer needs human review. If someone changes the recipients, the draft has to go back through the check. And if the reviewer returns tomorrow, the system needs to recover yesterday's draft.

Which information must survive? Who decides what happens next? Where does the workflow pick up after a pause? Let's follow one draft through LangGraph.

```text
Write draft → Check recipients ── Internal notice ────────────→ Queue
                       └── External customer → Review ── Yes → Queue
                                                   └── Revise → Edit draft and check recipients again
```

## 1. What belongs in state?

Every draft needs a version number. Suppose the reviewer approved version 3 and someone then changed the recipients before sending. The new version can't inherit the earlier approval.

| Field | Meaning | Example |
| --- | --- | --- |
| `draft_id` | Draft identifier | `mail-17` |
| `version` | Current version | `3` |
| `body` | Email content | Weekly project report |
| `recipients` | Recipient list | One external customer |
| `approved_version` | Most recent approved version | None yet |

Together, the values that the workflow reads and updates form its state.

## 2. What does each node do?

A node receives the current state, performs one task and returns the fields that need to change.

- `write_draft` creates or edits the message. A change to the body or recipients increments the version.
- `check_recipients` inspects the recipients and records whether human review is required.
- `human_review` presents the draft and version number and records the decision.
- `enqueue` checks the version again before queuing the message. If review is required, the current version must have approval.

A node can return just the updated fields. The graph retains the rest.

## 3. Edges choose the next step

A recipient check always follows drafting, so an ordinary edge works there. After the check, the result determines which path to take. That's a conditional edge.

If the reviewer approves version 3 and the recipients stay the same, the message can enter the queue. If someone edits the draft to create version 4, the check runs again to determine whether it needs review.

## 4. Reducers combine parallel results

Add a second check. One node inspects attachments while another checks recipients. Both want to add entries to `warnings`.

When two nodes in the same step update a field without a merge rule, LangGraph may raise [INVALID_CONCURRENT_GRAPH_UPDATE](https://docs.langchain.com/oss/python/langgraph/errors/INVALID_CONCURRENT_GRAPH_UPDATE). One solution is an append reducer on the list. Each node then returns only its new warnings. Another is to write to `attachment_warnings` and `recipient_warnings` separately and combine them in the next step.

## 5. Command records a decision and selects a destination

A review determines whether this version can be sent and where the workflow should go next. A `Command` can return both a state update and a destination.

To approve version 3, use `update` to set `approved_version` to 3 and `goto` to select `enqueue`. To request changes, record the reviewer's feedback and return to `write_draft`. Once `Command` handles routing, leave out any fixed edge from the review node to the send queue. Otherwise both paths can run.

## 6. A checkpointer saves progress

The reviewer may open the email the next day. With a checkpointer configured, the graph saves state at execution steps, including the draft version, content and review progress. When the application resumes, it still needs to compare that saved version with the latest one in the business system. An action on a stale page must never approve a newer draft.

## 7. A thread ID ties calls to the same workflow

The `thread_id` tells the checkpointer which thread's state to load. Give this review a stable identifier such as `review-mail-17`. The initial call, pause and subsequent resumption can share the same ID. One workflow can span several invocations.

Use persistent checkpoint storage if review needs to survive a process restart.

## 8. Where does interrupt pause execution?

When `human_review` calls `interrupt()`, it passes the draft and version to the review interface. Once the reviewer decides, the application invokes the graph again with the same `thread_id` and `Command(resume=...)`. The decision becomes the return value of `interrupt()` inside the node.

One detail deserves a test of its own. Under [LangGraph's interrupt and resume rules](https://docs.langchain.com/oss/python/langgraph/interrupts), execution restarts at the beginning of the interrupted node. Put “notify the reviewer” before `interrupt()` and clicking Approve could trigger a second reminder. A separate notification step can deduplicate on draft ID and version.

## How I'd read this as a Java backend engineer

This is a stateful workflow. State holds the draft, nodes implement business operations and edges connect them. Recovering graph progress and preserving consistency in the business system are separate responsibilities. Even with checkpoints, the send queue needs its own duplicate protection, such as a unique key built from draft ID and version.

## Test a stale approval

Have the reviewer open version 3. Change the draft to version 4, then click Approve on the old page. Version 4 should still be waiting for review and the email should be absent from the send queue. Approve version 4 and check that it enters the queue exactly once. This one scenario exercises state updates, conditional routing and resumption after a pause.
