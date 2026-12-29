<script setup>
import { computed } from 'vue'
import { withBase } from 'vuepress/client'
import { useJournal } from './useJournal'
import { articleKey, pullRequest } from './reading'
import Icon from './Icon.vue'

const { t, posts, paths, minutes } = useJournal()
const groups = computed(() => {
  const byKey = new Map(posts.value.map(p => [articleKey(p), p]))
  const pick = (...keys) => keys.map(key => byKey.get('/posts/' + key + '.html')).filter(Boolean)
  return [
    {
      title: t('三个已合并的开源修复', 'Three fixes that made it upstream'),
      intro: t('从能复现问题的最小输入开始，再看代码改了哪一行。', 'Start with the smallest failing input, then read the patch on GitHub.'),
      items: pick('webvtt-hour-boundary', 'percentile-bucket-boundary', 'ioredis-callbuffer'),
    },
    {
      title: t('数据在哪里变了样？', 'Where did the data change?'),
      intro: t('跟着一段文本、一行 CSV 和一个多边形，找到第一次出错的地方。', 'Trace a stream of bytes, a CSV row and a polygon to the first incorrect result.'),
      items: pick('sse-utf8', 'qlib-leading-zeros', 'shallow-crossings'),
    },
    {
      title: t('动手测一测 AI 应用', 'Experiments in applied AI'),
      intro: t('试着调整向量维度、缓存前缀和推理预算，看看结果如何变化。', 'Vary embedding dimensions, cached prefixes and reasoning budgets, then compare the results.'),
      items: pick('embeddinggemma-retrieval', 'gemini-prefix-cache', 'deepseek-reasoning-budget'),
    },
  ]
})
</script>

<template>
  <main class="page picks">
    <div class="eyebrow">{{ t('阅读指南', 'START HERE') }}</div>
    <h1>{{ t('精选文章', 'Selected articles') }}</h1>
    <section v-for="(group, index) in groups" :key="group.title">
      <h2><span>0{{ index + 1 }}</span> {{ group.title }}</h2>
      <p class="sub">{{ group.intro }}</p>
      <div v-if="index === 0" class="cards">
        <article v-for="post in group.items" :key="post.path">
          <a class="post-card" :href="withBase(post.path)">
            <div class="cover"><img :src="withBase(post.cover || '/art/' + post.art + '.svg')" alt="" width="720" height="360"/></div>
            <div class="meta">{{ minutes(post.minutes) }}</div>
            <h3>{{ post.title }}</h3>
          </a>
          <a v-if="pullRequest(post)" class="patch" :href="pullRequest(post).url"><Icon name="github" :size="16"/> {{ pullRequest(post).label }}</a>
        </article>
      </div>
      <a v-else class="row-link" v-for="post in group.items" :key="post.path" :href="withBase(post.path)">
        <b>{{ post.title }}</b><small>{{ minutes(post.minutes) }}</small><Icon name="arrow" :size="17"/>
      </a>
    </section>
    <a class="other-series" :href="withBase(paths.articles)">{{ t('浏览全部文章', 'Browse all articles') }} →</a>
  </main>
</template>
