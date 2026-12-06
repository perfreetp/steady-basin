<template>
  <section>
    <div class="flex-between">
      <div>
        <h1 class="page-title" style="margin-bottom: 4px">实时水情</h1>
        <p class="muted">
          按河道展示各站当前水位 / 流量与警戒水位对比，数据更新于
          {{ fmtTime(portal.generatedAt, 'YYYY-MM-DD HH:mm:ss') }}
        </p>
      </div>
      <button class="btn btn-sm" :disabled="portal.loading" @click="refresh">
        🔄 刷新
      </button>
    </div>

    <div v-if="portal.error" class="error-box">
      数据加载失败：{{ portal.error }}
      <button class="btn btn-sm" style="margin-left: 10px" @click="refresh">重试</button>
    </div>

    <!-- 概览统计条 -->
    <div v-if="!portal.loading" class="summary-strip">
      <div class="summary-item">
        <div class="num">{{ totalStations }}</div>
        <div class="lbl">在管站点</div>
      </div>
      <div class="summary-item">
        <div class="num" style="color: var(--level-warning-color)">{{ portal.overWarningCount }}</div>
        <div class="lbl">超警戒 / 保证站点</div>
      </div>
      <div class="summary-item">
        <div class="num" style="color: var(--level-attention-color)">{{ attentionCount }}</div>
        <div class="lbl">需关注站点</div>
      </div>
      <div class="summary-item">
        <div class="num" style="color: var(--level-normal-color)">{{ normalCount }}</div>
        <div class="lbl">水势平稳站点</div>
      </div>
    </div>

    <!-- 首屏骨架屏：与卡片同尺寸，占位不抖动 -->
    <div v-if="portal.loading" class="grid-3">
      <SkeletonCard v-for="n in 8" :key="n" />
    </div>

    <template v-else>
      <div v-for="basin in portal.groupedVisible" :key="basin.slug" class="basin-block">
        <h2 class="basin-name">
          <span class="basin-dot" :style="{ background: 'var(--brand)' }"></span>
          {{ basin.name }}
          <span class="muted" style="font-weight: 400; font-size: 13px">{{ basin.description }}</span>
        </h2>

        <div v-for="river in basin.rivers" :key="river.id" class="river-group">
          <h3 class="river-title">
            {{ river.name }}
            <span class="count-pill">{{ river.stations.length }} 站</span>
          </h3>
          <div class="grid-3">
            <StationCard v-for="s in river.stations" :key="s.id" :station="s" />
          </div>
        </div>
      </div>

      <div v-if="portal.hasMore" v-lazy-load="portal.loadNextPage" class="load-sentinel">
        <span>正在加载更多站点…</span>
      </div>
      <div v-else-if="totalStations" class="load-sentinel">
        <span>已展示全部 {{ totalStations }} 个站点</span>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import StationCard from '@/components/StationCard.vue'
import SkeletonCard from '@/components/SkeletonCard.vue'
import { usePortalStore } from '@/stores/portal.js'
import { fmtTime } from '@/utils/format.js'

const portal = usePortalStore()

const totalStations = computed(() => portal.flatStations.length)
const attentionCount = computed(() => portal.flatStations.filter((s) => s.level === 'attention').length)
const normalCount = computed(() => portal.flatStations.filter((s) => s.level === 'normal').length)

async function refresh() {
  await portal.fetchOverview()
}

onMounted(() => {
  portal.fetchOverview()
  portal.startPolling()
})
onBeforeUnmount(() => portal.stopPolling())
</script>

<style scoped>
.basin-block {
  margin-bottom: 26px;
}
.basin-name {
  font-size: 19px;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 18px 0 12px;
}
.basin-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
</style>
