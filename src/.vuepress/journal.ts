import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import matter from "gray-matter";
import { createPage, type App, type Page, type Plugin } from "vuepress/core";
import { editions } from "../../scripts/editions.mjs";
import { routes, slug } from "./languages.js";
import { english } from "./labels.js";

const origin = "https://steven-267.github.io";
const now = process.env.BLOG_AS_OF ? new Date(process.env.BLOG_AS_OF) : new Date();

// 先筛选中文原稿，再为已到期的文章建立英文页，两种语言共用一份排期。
export const pagePatterns = [
  "**/*.md", "!.vuepress", "!node_modules",
  ...editions(now).filter(item => !item.ready).map(item => "!" + item.source),
];

export function day(value: unknown) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "").slice(0, 10);
}

function escapeXml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function publication(date: unknown, time: unknown) {
  return day(date) + "T" + (time ?? "09:00") + ":00+08:00";
}

function absolute(app: App, path: string) {
  return new URL(app.options.base + path.slice(1), origin).href;
}

function pair(app: App, zh: Page, en: Page) {
  for (const page of [zh, en]) {
    const chinese = page === zh;
    page.frontmatter.otherPath = chinese ? en.path : zh.path;
    const head = page.frontmatter.head ??= [];
    for (const [hreflang, path] of [["zh-CN", zh.path], ["en", en.path], ["x-default", en.path]]) {
      head.push(["link", { rel: "alternate", hreflang, href: absolute(app, path) }]);
    }
    const feed = chinese ? routes.zh.feed : routes.en.feed;
    head.push(["link", { rel: "alternate", type: "application/rss+xml", href: absolute(app, feed), title: "Steven’s Notes" }]);
  }
}

async function addTranslation(app: App, original: Page) {
  const file = app.dir.source("../translations/en", original.filePathRelative!);
  const { data, content } = matter(readFileSync(file, "utf8"));
  const fm = original.frontmatter;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.slug ?? "") || !content.trim()) {
    throw new Error("英文路径或正文无效 " + file);
  }
  for (const key of ["title", "description", "highlight", "revisionNote", "coverAlt"]) {
    if (fm[key] && !data[key]?.trim()) throw new Error(file + " 缺少 " + key);
  }
  const path = "/posts/" + data.slug + ".html";
  if (app.pages.some(p => p.path === path)) throw new Error("重复路径 " + path);
  const cover = String(fm.cover || "").replace(/\.svg$/, ".en.svg");
  const translated = await createPage(app, {
    path, content,
    frontmatter: {
      lang: "en-US", title: data.title, description: data.description, highlight: data.highlight,
      coverAlt: data.coverAlt, revisionNote: data.revisionNote, author: fm.author, date: fm.date,
      releaseTime: fm.releaseTime, added: fm.added, written: fm.written, revised: fm.revised,
      art: fm.art, cover: cover && existsSync(app.dir.public(cover.slice(1))) ? cover : fm.cover,
      experiment: fm.experiment, reviewMonth: fm.reviewMonth,
      reviewSpan: fm.reviewSpan ? "1–15" : undefined, series: fm.series && english(String(fm.series)),
      column: english(String(fm.column)), tag: (fm.tag as string[]).map(english),
      category: (fm.category as string[]).map(english),
    },
  });
  app.pages.push(translated);
  pair(app, original, translated);
}

