<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vuepress/client'
import { useJournal } from './useJournal'
import entries from '@temp/journal.js'
import { buildIndex, search } from './search.mjs'
import Icon from './Icon.vue'

const { t, posts, en } = useJournal()
const dialog = ref(null)
const input = ref(null)
const term = ref('')
const results = ref(null)
const index = computed(() => buildIndex(posts.value, entries))
const matches = computed(() => search(index.value, term.value))
async function open() {
  term.value = ''
  dialog.value.showModal()
  await nextTick()
  results.value.scrollTop = 0
  input.value.focus()
}
function shortcut(event) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    open()
  }
}
function navigate(event) {
  if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return
  const editing = event.target === input.value
  if (!editing && !results.value.contains(event.target)) return
  if (editing && event.key === 'Enter') {
    event.preventDefault()
    results.value.querySelector('a')?.click()
  }
  if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !matches.value.length) return
  event.preventDefault()
  const links = [...results.value.querySelectorAll('a')]
  const next = links.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1)
  const target = editing && event.key === 'ArrowUp' ? links.at(-1) : links[next]
  if (target) target.focus()
  else input.value.focus()
}
onMounted(() => window.addEventListener('keydown', shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut))
</script>
<template>
  <button class="find" :aria-label="t('搜索文章', 'Search articles')" @click="open">
    <Icon name="search" :size="17"/><span>{{ t('搜索文章', 'Search') }}</span><kbd>⌘ K</kbd>
  </button>
  <dialog ref="dialog" :aria-label="t('搜索文章', 'Search articles')" @click.self="dialog.close()">
    <section class="finder" @keydown="navigate">
      <div class="query">
        <Icon name="search" />
        <input ref="input" v-model="term" type="search" :aria-label="t('关键词', 'Keywords')" :placeholder="t('中英文搜索标题、标签或摘要', 'Search in English or Chinese')" @input="results.scrollTop = 0" />
        <button :aria-label="t('关闭', 'Close')" @click="dialog.close()"><Icon name="close" /></button>
      </div>
      <p aria-live="polite">{{ term ? t('找到 ' + matches.length + ' 篇文章', matches.length + (matches.length === 1 ? ' result' : ' results')) : t('最近发布', 'Recent articles') }}</p>
      <div class="results" ref="results">
        <a v-for="{ post: p, translation } in matches" :key="p.path" :href="withBase(p.path)">
          <span>{{ p.title }}<small v-if="translation" :lang="en ? 'zh-CN' : 'en'">{{ translation }}</small></span><small>{{ p.column }}</small>
        </a>
        <p v-if="!matches.length">{{ t('试试「Redis」「队列」或「流式输出」。', 'Try Redis, queues or streaming.') }}</p>
      </div>
    </section>
  </dialog>
</template>
