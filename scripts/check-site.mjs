import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { load } from 'cheerio'
import { editions } from './editions.mjs'
import { buildIndex, search } from '../src/.vuepress/components/search.mjs'
import posts from '../src/.vuepress/.temp/journal.js'

const dir = 'src/.vuepress/dist'
const base = 'https://steven-267.github.io/My_Blog/'
const file = path => join(dir, decodeURIComponent(path), path.endsWith('/') ? 'index.html' : '')
const read = path => readFileSync(file(path), 'utf8')
const xml = path => load(read(path), { xmlMode: true })
const relative = url => new URL(url, base).pathname.slice('/My_Blog'.length)
const sitemap = xml('/sitemap.xml')('loc').map((_, el) => relative(el.children[0].data)).get()
const files = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html') && f !== '404.html')
assert.equal(sitemap.length, files.length)
assert.equal(sitemap.length, new Set(sitemap).size)
const byPath = new Map(posts.map(p => [p.path, p]))
assert(posts.length && byPath.size === posts.length)
const pairs = new Map()
const ids = new Map()
const anchors = []

for (const path of sitemap) {
  const $ = load(read(path))
  const lang = $('html').attr('lang')
  assert(['zh-CN', 'en-US'].includes(lang), path)
  assert.equal($('link[rel=canonical]').attr('href'), base + path.slice(1), path)
  const switcher = $('.language a')
  assert.equal(switcher.length, 1, path)
  const other = relative(switcher.attr('href'))
  pairs.set(path, { lang, other })
  assert($('h1').length && $('h1').first().text() !== 'Page not found' && $('h1').first().text() !== '没找到这篇手记', path)
  assert.equal($('header .brand').attr('href'), lang === 'zh-CN' ? '/My_Blog/zh/' : '/My_Blog/', path)
  ids.set(path, new Set($('[id]').map((_, el) => el.attribs.id).get()))
  for (const element of $('a[href], img[src], link[href], script[src]').toArray()) {
    const raw = element.attribs.href ?? element.attribs.src
    const url = new URL(raw, base + path.slice(1))
    if (!url.href.startsWith(base)) continue
    const local = relative(url)
    assert(existsSync(file(local)), path + ' → ' + local)
    if (url.hash && (local.endsWith('/') || local.endsWith('.html'))) {
      anchors.push([path, local, decodeURIComponent(url.hash.slice(1))])
    }
  }
  if (path === '/tag/leecode/') continue
  const alternate = locale => relative($('link[hreflang="' + locale + '"]').attr('href'))
  assert.equal(alternate(lang === 'zh-CN' ? 'en' : 'zh-CN'), other, path)
  assert.equal(alternate('x-default'), lang === 'zh-CN' ? other : path, path)
  assert.equal(relative($('link[type="application/rss+xml"]').attr('href')), lang === 'zh-CN' ? '/rss.xml' : '/feed.xml', path)
  const post = byPath.get(path)
  if (!post) continue
  assert.deepEqual($('.chapters a').map((_, el) => el.attribs.href).get(), $('.outline a').map((_, el) => el.attribs.href).get(), path)
  const patch = $('.byline .patch').attr('href')
  if (patch) assert($('.prose a').toArray().some(el => el.attribs.href === patch || el.attribs.href === patch + '/files'), path)
  assert.equal(post.otherPath, other, path)
  assert.equal($('.copy > h1').text(), post.title, path)
  assert($('.reader .prose').text().trim().length > 50, path)
  assert(existsSync(file('/art/' + post.art + '.svg')), path)
  if (post.cover) assert(existsSync(file(post.cover)) && $('.column-cover').attr('src') === '/My_Blog' + post.cover, path)
  if (post.experiment) {
    assert($('.lab-plot').length && $('.lab-source').attr('download') === post.experiment, path)
    assert(existsSync(file('/experiments/' + post.experiment)), path)
  }
  const data = JSON.parse($('script[type="application/ld+json"]').html())
  assert.equal(data.inLanguage, lang)
  assert.equal(data.datePublished, post.published + 'T' + post.releaseTime + ':00+08:00', path)
  assert.equal($('meta[property="article:published_time"]').attr('content'), data.datePublished, path)
  assert(data.image[0].startsWith(base) && existsSync(file(relative(data.image[0]))), path)
  if (post.revised) assert.equal(data.dateModified, post.revised)
  if (post.reviewMonth) {
    assert($('.byline').text().includes(post.published) && $('.review-trail').text().includes(post.monthLabel), path)
  }
}

