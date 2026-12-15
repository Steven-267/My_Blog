import { hopeTheme } from "vuepress-theme-hope";

export default hopeTheme({
  hostname: "https://steven-267.github.io",
  author: { name: "Steven", url: "https://github.com/Steven-267" },
  repo: "Steven-267/My_Blog",
  docsDir: "src",
  darkmode: "switch",
  navbar: false,
  sidebar: false,
  blog: true,
  plugins: {
    blog: true,
    git: false,
    copyCode: { showInMobile: true },
    photoSwipe: true,
    mdEnhance: { mark: true, footnote: true, figure: true, imgLazyload: true },
  },
});
