---
slug: rag-overlap
title: "How four extra characters split the evidence in a RAG search"
description: "Split a 112-character library notice into 32-character chunks in Python. Compare five overlap sizes, see how a heading changes the results and measure how much retrieved text is repeated."
---

I added the four characters “借阅须知” (“Borrowing rules”) to a set of sample library policies. Suddenly, one of eight questions no longer had a complete passage to cite.

The question was “How long does it take to get my deposit back after I return a book?” The original sentence gave a clear answer.

> 归还图书后，押金在三个工作日内退回。
>
> The deposit will be refunded within three working days of returning the book.

Before I added the heading, that sentence fit neatly inside a single chunk. Afterward, each of the top two search results contained only part of it.

```text
Chunk A  ……归还图书后，押金在三个工作
Chunk B              ，押金在三个工作日内退回。……
```

Chunk A ends at “within three working…”, before the unit of time. Chunk B says “the deposit will be refunded within three working days” but leaves out when the clock starts. Together they answer the question. Neither stands alone as a complete citation.

In [an earlier post on chunking strategies](./rag-document-chunking.html), I mentioned that adjacent chunks can share a stretch of text. This time I wanted to know how much overlap it would take to keep this sentence intact.

## Define a hit before running the experiment

I wrote eight borrowing rules, each with a matching question. Joined together, the Chinese rules total 112 characters including punctuation. With a maximum chunk size of 32 characters and an overlap of 8, the starting offsets are 0, 24, 48, 72 and 96.

Retrieval is simple. Split both the question and each chunk into adjacent character pairs. For instance, “押金多久” becomes “押金”, “金多” and “多久”. The more pairs a chunk shares with the question, the higher it ranks. Ties preserve the order of the source text. We discard zero scores.

I measured two things.

- **Complete evidence hit rate.** Take at most the top two chunks per question. Count a hit if either contains the entire relevant rule, ignoring its final period. This checks whether we can give the reader a single self-contained citation.
- **Share of repeated characters.** If a question retrieves the same source position twice, count the second copy as repeated. Divide the sum of repeated characters across all eight questions by the total number of characters retrieved for those questions. Two occurrences of “图书” (“book”) in different positions each have their own context and count separately.

## Run it in Python

The script runs on Python 3 with no dependencies. I’ve kept the Chinese input intact so you can reproduce the character counts and offsets. Only the overlap changes between runs. The questions and scoring rules stay fixed.

```python
cases = [
    ("用什么进馆", "读者可以使用校园卡进馆"),
    ("普通图书的借期是多久", "普通图书的借期为三十天"),
    ("热门图书的借期是多久", "热门图书的借期为七天"),
    ("到期前可以续借几次", "借阅到期前可以在线续借一次"),
    ("他人预约的图书能续借吗", "已被他人预约的图书不能续借"),
    ("归还后押金多久退回", "归还图书后，押金在三个工作日内退回"),
    ("预约通知发出后图书保留多久", "预约通知发出后，图书保留四十八小时"),
    ("逾期未取的预约怎么办", "逾期未取的预约会自动取消"),
]
text = "".join(answer + "。" for _, answer in cases)

def windows(doc, overlap, size=32):
    assert 0 <= overlap < size
    for i in range(0, len(doc), size - overlap):
        yield i, doc[i:i + size]
        if i + size >= len(doc):
            break

def pairs(s):
    return set(zip(s, s[1:]))

def measure(chunks):
    hits = total = repeated = 0
    for question, answer in cases:
        words = pairs(question)
        ranked = [(len(words & pairs(s)), i, s) for i, s in chunks]
        ranked.sort(key=lambda x: -x[0])
        top = [(i, s) for score, i, s in ranked[:2] if score]
        hits += any(answer in s for _, s in top)
        offsets = [p for i, s in top for p in range(i, i + len(s))]
        total += len(offsets)
        repeated += len(offsets) - len(set(offsets))
    return hits, repeated / total if total else 0

for n in (0, 4, 8, 16, 24):
    chunks = list(windows(text, n))
    hits, dup = measure(chunks)
    chars = sum(len(s) for _, s in chunks)
    print(n, len(chunks), chars, hits, f"{dup:.1%}")

print("After adding the heading", measure(list(windows("借阅须知" + text, 8)))[0])
```

## What did the extra characters buy us?

Here are the results without the heading. The indexed character count adds up the lengths of all the chunks, including their overlapping parts.

| Overlap (characters) | Chunks | Indexed characters | Complete hits | Repeated characters |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 4 | 112 | 5/8 | 0.0% |
| 4 | 4 | 124 | 5/8 | 4.5% |
| 8 | 5 | 144 | 8/8 | 10.3% |
| 16 | 6 | 192 | 8/8 | 20.0% |
| 24 | 11 | 352 | 8/8 | 37.5% |

The first two rows are easy to skim past. Both scored five hits. Adding four characters of overlap recovered the complete deposit rule but lost the answer to “Can I renew a book someone else has reserved?” **The average hid a regression on an individual question.**

Now look at the third row. Eight characters of overlap got all eight questions right, which looked like just enough. The last line of the script adds the heading, and the count drops to seven.

Using zero-based offsets, the deposit rule originally occupied `[63, 80)`, including the left endpoint and excluding the right. It fit exactly inside the chunk `[48, 80)`. Adding the heading moved the rule to `[67, 84)`. One chunk ends at 80 and the next starts at 72. That’s how we got the two incomplete citations at the top of the article.

## Try a different way to split the text

Each borrowing rule happens to be a complete sentence. I split on Chinese full stops and kept each sentence’s original position. Append these lines to the script to rerun the measurement.

```python
import re

sentences = [(m.start(), m.group()) for m in re.finditer(r"[^。]+。", text)]
print(len(sentences), measure(sentences))
```

The output is `8 (8, 0.0)`. Eight short chunks, eight complete hits, zero duplication. This corpus has exactly one rule per sentence. If the next sentence said “These rules apply only to members of this library”, splitting at the period could separate a rule from the condition that limits its scope.

This experiment used character matching. I didn’t run vector search or pass any results to a model. If a user rephrases “归还后押金多久退回” (“How long until my deposit is refunded after a return?”) as “钱什么时候到账” (“When will the money reach my account?”), the script can’t find even one shared character pair. The experiment explains how boundaries affect citations. It can’t predict the accuracy of a production question-answering system.

For my own knowledge base, I’d pick a few frequently cited rules and mark their start and end offsets in the original documents. Then I’d keep the real retriever in place, change the headings, line breaks and introductory text one at a time, and see which questions switch from hits to misses. **If no chunk contains the complete rule, change the splitting strategy first. If a complete chunk exists but misses the top two, investigate retrieval and ranking.**

For Chinese documents, [recursive splitting on paragraphs and Chinese punctuation](https://docs.langchain.com/oss/python/integrations/splitters/recursive_text_splitter) is a useful starting point. Compare the results before and after each change with [a fixed set of evaluation questions](./rag-evaluation-langsmith-ragas.html).