async function addIndexes(app: App, originals: Page[]) {
  const { zh, en } = routes;
  async function index(zhPath: string, enPath: string, zhTitle: string, enTitle: string, section: string, prefix?: string) {
    const make = (path: string, title: string, lang: string) => createPage(app, {
      path, frontmatter: {
        title, section, lang, prefix, article: false,
        description: lang === "zh-CN" ? "按「" + title + "」浏览 Steven 的技术手记。" : "Browse " + title + " on Steven’s Notes.",
      },
    });
    const left = await make(zhPath, zhTitle, "zh-CN");
    const right = await make(enPath, enTitle, "en-US");
    app.pages.push(left, right);
    pair(app, left, right);
  }
  await index(zh.archive, en.archive, "文章归档", "Archive", "archive");
  await index(zh.columns, en.columns, "专栏", "Collections", "columns");
  await index(zh.topics, en.topics, "标签", "Topics", "topics");
  await index(zh.articles, en.articles, "所有文章", "All articles", "articles");
  await index(zh.featured, en.featured, "精选文章", "Selected articles", "featured");
  const tags = new Map<string, string>();
  const categories = new Set<string>();
  const folders = new Set<string>();
  for (const page of originals) {
    for (const tag of page.frontmatter.tag as string[]) tags.set(slug(tag), tag);
    for (const name of page.frontmatter.category as string[]) categories.add(name);
    const segments = decodeURIComponent(page.path).split("/").slice(1, -1);
    for (let i = 1; i <= segments.length; i++) folders.add(segments.slice(0, i).join("/"));
  }
  for (const [key, label] of tags) {
    await index(zh.topics + key + "/", en.topics + slug(english(label)) + "/", label, english(label), "tag");
  }
  for (const name of categories) {
    await index(zh.columns + name + "/", en.columns + slug(english(name)) + "/", name, english(name), "category");
  }
  for (const folder of folders) {
    const parts = folder.split("/");
    const title = parts.at(-1)!;
    // 历史目录“月度手记”收录编程实验，“AI月刊”才对应“月度手记”标签。
    const folderLabel = (name: string) => english(name === "月度手记" ? "编程实验" : name);
    const path = "/sections/" + parts.map(name => slug(folderLabel(name))).join("/") + "/";
    await index("/" + folder + "/", path, title === "tech" ? "技术文章" : title === "leetcode" ? "算法笔记" : title === "月度手记" ? "编程实验" : title,
      folderLabel(title), "folder", "/" + folder + "/");
  }
  // 保留早期误拼的 LeetCode 标签。
  app.pages.push(await createPage(app, {
    path: "/tag/leecode/",
    frontmatter: { title: "LeetCode", description: "浏览 Steven 的 LeetCode 算法笔记。", lang: "zh-CN", section: "tag", otherPath: "/topics/leetcode/", article: false },
  }));
}

function entry(page: Page) {
  const fm = page.frontmatter;
  const locale = page.lang === "zh-CN" ? "zh" : "en";
  const reviewMonth = String(fm.reviewMonth ?? "");
  const published = day(fm.date);
  const date = day(fm.added ?? fm.date);
  if (reviewMonth && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(reviewMonth) || reviewMonth > published.slice(0, 7))) {
    throw new Error(page.path + " 的回顾月份无效");
  }
  const month = Number(reviewMonth.slice(5));
  const shortMonth = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month - 1];
  const monthLabel = !reviewMonth ? "" : locale === "zh" ? month + " 月" + (fm.reviewSpan || "") + "回顾"
    : shortMonth + (fm.reviewSpan ? " " + fm.reviewSpan : "") + " review";
  const body = page.content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const duration = locale === "zh" ? body.replace(/\s+/g, "").length / 420 : body.trim().split(/\s+/).length / 220;
  return {
    path: page.path, locale, otherPath: String(fm.otherPath), title: page.title, description: String(fm.description),
    column: fm.column, art: fm.art, series: fm.series, cover: fm.cover, coverAlt: fm.coverAlt, highlight: fm.highlight,
    experiment: fm.experiment, tags: fm.tag as string[], categories: fm.category as string[],
    date, published, releaseTime: String(fm.releaseTime ?? "09:00"), written: day(fm.written ?? fm.date),
    archiveKey: reviewMonth || date, reviewMonth, monthLabel, revised: day(fm.revised), revisionNote: fm.revisionNote,
    minutes: Math.max(1, Math.ceil(duration)),
  };
}

