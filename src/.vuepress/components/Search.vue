<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vuepress/client'
import posts from '@temp/journal.js'
import Icon from './Icon.vue'

const dialog = ref(null)
const input = ref(null)
const term = ref('')
const matches = computed(() => {
  const terms = term.value.trim().toLowerCase().split(/\s+/)
  return posts.filter(p => {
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
  <button class="find" aria-label="搜索文章" @click="open">
    <Icon name="search" :size="17"/><span>搜索文章</span><kbd>⌘ K</kbd>
  </button>
  <dialog ref="dialog" aria-label="搜索文章" @click.self="dialog.close()">
    <section class="finder">
      <div class="query">
        <Icon name="search" />
        <input ref="input" v-model="term" type="search" aria-label="关键词" placeholder="搜标题、标签或摘要" @keydown.enter.prevent="jump" />
        <button aria-label="关闭" @click="dialog.close()"><Icon name="close" /></button>
      </div>
      <p aria-live="polite">{{ term ? '找到 ' + matches.length + ' 篇文章' : '最近发布' }}</p>
      <div class="results">
        <a v-for="p in matches.slice(0, term ? matches.length : 5)" :key="p.path" :href="withBase(p.path)">
          <span>{{ p.title }}</span><small>{{ p.column }}</small>
        </a>
        <p v-if="!matches.length">试试「Redis」「队列」或「流式输出」。</p>
      </div>
    </section>
  </dialog>
</template>
