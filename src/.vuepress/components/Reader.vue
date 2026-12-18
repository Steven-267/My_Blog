<script setup>
import { Content, withBase, usePageData } from 'vuepress/client'
import { computed } from 'vue'
import posts from '@temp/journal.js'
import Icon from './Icon.vue'
const props = defineProps({ post: Object })
const page = usePageData()
const neighbors = computed(() => {
  if (!props.post.series) return []
  const series = posts.filter(p => p.series === props.post.series)
  const index = series.findIndex(p => p.path === props.post.path)
  return index < 0 ? [] : [series[index + 1], series[index - 1]].filter(Boolean)
})
const related = computed(() => {
  const affinity = p => p.tags.filter(t => props.post.tags.includes(t)).length + (p.column === props.post.column ? 1 : 0)
  return posts.filter(p => p.path !== props.post.path && !neighbors.value.includes(p)).sort((a,b) => affinity(b) - affinity(a)).slice(0,3)
})
const headers = computed(() => page.value.headers.filter(h => !h.title.startsWith('题目')))
</script>
<template>
  <main class="reader">
    <div class="copy">
      <a class="trail" :href="withBase('/category/#' + post.column)">{{ post.column }}</a>
      <a v-if="post.reviewMonth" class="review-trail" :href="withBase('/tag/' + post.series + '/')">{{ post.series }} · {{ post.reviewMonth.slice(0, 4) }} 年 {{ post.monthLabel }}</a>
      <h1>{{ post.title }}</h1>
      <div class="byline">
        <a href="https://github.com/Steven-267">Steven</a>
        <time>发布于 {{ post.published }}</time>
        <time v-if="post.revised">修订于 {{ post.revised }}</time>
        <span><Icon name="clock" :size="15"/> {{ post.minutes }} 分钟</span>
        <a v-if="post.experiment" class="lab-source" :href="withBase('/experiments/' + post.experiment)" :download="post.experiment">下载实验代码 (.py)</a>
      </div>
      <img v-if="post.cover" class="column-cover" :src="withBase(post.cover)" width="1164" height="776" fetchpriority="high" :alt="post.coverAlt || ''"/>
      <p class="revision" v-if="post.revisionNote"><strong>修订说明</strong>　{{ post.revisionNote }}</p>
      <Content class="prose theme-hope-content" :key="post.path"/>
      <p class="post-info" v-if="post.date !== post.published || post.written !== post.published">原稿日期 {{ post.written }} · 仓库收录 {{ post.date }} · 本站发布 {{ post.published }}</p>
      <div class="post-tags">
        <a v-for="tag in post.tags" :key="tag" :href="withBase('/tag/' + tag.toLowerCase().replaceAll(' ', '-') + '/')"># {{ tag }}</a>
      </div>
      <section v-if="neighbors.length" class="next monthly-nav">
        <h2><a :href="withBase('/tag/' + post.series + '/')">{{ post.series }}</a></h2>
        <a v-for="p in neighbors" :key="p.path" class="row-link" :href="withBase(p.path)">
          <span class="month-label">{{ p.monthLabel }}</span><b>{{ p.title }}</b><Icon name="arrow" :size="17"/>
        </a>
      </section>
      <section class="next">
        <h2>继续阅读</h2>
        <a v-for="p in related" :key="p.path" class="row-link" :href="withBase(p.path)"><b>{{ p.title }}</b><Icon name="arrow" :size="17"/></a>
      </section>
    </div>
    <aside v-if="headers.length" class="outline">
      <h2>文章目录</h2>
      <a v-for="h in headers" :key="h.slug" :href="h.link">{{ h.title }}</a>
    </aside>
  </main>
</template>
