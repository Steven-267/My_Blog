import { hopeTheme } from "vuepress-theme-hope";

import { day, journal, publication } from "./journal.js";

const site = "https://steven-267.github.io/My_Blog";
const image = (fm: Record<string, unknown>) => site + (fm.cover || "/art/" + (fm.art || "mark") + ".svg");

const theme = hopeTheme({
  hostname: "https://steven-267.github.io",
  author: { name: "Steven", url: "https://github.com/Steven-267" },
  repo: "Steven-267/My_Blog",
  docsDir: "src",
  darkmode: "switch",
  navbar: false,
  sidebar: false,
  plugins: {
    blog: false,
    catalog: false,
    seo: {
      isArticle: page => Boolean(page.frontmatter.column),
      canonical: page => page.path === "/404.html" ? null : site + page.path,
      ogp(data, page) {
        const fm = page.frontmatter;
        return {
          ...data,
          "og:image": image(fm),
          "og:locale": page.lang.replace("-", "_"),
          "og:locale:alternate": [page.lang === "zh-CN" ? "en_US" : "zh_CN"],
          ...(fm.column && { "article:published_time": publication(fm.date, fm.releaseTime) }),
          ...(fm.revised && { "article:modified_time": day(fm.revised) }),
        };
      },
      jsonLd(data, page) {
        const fm = page.frontmatter;
        return {
          ...data, inLanguage: page.lang,
          ...(fm.column && {
            image: [image(fm)],
            datePublished: publication(fm.date, fm.releaseTime),
            dateModified: fm.revised ? day(fm.revised) : publication(fm.date, fm.releaseTime),
          }),
        };
      },
    },
    git: false,
    copyCode: { showInMobile: true },
    photoSwipe: true,
    mdEnhance: { mark: true, footnote: true, figure: true, imgLazyload: true },
  },
});

// 在 SEO 插件生成页面信息前，先注册译文和双语索引。
export default ((app) => {
  const base = theme(app);
  return { ...base, plugins: [journal, ...(base.plugins || [])] };
}) satisfies typeof theme;
