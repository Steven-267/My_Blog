<script setup>
import { computed, ref } from 'vue'
import { useJournal } from './useJournal'

const { t } = useJournal()
const mode = ref(0)
// 对应正文里三条 pandas 断言的实际返回值。
const readings = [[1, 1], ['1', '1'], ['000001', '1']]
const values = computed(() => readings[mode.value])
const names = computed(() => [
  t('自动推断', 'Infer types'),
  t('读完再转换', 'Convert later'),
  t('读入时指定', 'Read as text'),
])
</script>

<template>
  <section class="symbol-demo" :aria-label="t('股票代码读取实验', 'Reading instrument symbols')">
    <div class="methods" role="group" :aria-label="t('读取方式', 'Read strategy')">
      <button type="button" v-for="(name,i) in names" :key="name" :aria-pressed="mode === i" @click="mode = i">{{ name }}</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div class="ticker" v-for="(symbol,i) in values" :key="i">
        <span>{{ ['000001', '1'][i] }}</span><span aria-hidden="true">→</span><b>{{ JSON.stringify(symbol) }}</b>
      </div>
      <strong :class="{ distinct: values[0] !== values[1] }">
        {{ values[0] === values[1] ? t('只剩一个代码，两条记录无法区分。', 'One symbol. The two keys have collided.') : t('两个代码都保留了。', 'Two distinct symbols survive.') }}
      </strong>
    </div>
  </section>
</template>

<style scoped>
.symbol-demo { margin: 1.5em 0; padding: clamp(12px, 3vw, 24px); border: 1px solid var(--rule); border-radius: 15px; background: var(--panel); }
.methods { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-bottom: 18px; }
#notes .methods button { font-size: clamp(12px, 2.5vw, 15px); line-height: 1.4; padding: 9px 4px; border-radius: 8px; }
#notes .methods button[aria-pressed=true] { background: var(--soft); color: var(--accent); font-weight: 680; }
.ticker { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; text-align: center; font: 600 17px/2.2 ui-monospace, monospace; }
.ticker span:nth-child(2) { color: var(--muted); }
strong { display: block; text-align: center; color: var(--ember); border-top: 1px solid var(--rule); margin-top: 15px; padding-top: 15px; font-size: 15px; }
.distinct { color: var(--accent); }
</style>
