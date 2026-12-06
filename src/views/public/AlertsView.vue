<template>
  <section>
    <h1 class="page-title">水情提示</h1>
    <p class="lead">由水务部门发布的站点告警与避险提示，发布前均经值班主管确认。</p>

    <div v-if="loading" class="grid-3">
      <div v-for="n in 4" :key="n" class="panel">
        <div class="skeleton sk-line sk-title"></div>
        <div class="skeleton sk-line mt-2" style="width: 92%"></div>
        <div class="skeleton sk-line mt-2" style="width: 80%"></div>
      </div>
    </div>

    <div v-else-if="items.length" class="ann-list">
      <article v-for="a in items" :key="a.id" class="ann-item">
        <div class="flex-between">
          <div class="ann-title">⚠️ {{ a.title }}</div>
          <span v-if="a.station_name" class="badge lv-warning">{{ a.station_name }}</span>
        </div>
        <p style="margin: 6px 0 0">{{ a.body }}</p>
        <div v-if="a.station_id" class="ann-meta">
          <router-link :to="`/station/${a.station_id}`">查看该站走势图 →</router-link>
          · 发布于 {{ fmtTime(a.published_at) }}
        </div>
        <div v-else class="ann-meta">发布于 {{ fmtTime(a.published_at) }}</div>
      </article>
    </div>
    <div v-else class="empty">当前没有水情提示，各站水势总体平稳。</div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { usePortalStore } from '@/stores/portal.js'
import { fmtTime } from '@/utils/format.js'

const portal = usePortalStore()
const items = ref([])
const loading = ref(true)

onMounted(async () => {
  try {
    await portal.fetchAlerts()
    items.value = portal.alerts
  } finally {
    loading.value = false
  }
})
</script>
