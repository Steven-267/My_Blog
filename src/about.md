---
title: About me
description: How I work on Java services, Vue interfaces and small, reproducible bugs in open source projects.
article: false
---

I’m **Steven**. I build backend services with Java and web interfaces with Vue. When a bug catches my eye, I like to find the smallest input that explains it.

## What I build

I built a [travel assistant](https://github.com/Steven-267/Steven267_AIHub) that calls Amap to check the weather, find nearby places and plan routes. Building its [chat interface](https://github.com/Steven-267/spring-ai-protal) drew me into the details of streaming responses and document retrieval.

## A zero, a fifteen and half a second

Three inputs stand out from my open source work.

- **Zero bytes.** When a destination channel could temporarily accept no data, `transferTo` in Google's Jimfs kept trying. Now it returns the bytes transferred so far. The maintainers adapted [my original patch](https://github.com/google/jimfs/pull/553) and merged it through [#554](https://github.com/google/jimfs/pull/554).
- **A sample of 15.** Netflix Spectator put it in a histogram bucket ending at 21, skipping 16. I wrote up [the index calculation](./posts/percentile-bucket-boundary.html) and the team merged [the fix and tests](https://github.com/Netflix/spectator/pull/1363).
- **Half a second of subtitles.** A cue starting just before the one-hour mark could become part of the preceding cue in [xgplayer](https://github.com/bytedance/xgplayer/pull/1990). [Move the playhead](./posts/webvtt-hour-boundary.html) to compare the two parsers.

## Four tests from 2026

What would a test miss if it checked only the final array size or the last slide on screen? In [my 2026 open source review](./posts/open-source-2026.html), you can move an empty range through a Jolt Physics array, follow a missing Taro callback, inspect a failed move in Kettu and try a RAGFlow SDK example offline.

## Other fixes

In [ioredis](https://github.com/redis/ioredis/pull/2354), a GET request lost its command name in an automatic pipeline. The fix took one line. [Explaining it](./posts/ioredis-callbuffer.html) took a little longer.

When testing [browser-fs-access](https://github.com/GoogleChromeLabs/browser-fs-access/pull/176), I reused the same options for two saves. The second save inherited the first file’s type. The fix shipped in [v0.40.0](https://github.com/GoogleChromeLabs/browser-fs-access/releases/tag/v0.40.0).

Several bugs came down to timing. [Radix UI](https://github.com/radix-ui/primitives/pull/4364) needed to close a tooltip when the window lost focus. [TDesign](https://github.com/Tencent/tdesign-vue-next/pull/7168) needed to accept Enter after arrow-key navigation. [Cherry Markdown](https://github.com/Tencent/cherry-markdown/pull/2028) needed to load MathJax extensions before the first formula. All three fixes have been merged.

In [Alibaba ahooks](https://github.com/alibaba/hooks/pull/3059), a drag preview now picks up the new image and cursor offset after a render. In [AntV G2](https://github.com/antvis/G2/pull/8614), a gauge can display a literal label such as `Ready`. Both fixes have been merged.

Two fixes in Semi Design cover small details that matter when editing data. [InputNumber](https://github.com/DouyinFE/semi-design/pull/4130) keeps the cents in a value like `12,34 €`. [The array filter](https://github.com/DouyinFE/semi-design/pull/4135) preserves repeated values that should stay in the list.

I also contributed a warning for incompatible map layers in [AntV L7](https://github.com/antvis/L7/pull/3016) and fixed a lingering shortcut after releasing Shift in [G6](https://github.com/antvis/G6/pull/7722). A geometry bug in the same ecosystem sent me looking for [four missing intersections](./posts/shallow-crossings.html). The article includes the coordinates, a diagram and a runnable example.

## About these notes

The earliest notes in this repository cover algorithms and date back to 2024. Later I started writing about message queues, distributed locks and AI applications. These days I try to leave a small example and a way to check the result.

The [archive](./archive/) lists [AI Monthly](./topics/ai-monthly/) and [Coding labs](./topics/coding-labs/) by the month they cover. The actual publication date appears on each article. Subscribe to the [English RSS feed](https://steven-267.github.io/My_Blog/feed.xml) for new notes.

## Get in touch

Find my projects on [GitHub](https://github.com/Steven-267). If you spot a mistake, please [open an issue](https://github.com/Steven-267/My_Blog/issues).
