<script setup>
import { ref, computed, watch } from 'vue'
import { withBase } from 'vuepress/client'
import posts from '@temp/journal.js'
import Icon from './Icon.vue'

defineProps({ columns: Array })
const compact = { '后端开发': '后端', '前端开发': '前端', 'AI 应用': 'AI', '开源实践': '开源', '算法笔记': '算法' }
const current = ref('全部')
const revisions = posts.filter(p => p.revisionNote).sort((a,b) => b.revised.localeCompare(a.revised)).slice(0, 3)
const limit = ref(10)
const filtered = computed(() => {
  if (current.value !== '全部') return posts.filter(p => p.column === current.value)
  // 同一年回顾的主文连排，配套的编程实验放在该组之后。
  const entries = []
  for (const year of new Set(posts.map(p => p.archiveKey.slice(0, 4)))) {
    const group = posts.filter(p => p.archiveKey.startsWith(year))
    const labs = group.filter(p => p.series === '编程实验')
    const primary = group.filter(p => p.series !== '编程实验')
    const end = primary.findLastIndex(p => p.series === '月度手记') + 1
    entries.push(...primary.slice(0, end), ...labs, ...primary.slice(end))
  }
  return entries
})
watch(current, () => { limit.value = 10 })
</script>
<template>
  <section class="feed" id="articles">
    <div class="feed-bar">
      <h2>最新文章</h2>
      <div class="filters" aria-label="按专栏筛选">
        <button v-for="label in ['全部', ...columns]" :key="label" :aria-pressed="current === label" :aria-label="label" @click="current = label">
          <span class="full">{{ label }}</span><span class="short">{{ compact[label] || label }}</span>
        </button>
      </div>
    </div>
    <div class="cards">
      <a class="post-card" v-for="post in filtered.slice(0, 3)" :key="post.path" :href="withBase(post.path)">
        <div class="cover"><img :src="withBase(post.cover || '/art/' + post.art + '.svg')" :alt="post.coverAlt || ''" width="720" height="360"/></div>
        <div class="meta"><strong>{{ post.column }}</strong><i></i><span v-if="post.reviewMonth" class="month-label">{{ post.monthLabel }}</span><time v-else>{{ post.published }}</time><i></i>{{ post.minutes }} 分钟</div>
        <h3>{{ post.title }}</h3>
        <p>{{ post.description }}</p>
      </a>
    </div>
    <div class="briefs">
      <a class="row-link" v-for="p in filtered.slice(3,limit)" :href="withBase(p.path)" :key="p.path">
        <span v-if="p.reviewMonth" class="month-label">{{ p.monthLabel }}</span><time v-else>{{ p.published }}</time><b>{{ p.title }}</b><small>{{ p.column }}</small><Icon name="arrow" :size="17"/>
      </a>
    </div>
    <button v-if="filtered.length > limit" class="more" @click="limit += 9">更多文章 <Icon name="down" :size="16"/></button>
  </section>
  <section class="updates" v-if="current === '全部' && revisions.length">
    <div class="feed-bar">
      <h2>旧文新读</h2>
      <a :href="withBase('/timeline/')">全部归档 <Icon name="arrow" :size="17"/></a>
    </div>
    <div class="updates-grid">
      <a v-for="p in revisions" :key="p.path" :href="withBase(p.path)">
        <time>{{ p.revised }} 修订</time>
        <h3>{{ p.title }}</h3>
        <p>{{ p.revisionNote }}</p>
      </a>
    </div>
  </section>
</template>
