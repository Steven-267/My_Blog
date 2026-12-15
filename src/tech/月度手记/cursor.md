---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-12"
reviewSpan: 上半月
column: 后端开发
art: database
title: 游标翻页为什么需要第二个排序字段？
description: 六篇文章分三页展示。只用时间戳会漏掉同一秒发布的文章，换成小于等于又会重复。用 SQLite 复现两种错误，再看复合游标的边界。
category:
  - 后端
tag:
  - 编程实验
  - SQL
  - SQLite
  - 分页
  - Python
author: Steven267
isOriginal: true
---

假设一个博客批量导入了几篇旧文。导入结束后，数据库里有六条记录，列表却怎么翻也看不到其中一篇。单独按文章编号查，记录又好端端地在那儿。

我把问题缩到一张表、六行数据，每页只放两条。为了方便看清先后顺序，表里的时间用整数秒表示。

| 文章编号 id | 发布时间 created_at | 应在第几页 |
| ---: | ---: | ---: |
| 7 | 300 | 1 |
| 4 | 300 | 1 |
| 2 | 300 | 2 |
| 9 | 200 | 2 |
| 6 | 100 | 3 |
| 1 | 100 | 3 |

目标是从新到旧展示，发布时间相同就把编号较大的排在前面。第一条查询已经写了 `ORDER BY created_at DESC, id DESC`。第一页拿到 7 和 4，顺序完全正确。

## 少存一个字段会怎样？

如果接口只把最后一行的时间 `300` 发给浏览器，翻页请求就只能带回这个数字。服务端接下来有两种很自然的写法。

- 用 `created_at < 300`，会跳过所有在第 300 秒发布的文章。编号 2 还没展示过，也一起被跳过了。
- 换成 `created_at <= 300`，编号 7 和 4 依然排在最前面。每页只有两个位置，第二页就又拿到了第一页。

把时间精度改成毫秒也无法保证每条记录都有不同的时间。游标真正需要表达的是「刚才读到了第 300 秒里的哪一条」。

## 用 Python 和 SQLite 复现

下面的脚本只在内存里建表。每次查询都用同一个排序规则，先看只传时间的两种结果，再用完整的游标从头翻到尾。最后我补录了一篇文章，重新请求第二页。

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
print("第一页", ids(first), "游标", cursor)
print("只用小于", ids(read("WHERE created_at < ?", (cursor[0],))))
print("改成小于等于", ids(read("WHERE created_at <= ?", (cursor[0],))))

seen = []
page = first
while page:
    print("复合游标", ids(page))
    seen.extend(ids(page))
    page = next_page(page[-1])
assert seen == [7, 4, 2, 9, 6, 1]

db.execute("INSERT INTO posts VALUES (?, ?)", (11, 250))
db.commit()
print("补录后的第二页", ids(next_page(cursor)))
```

实际运行结果如下。

```text
第一页 [7, 4] 游标 (300, 4)
只用小于 [9, 6]
改成小于等于 [7, 4]
复合游标 [7, 4]
复合游标 [2, 9]
复合游标 [6, 1]
补录后的第二页 [2, 11]
```

## 为什么一个小于号就够了？

[SQLite 的行值比较](https://www.sqlite.org/rowvalue.html)按从左到右的顺序比较各列。这里两列都按降序排列，`(created_at, id) < (300, 4)` 展开后就是下面这个条件。

```sql
SELECT created_at, id
FROM posts
WHERE created_at < 300
   OR (created_at = 300 AND id < 4)
ORDER BY created_at DESC, id DESC
LIMIT 2;
```

编号 2 的时间正好是 300，满足第二个分支。编号 9 虽然比 4 大，但时间更早，满足第一个分支。若把两个条件简单写成 `created_at < 300 AND id < 4`，这两条都会丢。

这里有两个容易抄错的细节。

1. 时间列非空，编号是主键，两列合起来能唯一定位一行。如果列表来自多表连接，同一篇文章可能对应多条结果，还要检查组合键在**最终结果集**里是否唯一。
2. 比较方向要跟排序方向一致。如果时间降序、编号升序，同一秒里就要继续找 `id > 4` 的记录。此时要改用展开的条件，不能照搬上面的元组小于号。

## 最后一行为什么变了？

第一次翻到第二页，结果是 2 和 9。补录的 11 号文章时间为 250，它排在 2 号之后、9 号之前，所以同一个游标现在返回 2 和 11。继续翻页才会看到 9。

这就是复合游标的边界。它能在固定的数据集里把位置说清楚，两次独立请求之间的数据变化仍然会影响后续页面。如果一篇已读文章的排序时间被改早，它甚至可能再次落到游标之后。

做普通文章列表时，我会尽量用稳定的发布时间排序，把「最后修订」单独展示。做一次必须可复核的批量导出时，则要先确定需要哪个时刻的数据。可以在同一[一致性读事务](https://www.sqlite.org/isolation.html)里完成读取，或者事先保存本次导出需要的行及其版本。光记住上一页的最后一行，无法还原当时的整个列表。
