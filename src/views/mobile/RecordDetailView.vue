<template>
  <div v-if="record">
    <AppHeader title="处置记录详情" />

    <div class="page page-mobile">
      <!-- 服务器版本覆盖提示 -->
      <div v-if="record.syncState === 'overridden'" class="card override-card">
        <h3 style="margin: 0 0 6px">⚠️ 该记录已被调度确认并修改</h3>
        <p style="margin: 0 0 10px; font-size: 13.5px">
          你离线期间的补传内容与服务器版本冲突，系统已按要求用服务器版本覆盖本地数据。
          请仔细核对调度回填的结论后，点击下方按钮完成重新确认。
        </p>
        <button class="btn btn-primary btn-block" @click="ack">
          我已知晓，重新确认
        </button>
      </div>

      <div class="card">
        <div class="detail-head">
          <h2 class="card-title" style="margin-bottom: 0">
            {{ mediaName(record.mediaType) }}泄漏处置卡
          </h2>
          <StatusBadge :record="record" />
        </div>
        <dl class="desc-grid" style="margin-top: 12px">
          <dt>记录编号</dt><dd>{{ record.clientId }}</dd>
          <dt>处置人</dt><dd>{{ record.responderName }}</dd>
          <dt>事故地点</dt><dd>{{ record.location || '—' }}</dd>
          <dt>提交时间</dt><dd>{{ formatTime(record.submittedAt) }}</dd>
          <dt>同步状态</dt><dd>{{ syncText }}</dd>
        </dl>
      </div>

      <!-- 检查项明细 -->
      <div class="card">
        <h2 class="card-title">检查项明细</h2>
        <div
          v-for="(field, idx) in visibleFields"
          :key="field.key"
          class="detail-item"
        >
          <div class="di-head">
            <span class="di-idx">{{ idx + 1 }}</span>
            <b>{{ field.name }}</b>
            <template v-if="field.type === 'check'">
              <span
                class="badge"
                :class="item(field.key)?.done === true ? 'badge-confirmed' : 'badge-danger'"
              >
                {{ item(field.key)?.done === true ? '已做' : '未做' }}
              </span>
            </template>
            <template v-else>
              <span class="badge badge-neutral">{{ protectionLabel(item(field.key)?.protectionLevel) }}</span>
            </template>
          </div>
          <img
            v-if="field.type === 'check' && item(field.key)?.photo"
            :src="item(field.key).photo"
            class="detail-photo"
            alt="现场照片"
          />
          <span v-else-if="field.type === 'check'" class="field-hint">未附照片</span>
        </div>
      </div>

      <!-- 签名 -->
      <div class="card" v-if="record.signature">
        <h2 class="card-title">处置人签名</h2>
        <img :src="record.signature" class="signature-img" alt="签名" />
      </div>

      <!-- 调度二级确认结论 -->
      <div class="card" :class="{ 'confirm-card': record.status === 'confirmed' }">
        <h2 class="card-title">调度二级确认</h2>
        <template v-if="record.status === 'confirmed'">
          <dl class="desc-grid">
            <dt>确认结果</dt>
            <dd>
              <span
                class="badge"
                :class="record.confirmResult === 'pass' ? 'badge-confirmed' : 'badge-danger'"
              >
                {{ record.confirmResult === 'pass' ? '确认通过' : '需整改' }}
              </span>
            </dd>
            <dt>值班调度</dt><dd>{{ record.dispatcherName }}</dd>
            <dt>确认时间</dt><dd>{{ formatTime(record.confirmedAt) }}</dd>
          </dl>
          <div class="conclusion-box">
            <div class="field-label" style="margin-bottom: 4px">回填结论</div>
            <p style="margin: 0; white-space: pre-wrap">{{ record.conclusionText || '—' }}</p>
          </div>
        </template>
        <div v-else class="pending-box">
          <span class="badge badge-pending">等待值班调度二级确认</span>
          <p class="field-hint" style="margin: 8px 0 0">
            调度确认并回填结论后，本页将自动刷新为「已确认」
          </p>
        </div>
      </div>

      <button
        v-if="record.syncState === 'queued'"
        class="btn btn-primary btn-block btn-lg"
        @click="recordStore.retryOne(record.clientId)"
      >
        立即补传该记录
      </button>
    </div>

    <QueueBanner />
  </div>

  <div v-else class="empty">
    <span class="empty-icon">🔍</span>
    记录不存在或已被移除
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppHeader from '../../components/AppHeader.vue'
import QueueBanner from '../../components/QueueBanner.vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { getVisibleFields, mediaName, protectionLabel } from '../../config/cardConfig.js'
import { useRecordStore } from '../../stores/record.js'
import { useToastStore } from '../../stores/toast.js'
import { formatTime } from '../../utils/format.js'

const route = useRoute()
const router = useRouter()
const recordStore = useRecordStore()
const toast = useToastStore()

const record = computed(() => recordStore.getById(route.params.id))
const visibleFields = computed(() =>
  record.value ? getVisibleFields(record.value.mediaType) : [],
)

function item(key) {
  return record.value?.items?.[key]
}

const syncText = computed(() => {
  const map = {
    queued: '待同步（本地暂存）',
    syncing: '同步中',
    synced: '已同步服务器',
    overridden: '服务器版本已覆盖',
  }
  return map[record.value.syncState] ?? '已同步'
})

function ack() {
  recordStore.acknowledgeOverride(record.value.clientId)
  toast.success('已完成重新确认')
  router.push('/m/records')
}
</script>

<style scoped>
.override-card {
  border-color: rgba(192, 57, 43, 0.45);
  background: var(--color-primary-soft);
}
.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.detail-item {
  padding: 12px 0;
  border-bottom: 1px solid var(--color-border);
}
.detail-item:last-child {
  border-bottom: none;
}
.di-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.di-idx {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-weight: 700;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.confirm-card {
  border-color: rgba(30, 142, 90, 0.35);
}
.conclusion-box {
  margin-top: 12px;
  background: #f8f9fb;
  border-radius: var(--radius-md);
  padding: 12px;
}
.pending-box {
  padding: 6px 0;
}
</style>
