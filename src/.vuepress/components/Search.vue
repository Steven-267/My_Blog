<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vuepress/client'
import { useJournal } from './useJournal'
import Icon from './Icon.vue'

const { t, posts } = useJournal()
const dialog = ref(null)
const input = ref(null)
const term = ref('')
const matches = computed(() => {
  const terms = term.value.trim().toLowerCase().split(/\s+/)
  return posts.value.filter(p => {
    const haystack = [p.title, p.column, ...p.tags, p.description, p.reviewMonth, p.monthLabel.replaceAll(' ', '')].join(' ').toLowerCase()
    return terms.every(word => haystack.includes(word))
  })
})
async function open() {
  term.value = ''
  dialog.value.showModal()
  await nextTick()
  input.value.focus()
}
function shortcut(event) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open()
  }
}
function jump() {
  if (matches.value.length) location.assign(withBase(matches.value[0].path))
}
onMounted(() => window.addEventListener('keydown', shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut))
</script>
<template>
  <button class="find" :aria-label="t('搜索文章', 'Search articles')" @click="open">
    <Icon name="search" :size="17"/><span>{{ t('搜索文章', 'Search') }}</span><kbd>⌘ K</kbd>
  </button>
  <dialog ref="dialog" :aria-label="t('搜索文章', 'Search articles')" @click.self="dialog.close()">
    <section class="finder">
      <div class="query">
        <Icon name="search" />
        <input ref="input" v-model="term" type="search" :aria-label="t('关键词', 'Keywords')" :placeholder="t('搜标题、标签或摘要', 'Search titles, topics or summaries')" @keydown.enter.prevent="jump" />
        <button :aria-label="t('关闭', 'Close')" @click="dialog.close()"><Icon name="close" /></button>
      </div>
      <p aria-live="polite">{{ term ? t('找到 ' + matches.length + ' 篇文章', matches.length + (matches.length === 1 ? ' result' : ' results')) : t('最近发布', 'Recent articles') }}</p>
      <div class="results">
        <a v-for="p in matches.slice(0, term ? matches.length : 5)" :key="p.path" :href="withBase(p.path)">
          <span>{{ p.title }}</span><small>{{ p.column }}</small>
        </a>
        <p v-if="!matches.length">{{ t('试试「Redis」「队列」或「流式输出」。', 'Try Redis, queues or streaming.') }}</p>
      </div>
    </section>
  </dialog>
</template>
