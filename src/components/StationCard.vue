<template>
  <component
    :is="station.id && !compact ? 'router-link' : 'div'"
    :to="station.id ? `/station/${station.id}` : undefined"
    :class="['station-card', levelClass(station.level), { 'is-link': !compact }]"
    :style="compact ? { minHeight: 0 } : null"
  >
    <div class="card-head">
      <div>
        <div class="card-title">{{ station.name }}</div>
        <div class="card-sub">
          {{ station.riverName || riverFallback }} · {{ station.section || '—' }}
          <template v-if="station.code">（{{ station.code }}）</template>
        </div>
      </div>
      <span :class="['badge', levelClass(station.level)]">{{ levelLabel(station.level) }}</span>
    </div>

    <div class="metric-row">
      <div class="metric">
        <span class="v" :class="metricClass">{{ fmtNumber(station.latest?.water_level) }}</span>
        <span class="u">当前水位 (米)</span>
      </div>
      <div class="metric">
        <span class="v">{{ station.latest ? Math.round(station.latest.flow).toLocaleString() : '—' }}</span>
        <span class="u">流量 (m³/s)</span>
      </div>
    </div>

    <div class="threshold-line">
      <span>警戒水位 <b>{{ fmtNumber(station.warning_level) }}</b> 米</span>
      <span>保证水位 <b>{{ fmtNumber(station.guarantee_level) }}</b> 米</span>
      <span v-if="station.warning_flow">警戒流量 <b>{{ Number(station.warning_flow).toLocaleString() }}</b></span>
    </div>

    <div class="plain-text">
      <span v-if="overHint" class="over-hint">⚠️ </span>{{ station.plainText || '当前水势平稳。' }}
    </div>
  </component>
</template>

<script setup>
import { computed } from 'vue'
import { fmtNumber, levelLabel, levelClass } from '@/utils/format.js'

const props = defineProps({
  station: { type: Object, required: true },
  compact: { type: Boolean, default: false }
})

const riverFallback = computed(() => props.station.river_name || '')
const overHint = computed(() => ['warning', 'guarantee', 'attention'].includes(props.station.level))
const metricClass = computed(() =>
  props.station.level === 'guarantee' || props.station.level === 'warning'
    ? 'metric-alert'
    : ''
)
</script>

<style scoped>
.station-card.is-link {
  color: inherit;
  text-decoration: none;
}
.metric-alert {
  color: var(--level-warning-color);
}
.station-card.lv-guarantee .metric-alert {
  color: var(--level-guarantee-color);
}
.over-hint {
  margin-right: 2px;
}
</style>
