---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-11"
column: 前端开发
art: stream
title: 两条记录变成一条，JSON 里的长整数 ID 去哪了？
description: 用两个只差 1 的 ID 重现 Map 覆盖，解释 JavaScript 的安全整数范围、BigInt 的转换时机，以及接口改成字符串后还要检查哪些地方。
category:
  - 技术教程
tag:
  - 编程实验
  - JavaScript
  - JSON
  - 接口设计
  - 前端
author: Steven267
isOriginal: true
---

假设接口返回两条记录，前端用 ID 建了一个 `Map`，方便点击列表时查详情。数组长度是 2，建完索引却只剩一条。先看这个最小例子。

```js
const raw = '[{"id":9007199254740992,"name":"甲"},{"id":9007199254740993,"name":"乙"}]'
const rows = JSON.parse(raw)
const byId = new Map(rows.map(row => [row.id, row.name]))

console.log(rows.length, byId.size)    // 2 1
console.log(rows[0].id === rows[1].id) // true
console.log(byId.get(rows[0].id))      // 乙
```

两个 ID 的末位明明一个是 2，一个是 3。等到第一条记录去取自己的名字时，取回来的已经是第二条的名字了。

这里特意把原始响应写成一整段字符串。如果一上来就用 JavaScript 数字字面量造数据，精度可能在构造测试样本时就已经丢了，很难确认问题究竟出在哪一步。

## 安全整数的边界在哪里？

[JSON 规范第 6 节](https://www.rfc-editor.org/rfc/rfc8259.html#section-6)允许用十进制数字表示整数。接收方能保留多少位，取决于它采用的数值类型。JavaScript 默认把 JSON 数字解析成 `Number`，用双精度浮点数表示。

把边界附近的几个数放在一起看。不要凭位数猜，直接拿解析结果和原文比较。

```js
const samples = [
  '9007199254740991',
  '9007199254740992',
  '9007199254740993',
  '9007199254740994',
  '9223372036854775807'
]
console.table(samples.map(source => {
  const value = JSON.parse(source)
  return {
    source,
    displayed: String(value),
    stored: BigInt(value).toString(),
    safe: Number.isSafeInteger(value)
  }
}))
```

我在 Chrome 159 和 Node.js 26 上运行了同一段代码，两个环境的结果一致。

| JSON 原文 | 转成字符串显示 | 已存入的整数值 | 是否安全 |
| --- | --- | --- | --- |
| 9007199254740991 | 9007199254740991 | 9007199254740991 | 是 |
| 9007199254740992 | 9007199254740992 | 9007199254740992 | 否 |
| 9007199254740993 | 9007199254740992 | 9007199254740992 | 否 |
| 9007199254740994 | 9007199254740994 | 9007199254740994 | 否 |
| 9223372036854775807 | 9223372036854776000 | 9223372036854775808 | 否 |

第一行正好是 [Number.MAX_SAFE_INTEGER](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.max_safe_integer)，也就是 `2 ** 53 - 1`。从 `2 ** 53` 到 `2 ** 54` 之间，相邻可表示整数的间距已经变成了 2。于是第二行和第四行都能精确表示，夹在中间的第三行却和第二行撞在一起。

最后一行更容易让人困惑。把 `Number` 转成十进制字符串时，JavaScript 会选择能读回相同数值的简短写法，所以显示出来的尾数是 6000。用 `BigInt(value)` 可以看到这个浮点数实际对应的整数，尾数是 5808。原文的尾数 5807 在解析时就已经丢了。

## 把 ID 当成一串字符传到底

如果一个字段只用于识别记录、拼接链接和查询详情，接口可以直接把它定义为字符串。服务端还握着精确整数时就完成转换，连同双引号一起写入 JSON。

```js
const fixed = '[{"id":"9007199254740992","name":"甲"},{"id":"9007199254740993","name":"乙"}]'
const records = JSON.parse(fixed)
const index = new Map(records.map(row => [row.id, row.name]))
const request = JSON.stringify({ id: records[1].id })

console.log(index.size)                  // 2
console.log(index.get('9007199254740992')) // 甲
console.log(request) // {"id":"9007199254740993"}
```

前端也要保持这个约定。路由参数里取出的 ID 直接拿来查表，表单控件保留文本值，提交详情请求时原样传回。检查一下中间有没有顺手写的 `Number(id)`、`parseInt(id, 10)` 或 `+id`。即便 ID 很短，像 `"0012"` 这样带前导零的编号也经不起这一次转换。

真要计算两个大整数的差，先在原始字符串上调用 `BigInt`。需要发回接口时，把结果显式转成字符串。[JSON.stringify 默认不支持直接序列化 BigInt](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/BigInt#use_within_json)。

已经有其他客户端在读取这个字段时，直接把原来的数字改成字符串，旧版客户端可能反序列化失败。可以先加一个字符串字段 `idText`，让新客户端优先读取它。兼容期内如果只拿到旧的数字字段，先用 `Number.isSafeInteger` 检查。超出安全范围就提示无法确认编号，等接口补齐原始文本后再继续。

## 暂时改不了接口怎么办？

如果手里还有原始响应文本，部分运行环境支持在 [JSON.parse 的 reviver](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse) 里读取 `context.source`。下面只为约定使用非负十进制整数的 `id` 字段保留原文。普通数量字段仍然按数字处理。

```js
function parseIds(text) {
  return JSON.parse(text, (key, value, context) => {
    if (key !== 'id' || typeof value !== 'number') return value
    if (context?.source && /^\d+$/.test(context.source)) return context.source
    throw new Error('无法取得 ID 的原始十进制文本')
  })
}
console.log(parseIds(raw).map(row => row.id))
// ['9007199254740992', '9007199254740993']
```

走这条路，需要先用 `response.text()` 读取原文。若已经调用 `response.json()` 拿到普通对象，再把对象转回 JSON，只能得到舍入后的数字。旧环境缺少原文时，示例会直接报错，避免带着错误的 ID 请求另一条记录。

最后给接口补一个回归用例。让这两个相邻 ID 在列表里同时出现，分别点击两行，检查发出的详情请求是否带着各自的原始 ID。列表能显示两行，还不足以证明点进去的是两条不同的记录。
