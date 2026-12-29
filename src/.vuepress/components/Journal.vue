<script setup>
import { computed } from 'vue'
import { Content, withBase } from 'vuepress/client'
import { slug } from '../languages'
import { useJournal } from './useJournal'
import Icon from './Icon.vue'
import Selected from './Selected.vue'
import Feed from './Feed.vue'
import Search from './Search.vue'
import Reader from './Reader.vue'

const { page, en, t, paths, posts, columns, topic, count, minutes } = useJournal()
const path = computed(() => decodeURIComponent(page.value.path))
const meta = computed(() => page.value.frontmatter)
const post = computed(() => posts.value.find(p => p.path === page.value.path))
const nav = computed(() => [
  [t('首页', 'Home'), paths.value.home],
  [t('AI 月刊', 'AI Monthly'), paths.value.ai],
  [t('专栏', 'Collections'), paths.value.columns],
  [t('归档', 'Archive'), paths.value.archive],
  [t('关于', 'About'), paths.value.about],
])
const covers = ['java', 'stream', 'agent', 'redis', 'algorithm', 'essay']
const years = computed(() => [...new Set(posts.value.map(p => p.archiveKey.slice(0, 4)))])
const tags = computed(() => [...new Map(posts.value.flatMap(p => p.tags).map(tag => [slug(tag), tag])).values()]
  .sort((a,b) => a.localeCompare(b, page.value.lang)))
