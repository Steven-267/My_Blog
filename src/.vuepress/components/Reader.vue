<script setup>
import { Content, withBase } from 'vuepress/client'
import { computed } from 'vue'
import { useJournal } from './useJournal'
import { pullRequest } from './reading'
import Icon from './Icon.vue'
const props = defineProps({ post: Object })
const { page, t, posts, paths, topic, minutes } = useJournal()
const patch = computed(() => pullRequest(props.post))
const neighbors = computed(() => {
  if (!props.post.series) return []
  const series = posts.value.filter(p => p.series === props.post.series)
  const index = series.findIndex(p => p.path === props.post.path)
  return index < 0 ? [] : [series[index + 1], series[index - 1]].filter(Boolean)
})
const related = computed(() => {
  const affinity = p => p.tags.filter(t => props.post.tags.includes(t)).length + (p.column === props.post.column ? 1 : 0)
  return posts.value.filter(p => p.path !== props.post.path && !neighbors.value.includes(p)).sort((a,b) => affinity(b) - affinity(a)).slice(0,3)
})
const headers = computed(() => page.value.headers.filter(h => !h.title.startsWith('题目') && h.title !== 'Problem'))
</script>
<template>
  <main class="reader">
    <div class="copy">
      <a class="trail" :href="withBase(paths.columns + '#' + post.column)">{{ post.column }}</a>
      <a v-if="post.reviewMonth" class="review-trail" :href="withBase(topic(post.series))">{{ post.series }} · {{ post.reviewMonth.slice(0, 4) }}{{ t(' 年 ', ' · ') }}{{ post.monthLabel }}</a>
      <h1>{{ post.title }}</h1>
      <div class="byline">
        <a href="https://github.com/Steven-267">Steven</a>
        <time>{{ t('发布于', 'Published') }} {{ post.published }}</time>
        <time v-if="post.revised">{{ t('修订于', 'Updated') }} {{ post.revised }}</time>
        <span><Icon name="clock" :size="15"/> {{ minutes(post.minutes) }}</span>
        <a v-if="patch" class="patch" :href="patch.url"><Icon name="github" :size="16"/> {{ patch.label }}</a>
        <a v-if="post.experiment" class="lab-source" :href="withBase('/experiments/' + post.experiment)" :download="post.experiment">{{ t('下载实验代码', 'Download code') }} (.py)</a>
      </div>
      <details class="chapters" v-if="headers.length" :key="post.path">
        <summary>{{ t('文章目录', 'On this page') }} <span>{{ headers.length }}</span></summary>
        <a v-for="h in headers" :key="h.slug" :href="h.link">{{ h.title }}</a>
      </details>
      <img v-if="post.cover" class="column-cover" :src="withBase(post.cover)" width="1164" height="776" fetchpriority="high" :alt="post.coverAlt || ''"/>
      <p class="revision" v-if="post.revisionNote"><strong>{{ t('修订说明', 'Revision') }}</strong> {{ post.revisionNote }}</p>
      <Content class="prose theme-hope-content" :key="post.path"/>
      <p class="post-info" v-if="post.date !== post.published || post.written !== post.published">{{ t('原稿日期', 'Written') }} {{ post.written }} · {{ t('仓库收录', 'Archived') }} {{ post.date }} · {{ t('本站发布', 'Published') }} {{ post.published }}</p>
      <div class="post-tags">
        <a v-for="tag in post.tags" :key="tag" :href="withBase(topic(tag))"># {{ tag }}</a>
      </div>
      <section v-if="neighbors.length" class="next monthly-nav">
        <h2><a :href="withBase(topic(post.series))">{{ post.series }}</a></h2>
        <a v-for="p in neighbors" :key="p.path" class="row-link" :href="withBase(p.path)">
          <span class="month-label">{{ p.monthLabel }}</span><b>{{ p.title }}</b><Icon name="arrow" :size="17"/>
        </a>
      </section>
      <section class="next">
        <h2>{{ t('继续阅读', 'Read next') }}</h2>
        <a v-for="p in related" :key="p.path" class="row-link" :href="withBase(p.path)"><b>{{ p.title }}</b><Icon name="arrow" :size="17"/></a>
      </section>
    </div>
    <aside v-if="headers.length" class="outline">
      <h2>{{ t('文章目录', 'On this page') }}</h2>
      <a v-for="h in headers" :key="h.slug" :href="h.link">{{ h.title }}</a>
    </aside>
  </main>
</template>