async function writeFeed(app: App, posts: ReturnType<typeof entry>[], locale: "zh" | "en") {
  const links = routes[locale];
  const zh = locale === "zh";
  const items = posts.filter(p => p.locale === locale)
    .sort((a, b) => b.published.localeCompare(a.published) || b.releaseTime.localeCompare(a.releaseTime))
    .map(post => {
      const link = absolute(app, post.path);
      const date = new Date(publication(post.published, post.releaseTime)).toUTCString();
      const label = post.reviewMonth ? post.reviewMonth.slice(0, 4) + (zh ? " 年 " : " ") + post.monthLabel + " · " : "";
      return "<item><title>" + escapeXml(label + post.title) + "</title><link>" + link +
        "</link><guid>" + link + "</guid><pubDate>" + date + "</pubDate><description>" +
        escapeXml(post.description) + "</description></item>";
    });
  const feed = '<?xml version="1.0" encoding="utf-8"?>\n<rss version="2.0"><channel>' +
    '<title>Steven’s Notes</title><link>' + absolute(app, links.home) +
    '</link><description>' + (zh ? 'Steven 的技术手记' : 'Engineering notes by Steven') +
    '</description><language>' + (zh ? 'zh-CN' : 'en') + '</language>\n' +
    items.join("\n") + "\n</channel></rss>";
  await app.writeTemp(links.feed.slice(1), feed);
}

export const journal: Plugin = {
  name: "steven-notes",
  extendsPageOptions(options, app) {
    if (options.filePath && ![app.dir.source("README.md"), app.dir.source("about.md")].includes(options.filePath)) {
      options.frontmatter = { ...options.frontmatter, lang: "zh-CN" };
    }
  },
  async onInitialized(app) {
    const find = (path: string) => app.pages.find(p => p.path === path)!;
    pair(app, find(routes.zh.home), find(routes.en.home));
    pair(app, find(routes.zh.about), find(routes.en.about));
    const originals = app.pages.filter(p => p.filePathRelative && p.frontmatter.column);
    for (const page of originals) await addTranslation(app, page);
    await addIndexes(app, originals);
    const seen = new Set<string>();
    for (const page of app.pages) {
      if (seen.has(page.path)) throw new Error("重复路径 " + page.path);
      seen.add(page.path);
    }
  },
  async onPrepared(app) {
    const posts = app.pages.filter(p => p.frontmatter.column).map(entry)
      .sort((a, b) => b.archiveKey.localeCompare(a.archiveKey) || b.releaseTime.localeCompare(a.releaseTime)
        || Number(Boolean(b.cover)) - Number(Boolean(a.cover)) || b.written.localeCompare(a.written)
        || a.path.localeCompare(b.path));
    await app.writeTemp("journal.js", "export default " + JSON.stringify(posts));
    if (app.env.isBuild) await Promise.all([writeFeed(app, posts, "zh"), writeFeed(app, posts, "en")]);
  },
  onGenerated(app) {
    for (const { feed } of Object.values(routes)) {
      copyFileSync(app.dir.temp(feed.slice(1)), app.dir.dest(feed.slice(1)));
    }
    // 两种语言共享同一份可执行脚本，防止下载内容与正文漂移。
    for (const page of app.pages) {
      const name = page.frontmatter.experiment;
      if (!name || page.lang !== "zh-CN") continue;
      const parts = [...page.content.matchAll(/^```python\n([\s\S]*?)^```[ \t]*$/gm)];
      if (!/^[a-z0-9-]+\.py$/.test(String(name)) || !parts.length) {
        throw new Error(page.path + " 缺少可下载的实验代码或文件名无效");
      }
      mkdirSync(app.dir.dest("experiments"), { recursive: true });
      writeFileSync(app.dir.dest("experiments/" + name), parts.map(m => m[1]).join("\n"));
    }
  },
};
