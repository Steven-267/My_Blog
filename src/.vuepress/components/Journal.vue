<script setup>
import { computed } from 'vue'
import { Content, withBase, usePageData } from 'vuepress/client'
import posts from '@temp/journal.js'
import Icon from './Icon.vue'
import Feed from './Feed.vue'
import Search from './Search.vue'
import Reader from './Reader.vue'

const page = usePageData()
const path = computed(() => decodeURIComponent(page.value.path))
const post = computed(() => posts.find(p => p.path === page.value.path))
const nav = [['首页','/'], ['AI 月刊','/tag/月度手记/'], ['专栏','/category/'], ['归档','/timeline/'], ['关于','/about.html']]
const columns = ['后端开发','前端开发','AI 应用','开源实践','算法笔记','随笔']
const covers = ['java','stream','agent','redis','algorithm','essay']
const years = [...new Set(posts.map(p => p.archiveKey.slice(0,4)))]
const tags = [...new Set(posts.flatMap(p => p.tags))]
const slug = tag => tag.toLowerCase().replaceAll(' ', '-')
const listing = computed(() => {
  const current = path.value
  const name = current.split('/').filter(Boolean).pop()
  if (current === '/article/') return ['所有文章', posts]
  if (current === '/star/') return ['精选文章',posts.filter(p => ['essay','redis','stream'].includes(p.art))]
  if (current.startsWith('/tag/')) {
    const label = tags.find(t => slug(t) === (name === 'leecode' ? 'leetcode' : name))
    return [label, posts.filter(p => p.tags.some(t => slug(t) === slug(label || '')))]
  }
  if (current.startsWith('/category/')) return [name, posts.filter(p => p.categories.includes(name))]
  return [({tech:'技术文章',leetcode:'算法笔记'})[name] || name, posts.filter(p => decodeURIComponent(p.path).startsWith(current))]
})
function toggle() {
  const mode = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = mode
  try { localStorage.setItem('vuepress-theme-hope-scheme', mode) } catch {}
}
</script>
<template>
  <div id="notes">
    <header class="mast">
      <div class="wrap mast-inner">
        <a class="brand" :href="withBase('/')"><img width="42" height="42" alt="" :src="withBase('/art/mark.svg')"/>Steven’s Notes</a>
        <nav aria-label="主导航"><a v-for="[text, url] in nav" :key="url" :href="withBase(url)" :aria-current="path === url ? 'page' : null">{{ text }}</a></nav>
        <div class="tools">
          <Search/>
          <a href="https://github.com/Steven-267" aria-label="GitHub"><Icon name="github" :size="22"/></a>
          <button aria-label="切换深浅色" @click="toggle"><Icon class="night" name="moon" :size="22"/><Icon class="day" name="sun" :size="22"/></button>
        </div>
      </div>
    </header>
    <div class="wrap">
      <main v-if="path === '/'">
        <section class="intro">
          <img :src="withBase('/art/alpine.svg')" alt="" width="1240" height="360" fetchpriority="high"/>
          <div class="welcome">
            <div class="eyebrow">THINK DIFFERENT. CODE BETTER.</div>
            <h1>你好，我是 <em>Steven</em><span>.</span></h1>
            <p>写后端，做开源，动手验证 AI 工程里的问题。</p>
            <div class="actions">
              <a class="primary" href="#articles">浏览文章 <Icon name="down" :size="17" /></a>
              <a :href="withBase('/rss.xml')"><Icon name="rss" :size="17"/> 订阅 RSS</a>
            </div>
          </div>
        </section>
        <Feed :columns="columns"/>
      </main>
      <Reader v-else-if="post" :post="post" />
      <main v-else-if="path === '/about.html'" class="page about">
        <div class="eyebrow">ABOUT</div><h1>关于我</h1>
        <img class="portrait" :src="withBase('/steven267-avatar.jpg')" alt="山顶日出" width="108" height="108"/>
        <Content class="prose"/>
      </main>
      <main v-else-if="path === '/category/'" class="page">
        <div class="eyebrow">COLLECTIONS</div><h1>专栏</h1>
        <div class="shelf">
          <a v-for="(column,i) in columns" :key="column" :href="'#' + column">
            <img :src="withBase('/art/' + covers[i] + '.svg')" alt="" width="720" height="360"/>
            <strong>{{ column }}</strong><small>{{ posts.filter(p => p.column === column).length }} 篇</small>
          </a>
        </div>
        <section class="group" v-for="column in columns" :id="column" :key="column">
          <h2>{{ column }}</h2>
          <a v-for="p in posts.filter(p => p.column === column)" :href="withBase(p.path)" class="row-link" :key="p.path"><b>{{ p.title }}</b><span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date }}</time><Icon name="arrow" :size="17"/></a>
        </section>
      </main>
      <main v-else-if="path === '/timeline/'" class="page">
        <div class="eyebrow">ARCHIVE</div><h1>文章归档</h1>
        <p class="sub">共 {{ posts.length }} 篇。AI 月刊和编程实验按回顾月份归档，其他文章按收录时间排列。</p>
        <div class="years">
          <a v-for="year in years" :href="'#y' + year" :key="year">{{ year }}</a>
          <a :href="withBase('/tag/月度手记/')">AI 月度手记</a>
          <a :href="withBase('/tag/编程实验/')">编程实验</a>
        </div>
        <section v-for="year in years" class="group" :key="year" :id="'y' + year">
          <h2>{{ year }} <small>{{ posts.filter(p => p.archiveKey.startsWith(year)).length }} 篇</small></h2>
          <a v-for="p in posts.filter(p => p.archiveKey.startsWith(year))" :key="p.path" :href="withBase(p.path)" class="row-link">
            <span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date.slice(5) }}</time><b>{{ p.title }}</b><small>{{ p.column }}</small>
          </a>
        </section>
      </main>
      <main v-else-if="path === '/tag/月度手记/' || path === '/tech/AI月刊/'" class="page special">
        <div class="eyebrow">AI ENGINEERING · 2026</div>
        <h1>AI 工程月度手记</h1>
        <p class="sub">每月从一则模型发布读起，用代码检验一个工程判断。文中附原始资料、实验数据和复现方法。</p>
        <div class="editions">
          <a v-for="(p, i) in posts.filter(p => p.series === '月度手记')" :href="withBase(p.path)" :key="p.path" class="edition">
            <img :src="withBase(p.cover)" width="588" height="294" :loading="i < 2 ? 'eager' : 'lazy'" alt=""/>
            <div>
              <div class="edition-meta">{{ p.monthLabel }}<span> / </span>{{ p.minutes }} 分钟</div>
              <h2>{{ p.title }}</h2>
              <p>{{ p.highlight }}</p>
            </div>
          </a>
        </div>
        <a class="other-series" :href="withBase('/tag/编程实验/')">继续读 Java、前端与数据库编程实验 →</a>
      </main>
      <main v-else-if="path === '/tag/'" class="page">
        <div class="eyebrow">TOPICS</div><h1>标签</h1>
        <div class="post-tags"><a v-for="tag in tags" :href="withBase('/tag/' + slug(tag) + '/')" :key="tag">{{ tag }}</a></div>
      </main>
      <main v-else-if="path === '/404.html' || !listing[1].length" class="page">
        <h1>没找到这篇手记</h1>
        <a :href="withBase('/timeline/')">去归档看看 →</a>
      </main>
      <main v-else class="page">
        <div class="eyebrow">INDEX</div><h1>{{ listing[0] }}</h1>
        <a v-for="p in listing[1]" :key="p.path" :href="withBase(p.path)" class="row-link"><span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.date }}</time><b>{{ p.title }}</b></a>
      </main>
    </div>
    <footer class="wrap foot"><span>© Steven · Think Different. Code Better.</span><a :href="withBase('/tag/')">标签</a><a href="https://github.com/Steven-267/My_Blog">GitHub</a><a :href="withBase('/rss.xml')">RSS</a></footer>
  </div>
</template>
