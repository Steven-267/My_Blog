---
slug: cursor
title: "Why cursor pagination needs a second sort key"
description: "Six posts, three pages and a missing article. Reproduce a skipped row and a repeated page in SQLite, then see what a two-column cursor can guarantee."
---

Imagine importing a batch of old posts into a blog. The database has six records when the import finishes, but no matter how many pages you click through, one post never shows up. Look it up by ID and it’s right there.

I reduced the problem to one table and six rows, with just two rows per page. The timestamps are integer seconds to make the order easy to see.

| Post ID (`id`) | Publication time (`created_at`) | Expected page |
| ---: | ---: | ---: |
| 7 | 300 | 1 |
| 4 | 300 | 1 |
| 2 | 300 | 2 |
| 9 | 200 | 2 |
| 6 | 100 | 3 |
| 1 | 100 | 3 |

The list should show the newest posts first, breaking ties by putting the larger ID first. The initial query already uses `ORDER BY created_at DESC, id DESC`. Page one returns 7 and 4 in exactly the right order.

## What happens if we leave one field out of the cursor?

If the API sends the browser only the last row’s timestamp, `300`, that’s all the browser can return with the next request. Two obvious ways to write the server-side condition come to mind.

- With `created_at < 300`, the query skips every post published in second 300. That includes post 2, which we haven’t seen yet.
- With `created_at <= 300`, posts 7 and 4 still sort to the top. There are just two slots, so page two repeats page one.

Even millisecond precision can’t guarantee a distinct timestamp for every row. The cursor needs to answer a more precise question. Which post in second 300 did we just reach?

## Reproduce both cases in Python and SQLite

This script creates an in-memory table. Every query uses the same ordering. First we’ll see the two results we get using time alone. Then we’ll walk the entire list with a complete cursor. Finally, I’ll insert a backdated post and fetch the second page again.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE posts(id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL)")
db.executemany("INSERT INTO posts(id, created_at) VALUES (?, ?)", [
    (7, 300), (4, 300), (2, 300), (9, 200), (6, 100), (1, 100)
])
db.commit()

def read(where="", params=()):
    sql = ("SELECT created_at, id FROM posts " + where
           + " ORDER BY created_at DESC, id DESC LIMIT 2")
    return db.execute(sql, params).fetchall()

def ids(rows):
    return [row[1] for row in rows]

def next_page(cursor):
    return read("WHERE (created_at, id) < (?, ?)", cursor)

first = read()
cursor = first[-1]
print("Page one", ids(first), "cursor", cursor)
print("Less than", ids(read("WHERE created_at < ?", (cursor[0],))))
print("Less than or equal", ids(read("WHERE created_at <= ?", (cursor[0],))))

seen = []
page = first
while page:
    print("Compound cursor", ids(page))
    seen.extend(ids(page))
    page = next_page(page[-1])
assert seen == [7, 4, 2, 9, 6, 1]

db.execute("INSERT INTO posts VALUES (?, ?)", (11, 250))
db.commit()
print("Page two after insertion", ids(next_page(cursor)))
```

Here’s the output from that run.

```text
Page one [7, 4] cursor (300, 4)
Less than [9, 6]
Less than or equal [7, 4]
Compound cursor [7, 4]
Compound cursor [2, 9]
Compound cursor [6, 1]
Page two after insertion [2, 11]
```

## Why is one less-than sign enough?

[SQLite compares row values](https://www.sqlite.org/rowvalue.html) from left to right. Both columns here sort in descending order. Expanding `(created_at, id) < (300, 4)` gives the following query.

```sql
SELECT created_at, id
FROM posts
WHERE created_at < 300
   OR (created_at = 300 AND id < 4)
ORDER BY created_at DESC, id DESC
LIMIT 2;
```

Post 2 has a timestamp of exactly 300, so it satisfies the second branch. Post 9 has an ID greater than 4 but an earlier timestamp, so it satisfies the first. A condition like `created_at < 300 AND id < 4` would lose both.

Two details matter when adapting this to another query.

1. The timestamp column disallows nulls, and the ID is the primary key. Together they uniquely identify a row. If a join can return several rows for the same post, check that the combined key is unique in the **final result set**.
2. The comparison direction has to follow the sort order. If time sorts descending but ID sorts ascending, we need `id > 4` within the same second. Use the expanded condition with that change. A single less-than comparison on the tuple would give the wrong order.

## Why did the last row change?

The first time we reached page two, we got 2 and 9. The newly added post 11 has a timestamp of 250, which puts it after 2 and before 9. The same cursor now returns 2 and 11. We’ll see 9 on a later page.

That’s the limit of a compound cursor. It pinpoints a position in a fixed data set. Changes between independent requests can still affect subsequent pages. If someone moves an already-read post’s timestamp earlier, it can even land after the cursor and show up again.

For an ordinary article list, I prefer to sort by a stable publication time and display “last revised” separately. For a bulk export that someone needs to reproduce, first decide which point in time the data should reflect. Read everything within a single [consistent read transaction](https://www.sqlite.org/isolation.html), or save the rows and versions needed for that export in advance. Remembering the last row of the previous page alone can’t reconstruct the whole list as it was.
