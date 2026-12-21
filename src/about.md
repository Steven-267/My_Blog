---
title: 关于我
article: false
---

你好，我是 **Steven**。我用 Java 写后端，用 Vue 做界面，也会到开源项目里追一追自己感兴趣的问题。

## 我在做什么

我写过一个[旅行助手](https://github.com/Steven-267/Steven267_AIHub)，让它调用高德地图查询天气、找周边地点、规划路线。做[聊天界面](https://github.com/Steven-267/spring-ai-protal)时，流式输出和文档检索又给我带来了一批新的问题。

最近我给 Redis 的 Node.js 客户端 [ioredis](https://github.com/redis/ioredis/pull/2354) 修了一个小问题。一个 GET 请求在自动管线里丢了命令名。修复只有一行，解释清楚这一行却值得写一整篇[调试记录](./tech/实践/ioredis-callbuffer.md)。

另外三次修复都和时机有关。切换窗口时，[Radix UI](https://github.com/radix-ui/primitives/pull/4364) 的提示框应该关闭。用方向键移动后，[TDesign](https://github.com/Tencent/tdesign-vue-next/pull/7168) 要能用回车选中选项。[Cherry Markdown](https://github.com/Tencent/cherry-markdown/pull/2028) 则要在渲染首个公式前加载 MathJax 扩展。这三项改动都已合并。

在 AntV，我给 [L7](https://github.com/antvis/L7/pull/3016) 补上了图层不兼容时的提示，也修复了 [G6](https://github.com/antvis/G6/pull/7722) 中松开 Shift 后快捷键状态残留的问题。两项修复都已合并。最近还遇到一个几何问题，两个图形的边界明明交了四次，程序却说没有相交。我把坐标、图解和能跑的例子写进了[这篇手记](./tech/实践/shallow-crossings.md)。

## 关于这些手记

最早收进这个仓库的是 2024 年的算法笔记。后来我开始写消息队列、分布式锁和 AI 应用。现在我更喜欢从一个可以复现的现象写起，留下最小的例子和验证方法。

[按年份翻阅归档](./timeline/)时，可以从[AI 工程月度手记](./tag/月度手记/)跟进模型发布，或在[编程实验](./tag/编程实验/)中找到 Java、前端与数据库的例子。回顾文章按主题月份归档，正文保留实际发布日期。新文章会同步到 [RSS 订阅源](https://steven-267.github.io/My_Blog/rss.xml)。

## 保持联系

可以在 [GitHub](https://github.com/Steven-267) 找到我的开源项目。如果文章里有疏漏，欢迎在[博客仓库](https://github.com/Steven-267/My_Blog/issues)提出来。
