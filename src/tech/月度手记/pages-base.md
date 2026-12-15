---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-07"
column: 前端开发
art: route
title: GitHub Pages 部署到子目录，为什么首页有图，内页却 404？
description: 拿本站的图标做实验，用 new URL 算出浏览器真正请求的地址，再检查 VuePress 的 base、动态图片和页面图标各在哪里拼接路径。
category:
  - 技术教程
tag:
  - 编程实验
  - GitHub Pages
  - VuePress
  - 前端
  - URL
author: Steven267
isOriginal: true
---

假设把这个博客左上角的图标写成 `src="./art/mark.svg"`。在首页打开，图标能显示。把同一段 HTML 放进技术专栏，刷新页面，图片就找不到了。

可以拿本站的两个真实地址试一试。[首页](https://steven-267.github.io/My_Blog/)和[技术专栏](https://steven-267.github.io/My_Blog/tech/)只差一层目录。对浏览器来说，这一层足以改变图片的去向。

## 用控制台算出请求地址

下面这段代码只做 URL 解析，不会发网络请求。在浏览器控制台或 Node.js 里都能跑。

```js
const originURL = 'https://steven-267.github.io'
const cases = [
  ['/My_Blog/',      './art/mark.svg'],
  ['/My_Blog/tech/', './art/mark.svg'],
  ['/My_Blog/tech/', '/art/mark.svg'],
  ['/My_Blog/tech/', '/My_Blog/art/mark.svg'],
  ['/My_Blog',       './art/mark.svg']
]
const paths = cases.map(([page, src]) => ({
  page, src, path: new URL(src, originURL + page).pathname
}))
console.table(paths)
```

我按算出的路径逐一发了 GET 请求，结果如下。

| 作为基准的页面路径 | 图片写法 | 实际图片路径 | HTTP |
| --- | --- | --- | --- |
| `/My_Blog/` | `./art/mark.svg` | `/My_Blog/art/mark.svg` | 200 |
| `/My_Blog/tech/` | `./art/mark.svg` | `/My_Blog/tech/art/mark.svg` | 404 |
| `/My_Blog/tech/` | `/art/mark.svg` | `/art/mark.svg` | 404 |
| `/My_Blog/tech/` | `/My_Blog/art/mark.svg` | `/My_Blog/art/mark.svg` | 200 |
| `/My_Blog` | `./art/mark.svg` | `/art/mark.svg` | 404 |

排查时，我会先看错误路径究竟多了哪一段，或者少了哪一段。

多出来一个 `tech/`，说明图片地址跟着当前文档的目录走了。少了 `My_Blog/`，就要检查有没有把路径写成以单个斜杠开头。这里的 `/` 指向域名根目录。[GitHub Pages 的项目站点](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)默认还要在域名后面加一层仓库名。

## 为什么少写最后一个斜杠，整个仓库名就没了？

再看表格的最后一行。按照[相对 URL 的解析规则](https://developer.mozilla.org/en-US/docs/Web/API/URL_API/Resolving_relative_references)，解析 `./art/mark.svg` 时，要从基准地址中最后一个斜杠所在的位置往后接。

- `/My_Blog/` 的最后一个斜杠在仓库名后面，保留了整个目录。
- `/My_Blog` 的最后一个斜杠在仓库名前面，拼出来只剩 `/art/mark.svg`。

这里有个容易误判的细节。直接访问本站的 `/My_Blog`，我实测经过一次重定向，最终打开了 `/My_Blog/`。地址栏输入时少写一个斜杠，网站照样能用。把同样的字符串交给 `new URL`，它只根据传入的文本计算结果，根本没有机会看服务器的重定向。

如果页面声明了 HTML 的 `<base>`，还要以实际生效的文档基准地址为准。在开发者工具里选中一张普通图片，可以分别查看元素的 `src` 属性原文、`document.baseURI` 和浏览器选中的 `currentSrc`，对照三者就能看出路径在哪一步发生了变化。

如果请求的是外部 CSS 里的背景图，还得换一个起点。假设样式表在 `/My_Blog/css/site.css`，样式中的 `url(../art/mark.svg)` 会先从 `css/` 退回上一级，再去找 `art/`。把同一行挪到另一个目录的样式表里，图片路径也会跟着变化。

## 在 VuePress 里把前缀加一次

这个博客把图标放在 `src/.vuepress/public/art/mark.svg`。部署后能直接打开的文件是 [mark.svg](https://steven-267.github.io/My_Blog/art/mark.svg)。要让首页和文章页都指到这里，可以对照三处配置。

1. [站点配置](https://github.com/Steven-267/My_Blog/blob/c3106a7/src/.vuepress/config.ts)里把 `base` 设为 `"/My_Blog/"`，首尾都有斜杠。构建工具就知道站点会挂在哪个目录。
2. [导航组件](https://github.com/Steven-267/My_Blog/blob/c3106a7/src/.vuepress/components/Journal.vue)使用 `withBase('/art/mark.svg')` 生成动态图片路径。传给这个函数的路径里省去仓库名，避免重复拼接。[VuePress 的资源指南](https://vuepress.vuejs.org/guide/assets.html#base-helper)也给出了这种写法。
3. 浏览器标签页上的图标由 `head` 里的 `link` 指定。[VuePress 配置文档](https://vuepress.vuejs.org/reference/config.html#base)明确说明，`head` 的属性值不会自动补前缀。本站这里直接写了 `/My_Blog/art/mark.svg`。

用浏览器分别打开首页和技术专栏，查看页面源代码，就能看到导航图片的 `src` 和标签页图标的 `href` 最终都指向同一个地址。

还有一种情况，图片地址看着已经对了，响应状态也是 200，页面却依旧空着。打开网络面板的响应内容，确认拿到的是 SVG 图形，而非站点的兜底 HTML。本站这张图标的实际响应类型为 `image/svg+xml`。

如果将来换成独立域名并把站点挪到根目录，记得一起检查 `head` 里手写的图标和 RSS 地址。发布后再从一篇深层文章的链接直接进入，刷新一次。只看首页的话，表格里第二行那种问题很容易漏掉。