for (const [path, { lang, other }] of pairs) {
  assert.equal(pairs.get(other)?.lang, lang === 'zh-CN' ? 'en-US' : 'zh-CN', path)
  if (path !== '/tag/leecode/') assert.equal(pairs.get(other)?.other, path, path)
}
for (const [path, target, anchor] of anchors) {
  assert(ids.get(target)?.has(anchor), path + ' → ' + target + '#' + anchor)
}

for (const locale of ['zh', 'en']) {
  const zh = locale === 'zh'
  const localized = posts.filter(p => p.locale === locale)
  const home = load(read(zh ? '/zh/' : '/'))
  const selected = relative(home('.actions .primary').attr('href'))
  assert.equal(selected, zh ? '/star/' : '/featured/')
  const picks = load(read(selected))
  const articles = picks('.picks .post-card, .picks .row-link').map((_, el) => relative(el.attribs.href)).get()
  assert.equal(new Set(articles).size, 9)
  assert(articles.every(path => byPath.get(path)?.locale === locale))
  assert.equal(picks('.picks .patch').length, 3)
  const index = buildIndex(localized, posts)
  for (const query of ['股票代码', 'Qlib 股票代码', 'ＱＬＩＢ', 'How Qlib lost']) {
    const matches = search(index, query)
    assert.equal(matches[0].post.locale, locale)
    assert(matches[0].post.path.endsWith('/qlib-leading-zeros.html'), query)
    assert.equal(new Set(matches.map(m => m.post.path)).size, matches.length)
  }
  assert.equal(search(index, 'qlib nonexistentkeyword').length, 0)
  const feed = xml(zh ? '/rss.xml' : '/feed.xml')
  const archive = read(zh ? '/timeline/' : '/archive/')
  const monthly = read(zh ? '/tag/月度手记/' : '/topics/ai-monthly/')
  const labs = read(zh ? '/tag/编程实验/' : '/topics/coding-labs/')
  const items = new Map(feed('item').toArray().map(el => [relative(feed(el).find('guid').text()), feed(el)]))
  assert.equal(feed('language').text(), zh ? 'zh-CN' : 'en')
  assert.equal(localized.length * 2, posts.length)
  assert.equal(items.size, localized.length)
  assert.equal(feed('item').length, localized.length)
  for (const post of localized) {
    const other = byPath.get(post.otherPath)
    assert(other && other.locale !== locale && other.published === post.published && other.releaseTime === post.releaseTime, post.path)
    const item = items.get(post.path)
    assert(item && item.find('title').text().endsWith(post.title), post.path)
    assert.equal(relative(item.find('link').text()), post.path)
    assert.equal(Date.parse(item.find('pubDate').text()), Date.parse(post.published + 'T' + post.releaseTime + ':00+08:00'), post.path)
    assert(archive.includes(post.path), post.path)
    if (post.reviewMonth) {
      const listing = post.experiment ? monthly : labs
      assert(listing.includes(post.path) && listing.includes(post.monthLabel) && item.find('title').text().includes(post.monthLabel), post.path)
    }
  }
}
const now = process.env.BLOG_AS_OF ? new Date(process.env.BLOG_AS_OF) : new Date()
for (const { source, publicPath, ready } of editions(now)) {
  const slug = readFileSync(join('translations/en', source), 'utf8').match(/^slug: ["']?([a-z0-9-]+)/m)?.[1]
  assert(slug, source)
  for (const path of [encodeURI('/' + publicPath), '/posts/' + slug + '.html']) {
    assert.equal(existsSync(file(path)), ready, path)
    assert.equal(byPath.has(path), ready, path)
    assert.equal(pairs.has(path), ready, path)
  }
}
console.log('通过双语页面、切换、链接、排期和 RSS 校验，共 ' + posts.length / 2 + ' 对文章，' + sitemap.length + ' 个索引页面。')
