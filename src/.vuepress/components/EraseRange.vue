<script setup>
import { ref } from 'vue'
import { useJournal } from './useJournal'

const { t } = useJournal()
const position = ref(1)
// 以 [1, 2, 3] 运行 empty-range.cpp，按间隙位置记录实测计数。
const before = [3, 2, 1, 0]
</script>

<template>
  <section class="erase-range" :aria-label="t('删除空区间的实测结果', 'Empty range measurements')">
    <div class="prompt">
      <strong>{{ t('选择数组中的间隙', 'Choose a gap in the array') }}</strong>
      <span>p = {{ position }} · [{{ position }}, {{ position }})</span>
    </div>
    <div class="gaps" role="group" :aria-label="t('空区间的位置', 'Empty range position')">
      <button v-for="p in [0, 1, 2, 3]" :key="p" type="button" :aria-pressed="p === position"
        :aria-label="t('位置 ' + p, 'Position ' + p)" @click="position = p">{{ p }}</button>
    </div>
    <div class="array" aria-hidden="true">
      <b v-for="n in [1, 2, 3]" :key="n" :class="{ touched: n > position }">{{ n }}</b>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div class="explain">{{ position === 3
        ? t('末尾没有元素可移动，旧版也会通过。', 'At the end there is no tail. Even the old code passes.')
        : t('斜线标出旧版尝试原地移动的元素。', 'Stripes mark the elements the old code tried to move onto themselves.') }}</div>
      <div class="counts">
        <span></span><span>{{ t('移动构造', 'Move constructors') }}</span><span>{{ t('析构', 'Destructors') }}</span>
        <span>{{ t('修复前', 'Before') }}</span><b>{{ before[position] }}</b><b>{{ before[position] }}</b>
        <span>{{ t('修复后', 'After') }}</span><b>0</b><b>0</b>
      </div>
    </div>
  </section>
</template>

<style scoped>
.erase-range { margin: 1.6em 0; padding: clamp(14px, 4vw, 28px); border: 1px solid var(--rule); border-radius: 16px; background: var(--panel); font-size: 15px; line-height: 1.45; }
.prompt { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
.prompt span { color: var(--accent); font: 600 14px ui-monospace, monospace; }
.gaps { display: flex; justify-content: space-between; margin: 18px 0 12px; }
#notes .gaps button { position: relative; width: 44px; height: 44px; border-radius: 50%; background: var(--soft); color: var(--accent); font: 600 16px ui-monospace, monospace; }
#notes .gaps button[aria-pressed=true] { background: var(--accent); color: var(--panel); }
.gaps button[aria-pressed=true]::after { content: ''; position: absolute; top: 96%; left: 50%; transform: translateX(-50%); border: 7px solid transparent; border-top: 10px solid var(--accent); }
.array { margin: 0 22px; display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; }
.array b { margin-inline: 3px; border-radius: 7px; background: var(--soft); font: 600 21px/2.5 ui-monospace, monospace; }
.array .touched { background: repeating-linear-gradient(125deg, #ef95532a 0 5px, #ef95530a 5px 10px); box-shadow: inset 0 0 0 1px var(--ember); }
.explain { margin: 14px 0 18px; font-size: 14px; color: var(--muted); text-align: center; }
.counts { display: grid; grid-template-columns: auto 1fr 1fr; text-align: center; align-items: center; border-top: 1px solid var(--rule); padding-top: 14px; gap: 9px; font-size: 14px; }
.counts span:nth-child(3n+1) { text-align: left; }
.counts b { color: var(--accent); font: 650 18px ui-monospace, monospace; }
</style>
