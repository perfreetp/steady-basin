<template>
  <section>
    <router-link to="/" class="back-link">← 返回实时水情</router-link>

    <div v-if="loading" class="panel">
      <div class="skeleton sk-line sk-title"></div>
      <div class="skeleton" style="height: 340px; margin-top: 16px; border-radius: 14px"></div>
    </div>

    <template v-else-if="data">
      <div class="panel mb-2">
        <div class="flex-between">
          <div>
            <h1 class="page-title" style="margin: 0">{{ data.station.name }}</h1>
            <p class="muted">
              站码 {{ data.station.code }} · 近 48 小时逐时水情
            </p>
          </div>
          <span :class="['badge', levelClass(stationLevel)]">{{ levelLabel(stationLevel) }}</span>
        </div>
        <TrendChart :points="data.points" :station="data.station" :loading="loading" />
      </div>

      <div class="grid-3">
        <div class="panel stat-block">
          <div class="muted">最新水位</div>
          <div class="big-num">{{ fmtNumber(latest?.water_level) }} <small>米</small></div>
        </div>
        <div class="panel stat-block">
          <div class="muted">最新流量</div>
          <div class="big-num">{{ latest ? Math.round(latest.flow).toLocaleString() : '—' }} <small>m³/s</small></div>
        </div>
        <div class="panel stat-block">
          <div class="muted">更新时间</div>
          <div class="big-num" style="font-size: 18px">{{ fmtFullTime(latest?.ts) }}</div>
        </div>
      </div>

      <div v-if="alerts.length" class="panel mt-2">
        <h3>本站水情提示</h3>
        <div v-for="a in alerts" :key="a.id" class="ann-item">
          <div class="ann-title">{{ a.title }}</div>
          <div>{{ a.body }}</div>
        </div>
      </div>
    </template>

    <div v-else class="empty">未找到该站点数据</div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TrendChart from '@/components/TrendChart.vue'
import { usePortalStore } from '@/stores/portal.js'
import { fmtNumber, fmtFullTime, levelLabel, levelClass } from '@/utils/format.js'

const route = useRoute()
const portal = usePortalStore()
const data = ref(null)
const alerts = ref([])
const loading = ref(false)

const latest = computed(() => data.value?.points?.at(-1))
const stationLevel = computed(() => {
  const s = data.value?.station
  const lv = latest.value?.water_level
  if (!s || lv == null) return 'normal'
  if (lv >= s.guarantee_level) return 'guarantee'
  if (lv >= s.warning_level) return 'warning'
  if (lv >= s.attention_level) return 'attention'
  return 'normal'
})

async function load(id) {
  loading.value = true
  try {
    data.value = await portal.fetchTrend(id)
    await portal.fetchAlerts(id)
    alerts.value = portal.alerts
  } finally {
    loading.value = false
  }
}

watch(
  () => route.params.id,
  (id) => id && load(id),
  { immediate: true }
)
</script>

<style scoped>
.back-link {
  display: inline-block;
  margin: 14px 0 6px;
  font-size: 14px;
}
.stat-block .big-num {
  font-size: 26px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  margin-top: 4px;
}
.stat-block .big-num small {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-3);
}
</style>
