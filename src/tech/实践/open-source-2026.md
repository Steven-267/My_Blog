---
date: 2026-12-31
releaseTime: "16:32"
title: "2026 开源复盘 · 一个元素都没删，为什么析构了两次？"
description: "在 Jolt Physics 里移动一个空区间，看看旧版碰了哪些对象。再跟着 Taro、Kettu 和 RAGFlow 的三个例子，找出只看最终结果会漏掉的细节。"
column: 开源实践
art: algorithm
cover: /art/engineering/empty-range.svg
coverAlt: "三个按键分别标着 1、2、3。橙色指针指向第一个间隙，后两个按键上的虚线箭头都指回原处。"
category:
  - 后端
  - 前端
tag:
  - 开源贡献
  - 测试
  - 数组
  - TypeScript
  - Python
author: Steven267
isOriginal: true
---

给一个装着三个对象的数组传入两个相同的迭代器，删除它们之间的元素。返回的迭代器正确，数组长度仍然是 3。到这里，测试已经可以亮绿灯了。

我又给移动构造函数和析构函数各加了一个计数器。再跑一次，两个计数器都停在了 **2**。

截至 12 月 31 日下午，这个月我提交的 [17 个 PR](https://github.com/search?q=is%3Apr+is%3Apublic+author%3ASteven-267+-user%3ASteven-267+is%3Amerged+merged%3A2026-12-14..2026-12-31&type=pullrequests) 已合入 16 个仓库。整理记录时，我挑出四个例子。它们让我养成了一个习惯，写完第一条断言就停下来想一想。即使这条断言通过了，使用者还有可能看到什么错误？

## Jolt Physics 的空区间

在 Jolt 的动态数组里，`erase(first, last)` 删除左闭右开的区间。把 `it` 放到第二个元素前面，`[it, it)` 里一个元素也没有。

```cpp
auto it = values.begin() + 1;
auto result = values.erase(it, it);
```

[旧实现](https://github.com/jrouwe/JoltPhysics/blob/89f6709ac5f0b6fdcde58a0adab966ca74ed3fda/Jolt/Core/Array.h#L472-L482)先算出起点下标 `p` 和删除数量 `n`。只要 `p + n < size`，它就把从 `p + n` 开始的尾部搬到 `p`，填上删除留下的空位。

代入这次的数字，`1 + 0 < 3` 成立。从下标 1 开始的两个元素要搬到下标 1，源地址和目标地址完全相同。对于测试里的非平凡对象，搬运函数会在目标地址移动构造，再析构源对象。于是，长度没变，对象的生命周期却已经受到了影响。

选一下 **3**，再选 **1**。下面展示的是同一个 C++ 程序在四个位置的实测记录。

<EraseRange />

这也解释了为什么只测 `erase(end(), end())` 会漏掉问题。数组末尾没有东西可搬，旧条件恰好为假。换成整数数组也很难发现，能按字节复制的类型走的是 `memmove`，没有这两个计数器可看。

[合入的版本](https://github.com/jrouwe/JoltPhysics/blob/294d99a680c085d9afcd398a8e38c84854e249eb/Jolt/Core/Array.h#L472-L486)先检查范围，只有 `n > 0` 才析构、搬移和更新长度。[回归测试](https://github.com/jrouwe/JoltPhysics/pull/2344/files)还做了一个很好的对照。删空区间时，移动构造、复制构造和析构都应该是零。删掉全部五个对象时，应该恰好析构五次，仍然无需搬移。

### 在本地跑一次

下载<a href="/My_Blog/experiments/empty-range.cpp" download="empty-range.cpp">计数程序 empty-range.cpp</a>，放在 Jolt Physics 源码根目录。在 macOS 上我用下面这条命令编译。最后一个参数是间隙下标，取值 0 到 3。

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

程序在数组构造完成后清零计数。发现意外析构时，它打印结果并以状态码 1 退出，避免再次销毁这些对象。旧版的计数是这次运行的观测值，不能依赖对象在那之后还可正常读取。

我还用合入版的 `Array.h` 枚举了长度 0 到 8 的全部合法区间。整数和带计数器的对象各有 165 种情况，在 `-O0` 和 `-O2` 下都通过了。

## Taro 回到第 0 页，谁还停在第 1 页？

给轮播图配一排标签。页面靠 `current` 切换，标签的选中状态从 `onChange` 更新。先点第二页，再迅速点回第一页。轮播图回去了，标签却可能仍亮在第二页。

我在 React H5 开启 `h5.useHtmlComponents`，关闭循环，用默认的 500 毫秒动画走同样的 `0 → 1 → 0`，只改两次点击之间的间隔。

| 点击间隔 | 修复前的回调 | 修复后的回调 |
| --- | --- | --- |
| 60 毫秒 | `[1]` | `[1, 0]` |
| 650 毫秒 | `[1, 0]` | `[1, 0]` |

60 毫秒那次，底层 Swiper 已经依次发出了两次 `realIndexChange`。Taro 在 `slideChange` 里拿新下标和**上一次动画结束时**的下标去重。第一次动画还没结束，记住的值仍是 0。真正从 1 回到 0 的那一跳，恰好被当成重复通知丢掉了。

[Taro #19798](https://github.com/NervJS/taro/pull/19798/files) 改成直接在 `realIndexChange` 时通知调用者，并保留组件重建时的保护。回归测试模拟事件顺序，断言完整的回调数组。表里的两组点击还在 Chrome 159 上跑过，范围限于这条非循环的 React H5 路径。

## Kettu 报错后，再列一次文件

假设项目和全局各有一条名为 `Tabs` 的记忆。把项目那条移到全局时，原来的 `tabs.md` 要留下，新副本分配到 `tabs-2.md`。如果写完副本，更新全局索引却失败了，会怎样？

在[临时目录里的测试](https://github.com/KettuAI/Kettu/blob/5c9c13e575739e2fe950b3d76739e1b45507127b/src/agent-host/memory/service.test.ts#L332-L350)中，我用同名目录占住索引文件 `MEMORY.md` 的位置，让最后的重命名稳定失败。只检查移动操作抛出异常，旧代码就能通过。接着调一次 `list()`，全局列表里却多了一条。

原因藏在读取路径里。列表直接扫描 Markdown 文件，索引没写进去，新副本照样能被看到。

[Kettu #14201](https://github.com/KettuAI/Kettu/pull/14201/files) 让移动和新建共用失败清理逻辑。索引更新失败时，尝试只删除刚创建的副本，再抛出原始错误。测试里我分两次核对结果。

1. **故障还在时**，项目原件还在，全局只有原来的 `tabs.md`。
2. **解除故障并重试后**，项目列表为空，全局恰好有 `tabs.md` 和 `tabs-2.md`，索引也指向了新文件。

这个修复有边界。清理本身也可能失败，此时会记录警告。进程在两次写入之间崩溃，仍是另一种故障。

## RAGFlow 的失败有两种拼法

最后一项贡献只改了 [Python SDK 参考文档](https://github.com/infiniflow/ragflow/pull/24486/files)。我想知道，照着示例写一个解析进度页，文档解析失败时会显示什么。

下面的例子用到了 `ragflow-sdk==1.1.0` 和一个模拟响应。它在本地运行，不需要服务端或密钥。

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

两个断言都能通过。`run` 保留了 SDK 默认值 `"0"`。要在异步提交后查进度，得重新调用 `list_documents()`，读新对象的 `ingestion_status`。同步调用 `parse_documents()` 时，返回元组里的状态又用另一套名称。

| 文档字段 | 同步结果 |
| --- | --- |
| `COMPLETED` | `DONE` |
| `FAILED` | `FAIL` |
| `STOPPED` | `CANCEL` |

原来的同步示例还会从刚创建的空数据集里筛文档，最后传入空的 ID 列表。更新后的示例先上传文件，再拿返回的 ID 解析。这里验证的是 SDK 在模拟响应下的行为，没跑在线解析服务。

## 明年我会多写哪条断言

如果明年再给一个操作写测试，我会先想一个**容易蒙混过关的实现**。比如给 `erase` 加个判断，只要起点在末尾就返回。它能通过末尾用例，却过不了位置 1。再比如让轮播图在动画结束时只报最后一页，截图会很漂亮，调用者却不知道中途去过哪儿。

有时只要加一行就够了。在 Kettu 的用例里，我最想保留的就是报错之后那次 `list()`。下一次打开列表的人，能看到的只有留在磁盘上的东西。
