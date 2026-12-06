<template>
  <section>
    <h1 class="page-title">公告栏 · 汛期特别提示</h1>
    <p class="lead">
      公告按设定时间自动上下线；标注「汛期」的为汛期特别提示，请优先留意。
    </p>

    <div v-if="loading" class="ann-list">
      <div v-for="n in 3" :key="n" class="ann-item">
        <div class="skeleton sk-line sk-title"></div>
        <div class="skeleton sk-line mt-2" style="width: 88%"></div>
      </div>
    </div>

    <div v-else-if="items.length" class="ann-list">
      <article v-for="a in items" :key="a.id" :class="['ann-item', { flood: a.category === 'flood' }]">
        <div class="flex-between">
          <div class="ann-title">
            <span v-if="a.category === 'flood'">🌊 汛期提示 · </span>{{ a.title }}
          </div>
          <span v-if="a.category === 'flood'" class="badge lv-warning">汛期</span>
        </div>
        <p style="margin: 6px 0 0">{{ a.body }}</p>
        <div class="ann-meta">
          展示时段：{{ fmtTime(a.online_at, 'MM-DD HH:mm') }} 至 {{ fmtTime(a.offline_at, 'MM-DD HH:mm') }}
        </div>
      </article>
    </div>
    <div v-else class="empty">当前没有正在展示的公告。</div>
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
    await portal.fetchAnnouncements()
    items.value = portal.announcements
  } finally {
    loading.value = false
  }
})
</script>
