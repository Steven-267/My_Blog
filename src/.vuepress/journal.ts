import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { editions } from "../../scripts/editions.mjs";
import { createPage, type Plugin } from "vuepress/core";

const origin = "https://steven-267.github.io";
const now = process.env.BLOG_AS_OF ? new Date(process.env.BLOG_AS_OF) : new Date();

// 从构建入口排除尚未发布的稿件，防止搜索、标签、站点地图提前收录。
export const pagePatterns = [
  "**/*.md", "!.vuepress", "!node_modules",
  ...editions(now).filter(item => !item.ready).map(item => "!" + item.source),
];

function day(value: unknown) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "").slice(0, 10);
}

function escapeXml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export const journal: Plugin = {
  name: "steven-notes",
  async onInitialized(app) {
    // 旧文章曾把 LeetCode 拼成 leecode，继续保留历史标签页。
    if (!app.pages.some(p => p.path === "/tag/leecode/")) {
      app.pages.push(await createPage(app, {
        path: "/tag/leecode/", frontmatter: { title: "LeetCode", article: false },
      }));
    }
  },
  async onPrepared(app) {
    const posts = app.pages.filter(page => page.filePathRelative && page.frontmatter.column)
      .map(page => {
        const fm = page.frontmatter;
        const chars = page.content.replace(/\s+/g, "").length;
        // 回顾月份用于编排，发布日期仍由 date 提供给文章、SEO 和 RSS。
        const reviewMonth = String(fm.reviewMonth ?? "");
        const published = day(fm.date);
        const date = day(fm.added ?? fm.date);
        if (reviewMonth && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(reviewMonth) || reviewMonth > published.slice(0, 7))) {
          throw new Error(page.path + " 的回顾月份无效");
        }
        const archiveKey = reviewMonth || date;
        const monthLabel = reviewMonth
          ? Number(reviewMonth.slice(5)) + " 月" + (fm.reviewSpan || "") + "回顾"
          : "";
        return {
          path: page.path, title: page.title, description: String(fm.description),
          column: fm.column, art: fm.art, series: fm.series, cover: fm.cover, coverAlt: fm.coverAlt, highlight: fm.highlight,
          experiment: fm.experiment, tags: fm.tag || [], categories: fm.category || [],
          date, published, releaseTime: fm.releaseTime ?? "09:00", written: day(fm.written ?? fm.date), archiveKey, reviewMonth, monthLabel,
          revised: day(fm.revised), revisionNote: fm.revisionNote,
          minutes: Math.max(1, Math.ceil(chars / 420)),
        };
      }).sort((a, b) => b.archiveKey.localeCompare(a.archiveKey) || Number(Boolean(b.cover)) - Number(Boolean(a.cover)) || b.written.localeCompare(a.written) || a.path.localeCompare(b.path, "zh-CN"));
    await app.writeTemp("journal.js", "export default " + JSON.stringify(posts));

    if (app.env.isBuild) {
      const items = [...posts].sort((a, b) => b.published.localeCompare(a.published)).map(post => {
        const link = new URL(app.options.base + post.path.slice(1), origin).href;
        const date = new Date(post.published + "T" + post.releaseTime + ":00+08:00").toUTCString();
        const label = post.reviewMonth ? post.reviewMonth.slice(0, 4) + " 年 " + post.monthLabel + " · " : "";
        return "<item><title>" + escapeXml(label + post.title) + "</title><link>" + link +
          "</link><guid>" + link + "</guid><pubDate>" + date + "</pubDate><description>" +
          escapeXml(post.description) + "</description></item>";
      });
      const feed = '<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0"><channel>' +
        '<title>Steven’s Notes</title><link>' + origin + app.options.base +
        '</link><description>Steven 的技术手记</description><language>zh-CN</language>\n' +
        items.join("\n") + "\n</channel></rss>";
      await app.writeTemp("rss.xml", feed);
    }
  },
  onGenerated(app) {
    copyFileSync(app.dir.temp("rss.xml"), app.dir.dest("rss.xml"));
    // 从正文生成下载文件，读者拿到的脚本和展示的代码始终一致。
    for (const page of app.pages) {
      const name = page.frontmatter.experiment;
      if (!name) continue;
      const parts = [...page.content.matchAll(/^```python\n([\s\S]*?)^```[ \t]*$/gm)];
      if (!/^[a-z0-9-]+\.py$/.test(String(name)) || !parts.length) {
        throw new Error(page.path + " 缺少可下载的实验代码或文件名无效");
      }
      mkdirSync(app.dir.dest("experiments"), { recursive: true });
      writeFileSync(app.dir.dest("experiments/" + name), parts.map(m => m[1]).join("\n"));
    }
  },
};
