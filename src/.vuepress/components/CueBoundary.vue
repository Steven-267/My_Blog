<script setup>
import { computed, ref } from 'vue'
import { useJournal } from './useJournal'
const { t } = useJournal()

// 时间轴以整点为零，单位为毫秒。只演示文中三条字幕的匹配与命中。
const offset = ref(0)
const padded = ref(false)
const start = computed(() => (padded.value ? '00:' : '') + '59:59.750')
const line = computed(() => start.value + ' --> 01:00:00.250')
const clock = computed(() => new Date(3600000 + offset.value).toISOString().slice(11, 23))
const short = /\d{1,3}:\d{2}\.\d{1,3}/.source
const long = /\d{1,3}:\d{2}:\d{2}\.\d{1,3}/.source
const either = /\d{1,3}:(?:\d{2}:)?\d{2}\.\d{1,3}/.source
const pair = stamp => new RegExp(stamp + '-->' + stamp)
const versions = [
  { name: t('修复前', 'Before'), rules: [pair(long), pair(short)] },
  { name: t('修复后', 'After'), rules: [pair(either)] },
]
const results = computed(() => versions.map(({ name, rules }) => {
  const found = rules.some(rule => rule.test(line.value.replace(/\s+/g, '')))
  const text = offset.value < -250 ? (found ? 'A' : t('A · 时间行 · B', 'A · timing · B'))
    : offset.value < 250 ? (found ? 'B' : t('无字幕', 'No cue')) : 'C'
  return { name, found, text }
}))
</script>

<template>
  <section class="cue-demo" :aria-label="t('WebVTT 时间行识别实验', 'WebVTT timestamp demo')">
    <label class="format"><input v-model="padded" type="checkbox">{{ t('给起点补上零小时', 'Add zero hours to the start time') }}</label>
    <div class="timing">{{ line }}</div>
    <div class="window" aria-hidden="true">
      <span>A</span><span>B</span><span>C</span>
      <i :style="{ left: (offset + 500) / 10 + '%' }"></i>
    </div>
    <label class="playhead">
      <input v-model.number="offset" type="range" min="-500" max="500" step="1"
        :aria-label="t('播放位置', 'Playhead')" :aria-valuetext="clock">
      <span>{{ t('播放位置', 'Playhead') }} <b>{{ clock }}</b></span>
    </label>
    <div class="results-row" aria-live="polite" aria-atomic="true">
      <div v-for="result in results" :key="result.name">
        <span>{{ result.name }} · {{ result.found ? 3 : 2 }} {{ t('条', 'cues') }}</span>
        <strong :class="{ empty: result.text === t('无字幕', 'No cue') }">{{ result.text }}</strong>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cue-demo { margin: 1.5em 0; padding: clamp(14px, 4vw, 28px); border: 1px solid var(--rule); border-radius: 16px; background: var(--panel); font-size: 15px; line-height: 1.5; }
label, input { cursor: pointer; }
input { accent-color: var(--accent); margin: 0; }
.format { display: inline-flex; align-items: center; gap: 9px; }
.format input { width: 18px; height: 18px; }
.timing, .playhead b { font-family: ui-monospace, Menlo, monospace; }
.timing { font-size: clamp(13px, 3.45vw, 18px); color: var(--accent); margin: 14px 0 24px; text-align: center; }
.window { display: grid; grid-template-columns: 1fr 2fr 1fr; position: relative; text-align: center; border-radius: 7px; background: var(--soft); font-weight: 650; }
.window span { padding: 9px 0; }
.window span:nth-child(2) { background: #286452; color: #fff9e5; }
.window i { position: absolute; left: 0; top: -12px; transform: translateX(-50%); }
.window i::before { content: ""; display: block; border: 8px solid transparent; border-top: 11px solid var(--ember); }
.playhead { display: block; text-align: center; margin: 8px 0 20px; }
.playhead input { display: block; width: 100%; height: 36px; }
.results-row { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); text-align: center; padding-top: 17px; border-top: 1px solid var(--rule); }
.results-row > div + div { border-left: 1px solid var(--rule); }
.results-row span { font-size: 14px; color: var(--muted); }
.results-row strong { display: block; color: var(--accent); font-size: 18px; margin-top: 4px; }
.results-row .empty { color: var(--ember); }
</style>
