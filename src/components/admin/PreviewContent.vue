<template>
  <div class="preview-root">
    <div class="mini-header">
      <span>💧 流域水情公众门户</span>
      <span class="mini-time">{{ fmtTime(Date.now(), 'HH:mm') }}</span>
    </div>

    <div v-if="preview.type === 'none'" class="empty" style="padding: 30px 8px">
      在左侧表单中编辑内容，<br />这里会实时呈现公众端效果
    </div>

    <!-- 站点预览：用草稿阈值 + 最近实测水位（如有）计算分级 -->
    <template v-else-if="preview.type === 'station'">
      <div :class="['preview-grid', mode === 'desktop' ? 'preview-grid-3' : 'preview-grid-1']">
        <div :class="['station-card', levelClass(level), 'preview-station']">
          <div class="card-head">
            <div>
              <div class="card-title">{{ d.name || '未命名站点' }}</div>
              <div class="card-sub">{{ riverName }} · {{ d.section || '断面位置' }}</div>
            </div>
            <span :class="['badge', levelClass(level)]">{{ levelLabel(level) }}</span>
          </div>
          <div class="metric-row">
            <div class="metric">
              <span class="v">{{ fmtNumber(latestLevel) }}</span>
              <span class="u">当前水位 (米)</span>
            </div>
            <div class="metric">
              <span class="v">{{ d.warning_flow ? Number(d.warning_flow).toLocaleString() : '—' }}</span>
              <span class="u">警戒流量</span>
            </div>
          </div>
          <div class="threshold-line">
            <span>警戒 <b>{{ fmtNumber(d.warning_level) }}</b></span>
            <span>保证 <b>{{ fmtNumber(d.guarantee_level) }}</b></span>
          </div>
          <div class="plain-text">{{ plain }}</div>
        </div>
        <!-- 桌面三栏的其余栏位：占位示意，帮助编辑想象宽屏排布 -->
        <template v-if="mode === 'desktop'">
          <div v-for="n in 2" :key="n" class="grid-placeholder" aria-hidden="true">
            三栏布局<br />相邻站点卡片
          </div>
        </template>
      </div>
    </template>

    <!-- 告警 / 问答预览 -->
    <template v-else-if="preview.type === 'alert' || preview.type === 'faq'">
      <article class="ann-item" :class="{ flood: preview.type === 'alert' }">
        <div class="ann-title">
          <span v-if="preview.type === 'alert'">⚠️ </span>{{ d.title || '（请输入标题）' }}
        </div>
        <p class="preview-body">{{ d.body || '（正文内容将显示在这里，请使用公众看得懂的通俗表达）' }}</p>
        <div v-if="preview.type === 'alert' && stationName" class="ann-meta">关联站点：{{ stationName }}</div>
      </article>
    </template>

    <!-- 公告 / 汛期提示预览 -->
    <template v-else-if="preview.type === 'announcement'">
      <article class="ann-item" :class="{ flood: d.category === 'flood' }">
        <div class="ann-title">
          <span v-if="d.category === 'flood'">🌊 汛期提示 · </span>{{ d.title || '（公告标题）' }}
        </div>
        <p class="preview-body">{{ d.body || '（公告正文将显示在这里）' }}</p>
        <div class="ann-meta">
          展示时段：{{ d.online_at ? fmtTime(d.online_at, 'MM-DD HH:mm') : '上线时间' }}
          至 {{ d.offline_at ? fmtTime(d.offline_at, 'MM-DD HH:mm') : '下线时间' }}
        </div>
      </article>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { usePreviewStore } from '@/stores/preview.js'
import { useAdminStore } from '@/stores/admin.js'
import { fmtNumber, fmtTime, levelLabel, levelClass } from '@/utils/format.js'

const props = defineProps({
  mode: { type: String, required: true } // phone | desktop
})
const preview = usePreviewStore()
const admin = useAdminStore()

const d = computed(() => preview.draft || {})

const stationName = computed(() => {
  if (d.value.station_id == null) return ''
  return admin.stations.find((s) => s.id === d.value.station_id)?.name || ''
})
const riverName = computed(() => {
  if (d.value.river_id == null) return '所属河道'
  return admin.rivers.find((r) => r.id === d.value.river_id)?.name || '所属河道'
})

// 编辑阈值时，用该站最近一次实测水位评估新阈值下的分级（新站无数据则按正常展示）
const latestLevel = computed(() => {
  const s = admin.stations.find((x) => x.id === d.value.id)
  return s?.latest?.water_level ?? null
})
const level = computed(() => {
  const lv = latestLevel.value
  if (lv == null) return 'normal'
  if (d.value.guarantee_level != null && lv >= Number(d.value.guarantee_level)) return 'guarantee'
  if (d.value.warning_level != null && lv >= Number(d.value.warning_level)) return 'warning'
  if (d.value.attention_level != null && lv >= Number(d.value.attention_level)) return 'attention'
  return 'normal'
})
const plain = computed(() => {
  const lv = latestLevel.value
  if (lv == null) return '新建站点暂无实测数据，发布后将在此显示通俗水情说明。'
  if (level.value === 'guarantee') return `当前水位已超过保证水位 ${(lv - Number(d.value.guarantee_level)).toFixed(2)} 米，防汛形势严峻，请一切行动听从防汛指挥。`
  if (level.value === 'warning') return `当前水位超过警戒水位 ${(lv - Number(d.value.warning_level)).toFixed(2)} 米，请沿岸居民留意转移通知，不要在江边河边逗留。`
  if (level.value === 'attention') return `当前水位已超过警戒准备水位 ${(lv - Number(d.value.attention_level)).toFixed(2)} 米，请远离河滩低洼区域。`
  return '当前水势平稳，未达到警戒水位，请正常关注水情变化。'
})
</script>

<style scoped>
.preview-root {
  font-size: 13px;
}
.mini-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: linear-gradient(135deg, var(--brand), var(--brand-2));
  color: #fff;
  padding: 8px 10px;
  border-radius: 10px;
  font-weight: 700;
  font-size: 12.5px;
  margin-bottom: 10px;
}
.grid-1,
.preview-grid-1 {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
/* 桌面预览固定三栏，模拟宽屏排布，不受全局响应式断点影响 */
.preview-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.grid-placeholder {
  border: 1px dashed var(--border);
  border-radius: 12px;
  display: grid;
  place-items: center;
  text-align: center;
  color: var(--text-3);
  font-size: 10.5px;
  padding: 8px;
  min-height: 120px;
}
.preview-body {
  margin: 6px 0 0;
  color: var(--text-2);
  font-size: 12.5px;
}
</style>
