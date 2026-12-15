import { defineUserConfig } from "vuepress";
import theme from "./theme.js";
import { journal, pagePatterns } from "./journal.js";

export default defineUserConfig({
  base: "/My_Blog/",
  lang: "zh-CN",
  title: "Steven’s Notes",
  description: "Steven 的技术手记，记录后端、开源和 AI 应用里的具体问题。",
  head: [
    ["link", { rel: "icon", href: "/My_Blog/art/mark.svg", type: "image/svg+xml" }],
    ["link", { rel: "alternate", href: "/My_Blog/rss.xml", type: "application/rss+xml", title: "Steven’s Notes" }],
    ["meta", { name: "format-detection", content: "telephone=no" }],
  ],
  pagePatterns,
  shouldPrefetch: false,
  theme,
  plugins: [journal],
});