const listing = computed(() => {
  switch (meta.value.section) {
    case 'articles': return posts.value
    case 'tag': return posts.value.filter(p => p.tags.some(tag => slug(tag) === slug(page.value.title)))
    case 'category': return posts.value.filter(p => p.categories.includes(page.value.title))
    case 'folder': return posts.value.filter(p => decodeURIComponent(en.value ? p.otherPath : p.path).startsWith(meta.value.prefix))
    default: return []
  }
})
function rememberLanguage() {
  try { localStorage.setItem('steven-notes:language', en.value ? 'zh' : 'en') } catch {}
}
function toggle() {
  const mode = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = mode
  try { localStorage.setItem('vuepress-theme-hope-scheme', mode) } catch {}
}
</script>
<template>
  <div id="notes" :lang="page.lang">
    <header class="mast">
      <div class="wrap mast-inner">
        <a class="brand" :href="withBase(paths.home)"><img width="42" height="42" alt="" :src="withBase('/art/mark.svg')"/>Steven’s Notes</a>
        <nav :aria-label="t('主导航', 'Main navigation')"><a v-for="[text, url] in nav" :key="url" :href="withBase(url)" :aria-current="path === url ? 'page' : null">{{ text }}</a></nav>
        <div class="tools">
          <Search/>
          <a class="profile-link" href="https://github.com/Steven-267" aria-label="GitHub"><Icon name="github" :size="22"/></a>
          <button :aria-label="t('切换深浅色', 'Toggle color scheme')" @click="toggle"><Icon class="night" name="moon" :size="22"/><Icon class="day" name="sun" :size="22"/></button>
          <div class="language" role="group" :aria-label="t('切换语言', 'Language')">
            <span v-if="en" lang="en" aria-current="true">EN</span>
            <a v-else lang="en" hreflang="en" :href="withBase(meta.otherPath || '/')" aria-label="English" @click="rememberLanguage">EN</a>
            <a v-if="en" lang="zh-CN" hreflang="zh-CN" :href="withBase(meta.otherPath || '/zh/')" @click="rememberLanguage">中文</a>
            <span v-else lang="zh-CN" aria-current="true">中文</span>
          </div>
        </div>
      </div>
    </header>
    <div class="wrap">
      <main v-if="path === paths.home">
        <section class="intro">
          <img :src="withBase('/art/alpine.svg')" alt="" width="1240" height="360" fetchpriority="high"/>
          <div class="welcome">
            <div class="eyebrow">THINK DIFFERENT. CODE BETTER.</div>
            <h1>{{ t('你好，我是 ', 'Hi, I’m ') }}<em>Steven</em><span>.</span></h1>
            <p>{{ t('写后端，参与开源，记录能亲手复现的调试过程和 AI 实验。', 'I write about backend systems, open source fixes and AI experiments you can run.') }}</p>
            <div class="actions">
              <a class="primary" :href="withBase(paths.featured)">{{ t('精选阅读', 'Start here') }} <Icon name="arrow" :size="17" /></a>
              <a href="#articles">{{ t('最新文章', 'Latest articles') }} <Icon name="down" :size="17"/></a>
            </div>
          </div>
        </section>
        <Feed :key="page.lang"/>
      </main>
      <Selected v-else-if="meta.section === 'featured'" />
      <Reader v-else-if="post" :post="post" />
      <main v-else-if="path === paths.about" class="page about">
        <div class="eyebrow">{{ t('ABOUT', 'STEVEN’S NOTES') }}</div><h1>{{ page.title }}</h1>
        <img class="portrait" :src="withBase('/steven267-avatar.jpg')" :alt="t('山顶日出', 'Sunrise on a mountain ridge')" width="108" height="108"/>
        <Content class="prose"/>
      </main>
      <main v-else-if="path === paths.columns" class="page">
        <div class="eyebrow">{{ t('COLLECTIONS', 'EXPLORE BY SUBJECT') }}</div><h1>{{ page.title }}</h1>
        <div class="shelf">
          <a v-for="(column,i) in columns" :key="column" :href="'#' + column">
            <img :src="withBase('/art/' + covers[i] + '.svg')" alt="" width="720" height="360"/>
            <strong>{{ column }}</strong><small>{{ count(posts.filter(p => p.column === column).length) }}</small>
          </a>
        </div>
        <section class="group" v-for="column in columns" :id="column" :key="column">
          <h2>{{ column }}</h2>
          <a v-for="p in posts.filter(p => p.column === column)" :href="withBase(p.path)" class="row-link" :key="p.path"><b>{{ p.title }}</b><span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date }}</time><Icon name="arrow" :size="17"/></a>
        </section>
      </main>
      <main v-else-if="path === paths.archive" class="page">
        <div class="eyebrow">{{ t('ARCHIVE', 'BY YEAR') }}</div><h1>{{ page.title }}</h1>
        <p class="sub">{{ t('共 ' + count(posts.length) + '。AI 月刊和编程实验按回顾月份归档，其他文章按收录时间排列。', count(posts.length) + '. AI Monthly and Coding labs appear under the month they cover. Other notes are listed by the date they joined the archive.') }}</p>
        <div class="years">
          <a v-for="year in years" :href="'#y' + year" :key="year">{{ year }}</a>
          <a :href="withBase(paths.ai)">{{ t('AI 月度手记', 'AI Monthly') }}</a>
          <a :href="withBase(paths.labs)">{{ t('编程实验', 'Coding labs') }}</a>
        </div>
        <section v-for="year in years" class="group" :key="year" :id="'y' + year">
          <h2>{{ year }} <small>{{ count(posts.filter(p => p.archiveKey.startsWith(year)).length) }}</small></h2>
          <a v-for="p in posts.filter(p => p.archiveKey.startsWith(year))" :key="p.path" :href="withBase(p.path)" class="row-link">
            <span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date.slice(5) }}</time><b>{{ p.title }}</b><small>{{ p.column }}</small>
          </a>
        </section>
      </main>
      <main v-else-if="path === paths.ai || meta.prefix === '/tech/AI月刊/'" class="page special">
        <div class="eyebrow">AI ENGINEERING · 2026</div>
        <h1>{{ t('AI 工程月度手记', 'AI Monthly') }}</h1>
        <p class="sub">{{ t('每月从一则模型发布读起，用代码检验一个工程判断。文中附原始资料、实验数据和复现方法。', 'Each issue starts with a model release and tests one engineering decision. Follow the sources, inspect the data and run the code yourself.') }}</p>
        <div class="editions">
          <a v-for="(p, i) in posts.filter(p => p.series && topic(p.series) === paths.ai)" :href="withBase(p.path)" :key="p.path" class="edition">
            <img :src="withBase(p.cover)" width="588" height="294" :loading="i < 2 ? 'eager' : 'lazy'" alt=""/>
            <div>
              <div class="edition-meta">{{ p.monthLabel }}<span> / </span>{{ minutes(p.minutes) }}</div>
              <h2>{{ p.title }}</h2>
              <p>{{ p.highlight }}</p>
            </div>
          </a>
        </div>
        <a class="other-series" :href="withBase(paths.labs)">{{ t('继续读 Java、前端与数据库编程实验', 'Explore coding labs on Java, browsers and databases') }} →</a>
      </main>
      <main v-else-if="path === paths.topics" class="page">
        <div class="eyebrow">{{ t('TOPICS', 'BROWSE THE INDEX') }}</div><h1>{{ page.title }}</h1>
        <div class="post-tags"><a v-for="tag in tags" :href="withBase(topic(tag))" :key="tag">{{ tag }}</a></div>
      </main>
      <main v-else-if="!listing.length" class="page">
        <h1>{{ t('没找到这篇手记', 'Page not found') }}</h1>
        <a :href="withBase(paths.archive)">{{ t('去归档看看', 'Browse the archive') }} →</a>
      </main>
      <main v-else class="page">
        <div class="eyebrow">INDEX</div><h1>{{ page.title }}</h1>
        <a v-for="p in listing" :key="p.path" :href="withBase(p.path)" class="row-link"><span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date }}</time><b>{{ p.title }}</b></a>
      </main>
    </div>
    <footer class="wrap foot"><span>© Steven · Think Different. Code Better.</span><a :href="withBase(paths.featured)">{{ t('精选阅读', 'Start here') }}</a><a :href="withBase(paths.articles)">{{ t('全部文章', 'All articles') }}</a><a :href="withBase(paths.topics)">{{ t('标签', 'Topics') }}</a><a href="https://github.com/Steven-267/My_Blog">GitHub</a><a :href="withBase(paths.feed)"><Icon name="rss" :size="14"/> RSS</a></footer>
  </div>
</template>
