---
date: 2026-12-29
releaseTime: "11:42"
title: "股票代码 000001 变成了 1，补回五个零就行吗？"
description: "一次 Qlib 增量导入暴露了两个不同的错误。用两行 CSV 复现前导零丢失，再从磁盘读回价格，确认它们写进了正确的序列。"
column: 开源实践
art: database
cover: /art/engineering/qlib-symbols.svg
coverAlt: "两张行情纸条上的代码分别是 000001 和 1，对应两条独立的价格曲线。"
category:
  - 后端
tag:
  - Python
  - pandas
  - CSV
  - 测试
  - 开源贡献
author: Steven267
isOriginal: true
---

`000001` 和 `1` 可以是两个不同的证券代码。一旦把它们都读成整数，程序还能知道哪个该补零吗？

我在排查 [Qlib 的一条导入反馈](https://github.com/microsoft/qlib/issues/1256#issuecomment-1471241656)时，看到的异常发生在 `.lower()`。最容易想到的修法是先转成字符串。可我想知道，程序执行到这一行之前，原来的代码还在不在。

## 把两个代码放进同一列

只装 pandas 就能跑下面的例子。两行的收盘价不同，方便稍后分辨它们。

```python
from io import StringIO
import pandas as pd

csv = "ticker,close\n000001,10\n1,11\n"
inferred = pd.read_csv(StringIO(csv))
late = inferred["ticker"].astype(str)
early = pd.read_csv(StringIO(csv), dtype={"ticker": str})

assert inferred["ticker"].tolist() == [1, 1]
assert late.tolist() == ["1", "1"]
assert early["ticker"].tolist() == ["000001", "1"]
assert early["close"].sum() == 21
```

在 pandas 2.3.3 和 3.1.2 上，这四条断言都通过了。试着切换下面三个读取方式，观察两个代码什么时候合成了一个。这里展示的是上面例子的实测结果。

<SymbolDemo />

读取时自动推断类型，两行都变成了整数 `1`。之后调用 `astype(str)`，得到的是两个字符串 `"1"`。就算再加 `zfill(6)`，两行也只会一起变成 `"000001"`。

把 `dtype` 写在读取入口，原始字符还在。只指定 `ticker` 这一列，`close` 仍能按数字求和。

## 为什么要改两个读取入口

Qlib 增量导入时要把新行情接到旧记录上。它先从 `instruments/all.txt` 读取已有证券的起止日期，再从本次 CSV 里读取新的价格，按证券代码分组。

假设历史清单保留了 `"000001"`，新价格却归到 `"1"` 下。查表时就找不到应该续写的记录。反过来，哪怕新行情保住了完整代码，旧清单读错了也无法正确匹配。

[这次提交的改动](https://github.com/microsoft/qlib/pull/2474/files)在两处都使用配置里的 `symbol_field_name`。测试特意把列名改成 `ticker`，可以抓到把 `symbol` 写死的实现。公共读取函数还会筛选参数，所以我把 `dtype` 加进 CSV 的允许列表。Parquet 继续走原来的读取逻辑。

## 两个版本，两个报错位置

我在同一份[上游代码](https://github.com/microsoft/qlib/blob/8a165037314818e6d6b93dc165841e5582063a74/scripts/dump_bin.py)上跑了同一个回归测试。

| 环境 | 第一次失败的位置 | 当时的值 |
| --- | --- | --- |
| pandas 2.3.3 | 保存证券清单，调用 `x.lower()` | `x` 是整数 |
| pandas 3.1.2 | 用 `np.issubdtype` 判断日期类型 | pandas 的字符串扩展类型 |

在第二个环境里，程序还没走到保存清单就停了。我改用 [`is_datetime64_any_dtype`](https://pandas.pydata.org/docs/reference/api/pandas.api.types.is_datetime64_any_dtype.html) 判断日期列。需要转换时仍然交给 `pd.to_datetime`。这样两个环境都能跑到价格写入这一步。

## 最后一条断言应该读哪里

回归测试先把 1 月 2 日的收盘价 10 做一次全量导入，再把 1 月 3 日的价格 11 增量写入。最后我查了两个文件。

- `instruments/all.txt` 只有一行。代码仍是 `000001`，时间从 2024-01-02 延续到 2024-01-03。
- `features/000001/close.day.bin` 按小端单精度浮点数读出 `[0, 10, 11]`。开头的 0 是这条序列在交易日历里的起始下标，后面两个数才是价格。

我还在本地同时放入 `000001`、`1`、`600010`、`SZ000001` 和 `001235`，把同一批更新跑了两次。两个 pandas 版本下，通过存储接口都能读回五条独立序列，每条只有两个价格。这个检查也能发现重复追加。

截至发稿，[Qlib #2474](https://github.com/microsoft/qlib/pull/2474) 已提交，正在等待上游评审。这次补丁处理 CSV 导入路径。直接把整数传给底层存储接口，仍然会报错。

以后看到标识符丢了前导零，我会先找个已经叫 `1` 的邻居放进测试。只用一条 `000001`，很容易让补零这种碰巧正确的修复过关。
