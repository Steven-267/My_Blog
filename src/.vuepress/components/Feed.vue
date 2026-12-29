<script setup>
import { ref, computed, watch } from 'vue'
import { withBase } from 'vuepress/client'
import { useJournal } from './useJournal'
import Icon from './Icon.vue'

const { t, posts, paths, columns, minutes, topic } = useJournal()
const compact = { 'Applied AI': 'AI', 'Open source': 'OSS', 'Algorithms': 'Algo', '后端开发': '后端', '前端开发': '前端', 'AI 应用': 'AI', '开源实践': '开源', '算法笔记': '算法' }
const all = t('全部', 'All')
const current = ref(all)
const revisions = computed(() => posts.value.filter(p => p.revisionNote).sort((a,b) => b.revised.localeCompare(a.revised)).slice(0, 3))
const limit = ref(10)
const filtered = computed(() => {
  if (current.value !== all) return posts.value.filter(p => p.column === current.value)
  // 同一年回顾的主文连排，配套的编程实验放在该组之后。
  const entries = []
  for (const year of new Set(posts.value.map(p => p.archiveKey.slice(0, 4)))) {
    const group = posts.value.filter(p => p.archiveKey.startsWith(year))
    const labs = group.filter(p => p.series && topic(p.series) === paths.value.labs)
    const primary = group.filter(p => !p.series || topic(p.series) !== paths.value.labs)
    const end = primary.findLastIndex(p => p.series && topic(p.series) === paths.value.ai) + 1
    entries.push(...primary.slice(0, end), ...labs, ...primary.slice(end))
  }
  return entries
})
watch(current, () => { limit.value = 10 })
</script>
<template>
  <section class="feed" id="articles">
    <div class="feed-bar">
      <h2>{{ t('最新文章', 'Latest articles') }}</h2>
      <div class="filters" :aria-label="t('按专栏筛选', 'Filter articles by collection')">
        <button v-for="label in [all, ...columns]" :key="label" :aria-pressed="current === label" :aria-label="label" @click="current = label">
          <span class="full">{{ label }}</span><span class="short">{{ compact[label] || label }}</span>
        </button>
      </div>
    </div>
    <div class="cards" :class="{ headlines: filtered.length >= 4 }">
      <a class="post-card" v-for="post in filtered.slice(0, 4)" :key="post.path" :href="withBase(post.path)">
        <div class="cover"><img :src="withBase(post.cover || '/art/' + post.art + '.svg')" :alt="post.coverAlt || ''" width="720" height="360"/></div>
        <div class="meta"><strong>{{ post.column }}</strong><i></i><span v-if="post.reviewMonth" class="month-label">{{ post.monthLabel }}</span><time v-else>{{ post.published }}</time><i></i>{{ minutes(post.minutes) }}</div>
        <h3>{{ post.title }}</h3>
        <p>{{ post.description }}</p>
      </a>
    </div>
    <div class="briefs">
      <a class="row-link" v-for="p in filtered.slice(4,limit)" :href="withBase(p.path)" :key="p.path">
        <span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.published }}</time><b>{{ p.title }}</b><small>{{ p.column }}</small><Icon name="arrow" :size="17"/>
      </a>
    </div>
    <button v-if="filtered.length > limit" class="more" @click="limit += 9">{{ t('更多文章', 'Show more') }} <Icon name="down" :size="16"/></button>
  </section>
  <section class="updates" v-if="current === all && revisions.length">
    <div class="feed-bar">
      <h2>{{ t('旧文新读', 'Recently revised') }}</h2>
      <a :href="withBase(paths.archive)">{{ t('全部归档', 'Full archive') }} <Icon name="arrow" :size="17"/></a>
    </div>
    <div class="updates-grid">
      <a v-for="p in revisions" :key="p.path" :href="withBase(p.path)">
        <time>{{ t(p.revised + ' 修订', 'Updated ' + p.revised) }}</time>
        <h3>{{ p.title }}</h3>
        <p>{{ p.revisionNote }}</p>
      </a>
    </div>
  </section>
</template>
