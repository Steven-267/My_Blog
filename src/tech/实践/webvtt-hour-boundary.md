---
date: 2026-12-22
releaseTime: "14:24"
column: 开源实践
art: stream
cover: /art/engineering/webvtt-hour-boundary.svg
coverAlt: 山湖落日下的字幕时间轴，橙色字幕从第 3599.750 秒延续到第 3600.250 秒，跨过一小时刻度。
title: 视频播到一小时，为什么少了半秒字幕？
description: 给起点补上零小时，消失的字幕就回来了。拖动时间轴，对照 xgplayer 修复前后的解析结果。
category:
  - 前端
tag:
  - WebVTT
  - JavaScript
  - 测试
  - 开源贡献
author: Steven267
---

把进度条停在一小时整，屏幕上应该有一个 B。往回退 251 毫秒，却能在 A 的后面找到这个 B，连它的时间戳都跟着跑了过来。

这是我给 xgplayer 做字幕测试时，用三条 WebVTT 字幕复现的现象。整份文件只有下面几行。

```text
WEBVTT

59:58.000 --> 59:59.750
A

59:59.750 --> 01:00:00.250
B

01:00:00.250 --> 01:00:02.000
C
```

B 的前 250 毫秒在第一小时，后 250 毫秒在第二小时。把它的起点从 `59:59.750` 改写成 `00:59:59.750`，起止时刻都没变，旧版却又能读出 B 了。

## 拖动这一秒，看看 B 去了哪里

先把滑块往左拖到 A，再回到整点。接着勾选「给起点补上零小时」，观察两个版本分别读出了几条字幕。这里用原来的匹配规则演示这一秒内的结果，时间轴上的色块标出文件里写的三个区间。

<CueBoundary />

我把同一份文件分别交给[合并前的解析器](https://github.com/bytedance/xgplayer/blob/3700d6818206bf49158a468e196fcd754285278a/packages/xgplayer-subtitles/src/parser.js)和[合并后的解析器](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/src/parser.js)，再按播放时间查询字幕。原文件省略了 B 起点的零小时，实际命中结果如下。

| 播放位置（秒） | 修复前 | 修复后 |
| --- | --- | --- |
| 3599.749 | A，后面还跟着时间行和 B | A |
| 3599.750 | 无 | B |
| 3600.000 | 无 | B |
| 3600.249 | 无 | B |
| 3600.250 | C | C |

为什么会同时出现「前一句多出两行」和「中间少了一句」？[解析循环](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/src/parser.js#L289-L340)读到一行时，先判断它是否包含时间范围。识别成功就能开始一条新字幕。识别失败时，只要手里还有上一条字幕，就会把这一行当作正文追加进去。

于是 B 的时间行和字母 B 都进了 A 的正文。A 的结束时间仍然是 3599.750 秒。等到 A 结束，下一条有独立时间的字幕已经是 C 了。如果把 A 和 C 都删掉，单独测试 B，前面没有正文可以接收它，解析结果就变成了空列表。

## 小时字段属于哪一端？

按 [WebVTT 时间戳规范](https://www.w3.org/TR/webvtt1/#webvtt-timestamp)，小时为零时可以省略小时字段。字幕起点和终点各有一个时间戳，各自决定要不要写小时。

旧代码把两端配成了两套格式。一套要求两边都带小时，另一套要求两边都不带小时。把这两套规则分开跑一遍，就能看出问题。下面的例子可以直接放进浏览器控制台。

```js
const short = /\d{1,3}:\d{2}\.\d{1,3}/.source
const long = /\d{1,3}:\d{2}:\d{2}\.\d{1,3}/.source
const either = /\d{1,3}:(?:\d{2}:)?\d{2}\.\d{1,3}/.source
const pair = part => new RegExp(part + '-->' + part)

for (const line of [
  '59:59.750 --> 01:00:00.250',
  '00:59:59.750 --> 01:00:00.250',
  '00:01.230 --> 00:00:02.450',
  '00:00:01.230 --> 00:02.450',
]) {
  const input = line.replace(/\s+/g, '')
  const before = pair(long).exec(input) ?? pair(short).exec(input)
  const after = pair(either).exec(input)
  console.log(line, before?.[0], after?.[0])
}
```

第三行只涉及视频开头的两秒多，旧版一样匹配不到。**跨过一小时只是最容易让起点和终点写成不同格式的场景。** 这也解释了为什么排查时可以先放下播放器的计时精度，直接看解析器拿到了什么。

最后一行还有个小陷阱。旧版能匹配到 `00:01.230-->00:02.450`。仔细看，开头的 `00:` 已经被跳过了。正则可以从字符串中间开始匹配，丢掉的恰好是零小时，算出的秒数碰巧正确。只查 `test()` 的真假会错过这条线索，所以这里打印了 `exec()` 返回的原文。

## 给回归测试选一个能失败的样本

[这次修改](https://github.com/bytedance/xgplayer/pull/1990/files)把一个时间戳的规则提取出来，在箭头两边各用一次。两端是否带小时就能独立匹配了。后续的 `parseVttTime` 本来就会把两端拆开换算成秒，可以原样保留。表达式也保留了原来对数字位数的宽松处理，不能拿它做严格的 WebVTT 格式校验。

我在[测试里](https://github.com/bytedance/xgplayer/blob/8d85106ac375156f50e7a66e0fcafb2bf1ce7b89/packages/xgplayer-subtitles/__tests__/parser.spec.ts#L81-L105)加了三组输入。两边都省略小时、只省略起点的小时、只省略终点的小时。先用新测试跑旧代码，36 项里恰好只有跨小时的那条失败。换上修复后，字幕包 36 项全过，全仓 77 组共 555 项测试也都通过了。12 月 22 日，[xgplayer #1990](https://github.com/bytedance/xgplayer/pull/1990) 合入了主分支。

单条样本帮我定位了漏匹配，三条连在一起才解释了 B 的去向。这里还有一个容易漏掉的断言。解析器返回的外层 `list` 装的是分组，三条字幕在两个版本里都只占一组。要数字幕，得往里再看一层，检查 `list[0].list`。这一次，真正有用的差别是里面的两条变成了三条。
