<script setup>
import { computed, ref } from 'vue'
import { useJournal } from './useJournal'
const { t, en } = useJournal()
const props = defineProps({ experiment: String })
const rate = ref(35)
const cutoff = ref(2)
const losses = ref(16)
// 第一个值为重做数，第二个为纠正数，第三个为新增错误数，对应文中四组工单。
const retries = [[100,16,6], [60,15,3], [30,13,2], [10,8,0], [0,0,0]]
const retry = computed(() => retries[cutoff.value])
const savings = computed(() => 6016 - 64 * rate.value)
const winRate = computed(() => ((losses.value + 4) * 100 / (2 * losses.value + 4)).toFixed(1))
const units = n => n.toLocaleString('en-US')
</script>

<template>
  <section class="tradeoff">
    <template v-if="experiment === 'prefix'">
      <label for="rate">{{ t('前缀单价占原价的比例', 'Cached prefix price as a share of full price') }} <b>{{ rate }}%</b></label>
      <input id="rate" v-model.number="rate" type="range" min="0" max="100"/>
      <div v-if="en" class="readout" aria-live="polite">
        <strong v-if="savings === 0">Both schedules cost the same.</strong>
        <strong v-else>Updating {{ savings > 0 ? 'every three turns' : 'every turn' }} saves {{ units(Math.abs(savings)) }} cost units.</strong>
        Updating every turn costs {{ units(14604 + 230.4 * rate) }}. Every three turns costs {{ units(8588 + 294.4 * rate) }}. Input only.
      </div>
      <div v-else class="readout" aria-live="polite">
        <strong v-if="savings === 0">两种策略成本相同</strong>
        <strong v-else>{{ savings > 0 ? '每三轮更新' : '逐轮更新' }}少花 {{ units(Math.abs(savings)) }} 个成本单位</strong>
        逐轮更新 {{ units(14604 + 230.4 * rate) }}，每三轮更新 {{ units(8588 + 294.4 * rate) }}。仅比较输入。
      </div>
    </template>
    <template v-else-if="experiment === 'routing'">
      <label for="cutoff">{{ t('触发重做的最低风险分', 'Minimum risk score for a retry') }} <b>{{ cutoff }}</b></label>
      <input id="cutoff" v-model.number="cutoff" type="range" min="0" max="4"/>
      <div v-if="en" class="readout" aria-live="polite">
        <strong>{{ 80 + retry[1] - retry[2] }} / 100 pass · ${{ (1 + retry[0] * 0.04).toFixed(2) }} total</strong>
        {{ retry[0] }} retries, {{ retry[1] }} corrections and {{ retry[2] }} new errors in the simulated tickets above.
      </div>
      <div v-else class="readout" aria-live="polite">
        <strong>通过 {{ 80 + retry[1] - retry[2] }} / 100 张 · 共 {{ (1 + retry[0] * 0.04).toFixed(2) }} 美元</strong>
        重做 {{ retry[0] }} 张，修正 {{ retry[1] }} 张，改错 {{ retry[2] }} 张。采用上表模拟工单。
      </div>
    </template>
    <template v-else-if="experiment === 'paired'">
      <label for="losses">{{ t('总分固定在 80 → 84，改变回退题数', 'Regressions at a fixed score change of 80 → 84') }} <b>{{ losses }}</b></label>
      <input id="losses" v-model.number="losses" type="range" min="0" max="16"/>
      <div v-if="en" class="readout" aria-live="polite">
        <strong>{{ losses + 4 }} gains, {{ losses }} regressions. The new model wins {{ winRate }}% of disagreements.</strong>
        Both pass {{ 80 - losses }} and both fail {{ 16 - losses }} of the 100 simulated cases.
      </div>
      <div v-else class="readout" aria-live="polite">
        <strong>{{ losses + 4 }} 题进步，{{ losses }} 题退步，{{ winRate }}% 的分歧题由新版胜出</strong>
        同时通过 {{ 80 - losses }} 题，同时失败 {{ 16 - losses }} 题。模拟样本共 100 题。
      </div>
    </template>
  </section>
</template>

<style scoped>
.tradeoff { background: var(--soft); color: var(--ink); margin: 1.6em 0; padding: 20px 24px; border-radius: 14px; line-height: 1.7; }
label { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 15px; font-weight: 600; }
label b { color: var(--accent); font-size: 22px; font-variant-numeric: tabular-nums; }
input { accent-color: var(--accent); cursor: pointer; width: 100%; margin: 7px 0; height: 30px; }
.readout { font-size: 14px; }
.readout strong { display: block; margin-bottom: 6px; font-size: 18px; color: var(--accent); }
</style>
