import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { editions } from './editions.mjs'

const dir = 'src/.vuepress/dist'
const index = readFileSync(join(dir, 'index.html'), 'utf8')
const feed = readFileSync(join(dir, 'rss.xml'), 'utf8')
const archive = readFileSync(join(dir, 'timeline/index.html'), 'utf8')
const monthly = readFileSync(join(dir, 'tag/月度手记/index.html'), 'utf8')
const labs = readFileSync(join(dir, 'tag/编程实验/index.html'), 'utf8')
const { default: posts } = await import('../src/.vuepress/.temp/journal.js')
assert(posts.length > 0 && index.includes('Steven’s Notes'))
assert.equal(posts.length, new Set(posts.map(post => post.path)).size)
assert.equal(posts.length, feed.match(/<item>/g)?.length)
for (const post of posts) {
  assert(existsSync(join(dir, decodeURIComponent(post.path))), post.path)
  assert(existsSync(join(dir, 'art', post.art + '.svg')), post.art)
  assert(feed.includes(post.path), post.title)
  if (post.reviewMonth) {
    const page = readFileSync(join(dir, decodeURIComponent(post.path)), 'utf8')
    for (const listing of [archive, post.series === '月度手记' ? monthly : labs]) {
      assert(listing.includes(post.path) && listing.includes(post.monthLabel), post.title)
    }
    if (post.series === '月度手记') {
      assert(existsSync(join(dir, post.cover)) && page.includes(post.cover), post.title)
      assert(existsSync(join(dir, 'experiments', post.experiment)), post.title)
      assert(page.includes('class="lab-plot"') && page.includes(post.experiment), post.title)
    }
    assert(page.includes('发布于 ' + post.published) && page.includes(post.monthLabel), post.title)
    const item = feed.split('<item>').find(entry => entry.includes(post.path))
    assert(item.includes(post.monthLabel), post.title)
    const pubDate = item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1]
    assert.equal(new Date(pubDate).toISOString().slice(0, 10), post.published, post.title)
  }
}
const now = process.env.BLOG_AS_OF ? new Date(process.env.BLOG_AS_OF) : new Date()
for (const { publicPath, ready } of editions(now)) {
  assert.equal(existsSync(join(dir, publicPath)), ready, publicPath)
  assert.equal(posts.some(p => decodeURIComponent(p.path) === '/' + publicPath), ready, publicPath)
}
console.log('站点、排期和 RSS 校验通过，共 ' + posts.length + ' 篇。')
