<template>
  <div>
    <AppHeader title="我的处置记录">
      <template #right>
        <button class="hdr-link" @click="router.push('/m')">新建处置卡</button>
      </template>
    </AppHeader>

    <div class="page page-mobile">
      <div class="filter-bar">
        <button
          v-for="t in tabs"
          :key="t.value"
          class="chip"
          :class="{ active: filter === t.value }"
          @click="filter = t.value"
        >
          {{ t.label }}
          <span class="chip-num">{{ countOf(t.value) }}</span>
        </button>
      </div>

      <div v-if="!filtered.length" class="empty">
        <span class="empty-icon">📋</span>
        暂无处置记录
      </div>

      <div
        v-for="r in filtered"
        :key="r.id"
        class="card record-card"
        @click="openDetail(r.id)"
      >
        <div class="rc-head">
          <b>{{ mediaName(r.mediaType) }}泄漏处置</b>
          <StatusBadge :record="r" />
        </div>
        <dl class="rc-desc">
          <div><dt>处置人</dt><dd>{{ r.responderName }}</dd></div>
          <div><dt>地点</dt><dd>{{ r.location || '—' }}</dd></div>
          <div><dt>提交时间</dt><dd>{{ formatTime(r.submittedAt) }}</dd></div>
        </dl>
        <div v-if="r.status === 'confirmed'" class="rc-confirm">
          <span class="badge badge-confirmed">调度已确认</span>
          <span class="field-hint">{{ r.dispatcherName }} · {{ formatTime(r.confirmedAt) }}</span>
        </div>
        <div v-if="r.syncState === 'overridden'" class="rc-override">
          ⚠️ 调度已修改结论，服务器版本已覆盖本地，请进入详情重新确认
        </div>
      </div>
    </div>

    <QueueBanner />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppHeader from '../../components/AppHeader.vue'
import QueueBanner from '../../components/QueueBanner.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { mediaName } from '../../config/cardConfig.js'
import { useRecordStore } from '../../stores/record.js'
import { formatTime } from '../../utils/format.js'

const router = useRouter()
const recordStore = useRecordStore()
const filter = ref('all')

const tabs = [
  { value: 'all', label: '全部' },
  { value: 'queued', label: '待同步' },
  { value: 'pending', label: '待确认' },
  { value: 'confirmed', label: '已确认' },
]

const filtered = computed(() =>
  recordStore.sortedRecords.filter((r) => {
    if (filter.value === 'all') return true
    if (filter.value === 'queued') return r.syncState === 'queued'
    if (filter.value === 'pending')
      return r.syncState !== 'queued' && r.status === 'pending'
    return r.status === 'confirmed'
  }),
)

function countOf(value) {
  if (value === 'all') return recordStore.records.length
  if (value === 'queued') return recordStore.pendingCount
  if (value === 'pending')
    return recordStore.records.filter(
      (r) => r.syncState !== 'queued' && r.status === 'pending',
    ).length
  return recordStore.records.filter((r) => r.status === 'confirmed').length
}

function openDetail(id) {
  router.push(`/m/records/${id}`)
}
</script>

<style scoped>
.hdr-link {
  background: rgba(255, 255, 255, 0.16);
  border: none;
  color: #fff;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 600;
}
.filter-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
  overflow-x: auto;
}
.chip {
  border: 1px solid var(--color-border);
  background: #fff;
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--color-text-sub);
  white-space: nowrap;
}
.chip.active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #fff;
}
.chip-num {
  margin-left: 4px;
  font-size: 12px;
  opacity: 0.8;
}
.record-card {
  cursor: pointer;
}
.rc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.rc-desc {
  margin: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 12px;
  font-size: 13.5px;
}
.rc-desc dt {
  color: var(--color-text-faint);
  font-size: 12.5px;
}
.rc-desc dd {
  margin: 2px 0 0;
  font-weight: 600;
  word-break: break-all;
}
.rc-confirm {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.rc-override {
  margin-top: 10px;
  background: var(--color-primary-soft);
  color: var(--color-primary-dark);
  border-radius: var(--radius-md);
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 600;
}
</style>
