import { computed } from 'vue'
import { usePageData } from 'vuepress/client'
import entries from '@temp/journal.js'
import { columns, routes, slug } from '../languages.ts'

export function useJournal() {
  const page = usePageData()
  const en = computed(() => page.value.lang !== 'zh-CN')
  const locale = computed(() => en.value ? 'en' : 'zh')
  const t = (zh, english) => en.value ? english : zh
  const paths = computed(() => routes[locale.value])
  const posts = computed(() => entries.filter(post => post.locale === locale.value))
  const topic = label => paths.value.topics + slug(label) + '/'
  const count = n => t(n + ' 篇', n + (n === 1 ? ' article' : ' articles'))
  const minutes = n => t(n + ' 分钟', n + ' min read')
  return { page, en, t, paths, posts, topic, count, minutes, columns: computed(() => columns[locale.value]) }
}
