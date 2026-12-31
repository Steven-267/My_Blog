---
slug: open-source-2026
title: "2026 in open source · Two destructor calls for an empty range"
description: "Move an empty range through a Jolt Physics array, then trace a missed callback in Taro, a duplicate file in Kettu and a misleading status field in RAGFlow."
coverAlt: "An orange pointer marks the gap between keys 1 and 2. Dashed arrows over keys 2 and 3 loop back onto the same keys."
---

Take an array of three objects. Pass the same iterator twice to `erase`. The returned iterator points to the right place. The array still has three elements. A test that stopped there would pass.

I added a counter to the move constructor and another to the destructor. Both read **2**.

By the afternoon of December 31, maintainers had merged [17 of my December pull requests](https://github.com/search?q=is%3Apr+is%3Apublic+author%3ASteven-267+-user%3ASteven-267+is%3Amerged+merged%3A2026-12-14..2026-12-31&type=pullrequests) across 16 repositories. Four of them changed the question I ask after writing the first assertion. If this passes, what could still go wrong for a caller?

## An empty range in Jolt Physics

Jolt’s dynamic array erases a half-open range, starting at `first` and stopping just before `last`. Put `it` in front of the second element and the range `[it, it)` contains nothing.

```cpp
auto it = values.begin() + 1;
auto result = values.erase(it, it);
```

The [old implementation](https://github.com/jrouwe/JoltPhysics/blob/89f6709ac5f0b6fdcde58a0adab966ca74ed3fda/Jolt/Core/Array.h#L472-L482) computed a starting index `p` and a count `n`. Whenever `p + n < size`, it moved the tail starting at `p + n` back to `p` to fill the gap.

Here, `1 + 0 < 3`. The two elements starting at index 1 would move to index 1. Source and destination were the same address. For the non-trivial type in the test, the helper move-constructed each object at its destination and then called the destructor on the source. The size told me nothing about the lifetimes of the objects inside.

Try position **3**, then **1**. These are measurements from the same C++ program at each of the four gaps.

<EraseRange />

That last gap explains why a test of `erase(end(), end())` alone would miss the bug. There’s no tail to move, so the old condition is already false. An array of integers makes a poor witness too. Trivially copyable types take the `memmove` path.

The [merged code](https://github.com/jrouwe/JoltPhysics/blob/294d99a680c085d9afcd398a8e38c84854e249eb/Jolt/Core/Array.h#L472-L486) checks the bounds first. Only a positive `n` triggers destruction, relocation and a size change. The [regression tests](https://github.com/jrouwe/JoltPhysics/pull/2344/files) include a useful control. Erase nothing and you should see zero copies, moves and destructor calls. Erase all five objects in a second array and you should see exactly five destructor calls, still with no moves.

### Run the probe

Save <a href="/My_Blog/experiments/empty-range.cpp" download="empty-range.cpp">empty-range.cpp</a> in the root of a Jolt Physics checkout. Here’s the command I used on macOS. The argument picks a gap from 0 to 3.

```sh
clang++ -std=c++17 -O2 -fno-rtti -fno-exceptions \
  -DJPH_DISABLE_CUSTOM_ALLOCATOR -DNDEBUG -I. \
  empty-range.cpp Jolt/Core/Memory.cpp -o empty-range
./empty-range 1
```

```text
89f6709a  p=1 size=3 same_iterator=1 moves=2 destructors=2
294d99a6  p=1 size=3 same_iterator=1 moves=0 destructors=0
```

The program resets both counters after constructing the array. If it detects an unexpected destructor call, it prints the counts and exits with status 1 to avoid destroying the objects again. The old counts describe what I observed on this build. You can’t count on those objects remaining safe to read.

With the merged `Array.h`, I also tried every valid range for lengths 0 through 8. All 165 cases for integers and 165 for objects with counters passed at both `-O0` and `-O2`.

## Taro went back to slide 0. What stayed on slide 1?

Imagine two tabs above a carousel. The `current` prop drives the slides, and an `onChange` handler updates the highlighted tab. Tap the second tab, then quickly tap the first. The carousel can land on the first slide while the second tab stays lit.

I enabled `h5.useHtmlComponents` in React H5, turned off looping and kept the default 500 ms transition. I ran the same sequence, `0 → 1 → 0`, changing only the delay between taps.

| Delay | Callbacks before | Callbacks after |
| --- | --- | --- |
| 60 ms | `[1]` | `[1, 0]` |
| 650 ms | `[1, 0]` | `[1, 0]` |

In the 60 ms run, the underlying Swiper emitted both `realIndexChange` events. Taro’s `slideChange` handler filtered duplicates by comparing the incoming index with the one recorded **when the last animation finished**. The first animation was still running. The recorded index was still 0, so the trip back to 0 looked like a duplicate.

[Taro #19798](https://github.com/NervJS/taro/pull/19798/files) now forwards changes from `realIndexChange` and keeps the guard for component resets. The regression test simulates the event order and checks the entire callback sequence. I also ran both timings in Chrome 159. Those results cover the non-looping React H5 case.

## List the files after Kettu reports a failure

Suppose a project and the global memory store each have an entry called `Tabs`. Moving the project entry into the global store should leave the existing `tabs.md` alone and create `tabs-2.md`. What happens if the new file lands on disk but the index update fails?

In a [temporary test directory](https://github.com/KettuAI/Kettu/blob/5c9c13e575739e2fe950b3d76739e1b45507127b/src/agent-host/memory/service.test.ts#L332-L350), I put a directory where the index file `MEMORY.md` should go. That made the final rename fail predictably. The old code passed the assertion that the move should throw. A call to `list()` immediately afterwards showed an extra entry in global memory.

The explanation was in the reader. It scans Markdown files directly, so the unindexed copy was already visible.

[Kettu #14201](https://github.com/KettuAI/Kettu/pull/14201/files) makes moves and new entries share the same cleanup code. On an index failure, it tries to remove just the file it created and rethrows the original error. I checked the contents of both stores twice.

1. **While the fault is present**, the project still has its original entry and the global store has only the original `tabs.md`.
2. **After clearing the fault and retrying**, the project list is empty. Global memory contains exactly `tabs.md` and `tabs-2.md`, and the index points to the new file.

Cleanup can itself fail, in which case the code logs a warning. A process crash between the two writes is a separate failure mode.

## RAGFlow spells failure two ways

My last example is a change to the [Python SDK reference](https://github.com/infiniflow/ragflow/pull/24486/files). I wanted to know what a progress screen built from the example would show when a document failed to parse.

This example uses `ragflow-sdk==1.1.0` and a mock response. You can run it offline without credentials.

```python
from unittest.mock import Mock
from ragflow_sdk import DataSet

client = Mock()
row = {"id": "a", "ingestion_status": "FAILED", "progress": -1.0}
client.get.return_value.json.return_value = {
    "code": 0, "data": {"docs": [row], "total": 1}
}
dataset = DataSet(client, {"id": "ds"})
doc = dataset.list_documents()[0]
assert doc.run == "0"
assert doc.ingestion_status == "FAILED"
```

Both assertions pass. The SDK leaves `run` at its default value of `"0"`. After an asynchronous submission, call `list_documents()` again and read `ingestion_status` on the fresh object. The synchronous `parse_documents()` method uses a different vocabulary in its result tuples.

| Document field | Synchronous result |
| --- | --- |
| `COMPLETED` | `DONE` |
| `FAILED` | `FAIL` |
| `STOPPED` | `CANCEL` |

The old synchronous example also searched a dataset it had just created. That left it with an empty list of IDs. The revised example uploads a file first and passes the returned ID to the parser. I checked the SDK against simulated responses. I didn’t run a live parsing service.

## The assertion I’ll keep next year

I’ve started sketching an implementation that could fool my test. An early return when the iterator equals `end()` would pass the last-gap test and fail at position 1. A carousel could report only the final slide when the animation ends. The screenshot would look perfect, and a caller would never learn where the carousel had been.

Sometimes one extra line is enough. In the Kettu test, the line I’d most want to keep is the call to `list()` after the error. The next person to open that list gets whatever was left on disk.
