// 保留现有中文文章、标签、归档和订阅地址。英文版采用独立的静态路径。
export const routes = {
  en: {
    home: "/", about: "/about.html", archive: "/archive/", columns: "/collections/",
    topics: "/topics/", ai: "/topics/ai-monthly/", labs: "/topics/coding-labs/",
    feed: "/feed.xml", articles: "/articles/", featured: "/featured/",
  },
  zh: {
    home: "/zh/", about: "/zh/about.html", archive: "/timeline/", columns: "/category/",
    topics: "/tag/", ai: "/tag/月度手记/", labs: "/tag/编程实验/",
    feed: "/rss.xml", articles: "/article/", featured: "/star/",
  },
};

export const columns = {
  en: ["Backend", "Frontend", "Applied AI", "Open source", "Algorithms", "Essays"],
  zh: ["后端开发", "前端开发", "AI 应用", "开源实践", "算法笔记", "随笔"],
};

export function slug(label: string) {
  return label.toLowerCase().replaceAll(" ", "-");
}
