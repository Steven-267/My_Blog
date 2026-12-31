---
title: 关于我
description: 我用 Java 写后端，用 Vue 做界面，也在开源项目里寻找能复现问题的最小例子。
article: false
---

你好，我是 **Steven**。我用 Java 写后端，用 Vue 做界面，也会到开源项目里追一追自己感兴趣的问题。

## 我在做什么

我写过一个[旅行助手](https://github.com/Steven-267/Steven267_AIHub)，让它调用高德地图查询天气、找周边地点、规划路线。做[聊天界面](https://github.com/Steven-267/spring-ai-protal)时，流式输出和文档检索又给我带来了一批新的问题。

## 从一个能复现的例子开始

这几次开源贡献里，我最喜欢的三个测试输入是 0、15 和一段只有半秒的字幕。

- **0 字节**。在 Google 的内存文件系统 Jimfs 里，目标通道暂时写不进数据时，`transferTo` 会一直重试。现在它会把已经传输的字节数交还给调用者。Google 在[我的原始提交](https://github.com/google/jimfs/pull/553)上调整了实现，通过 [#554](https://github.com/google/jimfs/pull/554) 合入了主分支。
- **输入 15**。Netflix Spectator 的直方图把 15 放进上界为 21 的桶，跳过了 16。我把[怎么算出这个错误下标](../tech/实践/percentile-bucket-boundary.md)写成了笔记，[修复和测试](https://github.com/Netflix/spectator/pull/1363)都已合并。
- **半秒字幕**。在 [xgplayer](https://github.com/bytedance/xgplayer/pull/1990) 里，起点省略零小时、终点写出一小时，整句字幕就会被拼进上一句。可以在[这篇手记](../tech/实践/webvtt-hour-boundary.md)里拖动时间轴，对比修复前后的结果。

## 2026 年的四个测试

只看数组长度，或者只看轮播图最后停在哪一页，会漏掉什么？在[这篇年度开源复盘](../tech/实践/open-source-2026.md)里，可以动手试试 Jolt Physics 的空区间，追踪 Taro 漏掉的回调，检查 Kettu 移动失败后多出的文件，再离线跑一遍 RAGFlow 的 SDK 示例。

## 其他开源实践

我给 Redis 的 Node.js 客户端 [ioredis](https://github.com/redis/ioredis/pull/2354) 修过一个小问题。一个 GET 请求在自动管线里丢了命令名。修复只有一行，解释清楚这一行却值得写一整篇[调试记录](../tech/实践/ioredis-callbuffer.md)。

给 Google Chrome Labs 的 [browser-fs-access](https://github.com/GoogleChromeLabs/browser-fs-access/pull/176) 写测试时，我让两次保存复用同一份配置，第二次却带上了第一次的文件类型。这项修复随 [v0.40.0](https://github.com/GoogleChromeLabs/browser-fs-access/releases/tag/v0.40.0) 发布。

另外三次修复都和时机有关。切换窗口时，[Radix UI](https://github.com/radix-ui/primitives/pull/4364) 的提示框应该关闭。用方向键移动后，[TDesign](https://github.com/Tencent/tdesign-vue-next/pull/7168) 要能用回车选中选项。[Cherry Markdown](https://github.com/Tencent/cherry-markdown/pull/2028) 则要在渲染首个公式前加载 MathJax 扩展。这三项改动都已合并。

在[阿里 ahooks](https://github.com/alibaba/hooks/pull/3059) 里，组件重渲染后，拖拽预览终于能用上新的图片和光标偏移量。在 [AntV G2](https://github.com/antvis/G2/pull/8614) 里，仪表盘可以直接显示 `Ready` 这样的字符串。这两项修复都已合并。

在 Semi Design 里，我修了两个容易被忽略的数据问题。[数字输入框](https://github.com/DouyinFE/semi-design/pull/4130)能保留 `12,34 €` 里的小数部分，[数组过滤函数](https://github.com/DouyinFE/semi-design/pull/4135)也会保留未被指定删除的重复值。

在 AntV，我给 [L7](https://github.com/antvis/L7/pull/3016) 补上了图层不兼容时的提示，也修复了 [G6](https://github.com/antvis/G6/pull/7722) 中松开 Shift 后快捷键状态残留的问题。两项修复都已合并。最近还遇到一个几何问题，两个图形的边界明明交了四次，程序却说没有相交。我把坐标、图解和能跑的例子写进了[这篇手记](../tech/实践/shallow-crossings.md)。

## 关于这些手记

最早收进这个仓库的是 2024 年的算法笔记。后来我开始写消息队列、分布式锁和 AI 应用。现在我更喜欢从一个可以复现的现象写起，留下最小的例子和验证方法。

[按年份翻阅归档](../timeline/)时，可以从[AI 工程月度手记](../tag/月度手记/)跟进模型发布，或在[编程实验](../tag/编程实验/)中找到 Java、前端与数据库的例子。回顾文章按主题月份归档，正文保留实际发布日期。新文章会同步到 [RSS 订阅源](https://steven-267.github.io/My_Blog/rss.xml)。

## 保持联系

可以在 [GitHub](https://github.com/Steven-267) 找到我的开源项目。如果文章里有疏漏，欢迎在[博客仓库](https://github.com/Steven-267/My_Blog/issues)提出来。
