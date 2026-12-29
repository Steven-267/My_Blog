import { defineUserConfig } from "vuepress";
import theme from "./theme.js";
import { pagePatterns } from "./journal.js";

export default defineUserConfig({
  base: "/My_Blog/",
  lang: "en-US",
  title: "Steven’s Notes",
  description: "Field notes on backend development, open source and AI engineering.",
  head: [
    ["link", { rel: "icon", href: "/My_Blog/art/mark.svg", type: "image/svg+xml" }],
    ["script", {}, `try {
      if (location.pathname === '/My_Blog/' && localStorage.getItem('steven-notes:language') === 'zh') {
        location.replace('/My_Blog/zh/' + location.search + location.hash)
      }
    } catch {}`],
    ["meta", { name: "format-detection", content: "telephone=no" }],
  ],
  pagePatterns,
  shouldPrefetch: false,
  theme,
});
