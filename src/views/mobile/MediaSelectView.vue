<template>
  <div>
    <AppHeader title="应急处置卡点检" :show-back="false">
      <template #right>
        <button class="hdr-link" @click="router.push('/m/records')">
          我的记录
          <span v-if="recordStore.pendingCount" class="hdr-badge">{{ recordStore.pendingCount }}</span>
        </button>
      </template>
    </AppHeader>

    <div class="page page-mobile">
      <!-- 待同步提示 -->
      <div v-if="recordStore.overrideAlerts.length" class="card alert-card" @click="goFirstOverride">
        <b>⚠️ {{ recordStore.overrideAlerts.length }} 条记录被服务器版本覆盖</b>
        <p>调度已确认并回填结论，请进入详情重新确认。</p>
      </div>

      <div class="card">
        <h2 class="card-title">选择事故介质</h2>
        <div class="media-grid">
          <button
            v-for="m in MEDIA_TYPES"
            :key="m.code"
            class="media-card"
            @click="openCard(m.code)"
          >
            <span class="m-icon">{{ m.icon }}</span>
            <span class="m-name">{{ m.name }}</span>
            <span class="m-desc">{{ m.desc }}</span>
            <span class="m-fields">
              {{ getVisibleFields(m.code).length }} 项检查
              <template v-if="hasDraft(m.code)"> · 草稿 {{ draftPercent(m.code) }}%</template>
            </span>
          </button>
        </div>
      </div>

      <!-- 草稿 -->
      <div v-if="draftStore.draftList.length" class="card">
        <h2 class="card-title">未完成草稿</h2>
        <div v-for="d in draftStore.draftList" :key="d.mediaType" class="draft-row">
          <div class="draft-info" @click="openCard(d.mediaType)">
            <b>{{ mediaName(d.mediaType) }}处置卡</b>
            <span class="field-hint">
              已填 {{ completionRatio(d) }}% · 更新于 {{ formatTime(d.updatedAt) }}
            </span>
          </div>
          <button class="btn btn-outline btn-sm" @click="openCard(d.mediaType)">继续填写</button>
          <button class="btn btn-ghost btn-sm danger" @click="discard(d.mediaType)">删除</button>
        </div>
      </div>

      <!-- 角色切换（演示用：同一浏览器体验两个终端） -->
      <div class="card">
        <h2 class="card-title">终端角色</h2>
        <div class="role-switch-mobile">
          <button
            :class="{ active: role.role === 'responder' }"
            @click="role.setRole('responder')"
          >
            现场处置员（手机端）
          </button>
          <button
            :class="{ active: role.role === 'dispatcher' }"
            @click="role.setRole('dispatcher')"
          >
            值班调度（桌面端）
          </button>
        </div>
      </div>

      <!-- 网络模拟（演示弱网队列） -->
      <div class="card">
        <h2 class="card-title">现场网络</h2>
        <div class="net-row">
          <div>
            <b>{{ network.isOnline ? '网络在线' : '网络离线（模拟弱网）' }}</b>
            <p class="field-hint" style="margin: 4px 0 0">
              离线时提交将进入待同步队列，恢复后自动补传；当前待传
              <b style="color: var(--color-warning)">{{ recordStore.pendingCount }}</b> 条
            </p>
          </div>
          <label class="switch">
            <input
              type="checkbox"
              :checked="network.simOffline"
              @change="onToggleOffline"
            />
            <span class="slider"></span>
          </label>
        </div>
      </div>
    </div>

    <QueueBanner />
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import AppHeader from '../../components/AppHeader.vue'
import QueueBanner from '../../components/QueueBanner.vue'
import { MEDIA_TYPES, getVisibleFields, mediaName } from '../../config/cardConfig.js'
import { completionRatio } from '../../config/validation.js'
import { useDraftStore } from '../../stores/draft.js'
import { useNetworkStore } from '../../stores/network.js'
import { useRecordStore } from '../../stores/record.js'
import { useRoleStore } from '../../stores/role.js'
import { useToastStore } from '../../stores/toast.js'
import { formatTime } from '../../utils/format.js'

const router = useRouter()
const draftStore = useDraftStore()
const network = useNetworkStore()
const recordStore = useRecordStore()
const role = useRoleStore()
const toast = useToastStore()

function hasDraft(mediaType) {
  return Boolean(draftStore.load(mediaType))
}

function draftPercent(mediaType) {
  return completionRatio(draftStore.load(mediaType))
}

function openCard(mediaType) {
  router.push(`/m/card/${mediaType}`)
}

function discard(mediaType) {
  if (window.confirm('确认删除该草稿？已填内容将被清除。')) {
    draftStore.clear(mediaType)
    toast.info('草稿已删除')
  }
}

function onToggleOffline(e) {
  const offline = e.target.checked
  network.setSimOffline(offline)
  if (!offline) {
    toast.success('网络已恢复，开始自动补传')
    recordStore.flushQueue()
    recordStore.pull()
  } else {
    toast.warning('已切换为离线模式')
  }
}

function goFirstOverride() {
  const r = recordStore.overrideAlerts[0]
  if (r) router.push(`/m/records/${r.id}`)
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
  position: relative;
}
.hdr-badge {
  background: #fdb022;
  color: #7a2e0e;
  border-radius: 999px;
  font-size: 11px;
  padding: 0 6px;
  margin-left: 4px;
}
.alert-card {
  border-color: rgba(192, 57, 43, 0.4);
  background: var(--color-primary-soft);
}
.alert-card p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--color-primary-dark);
}
.role-switch-mobile {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.role-switch-mobile button {
  border: 1px solid var(--color-border);
  background: #fff;
  border-radius: var(--radius-md);
  padding: 10px 8px;
  font-weight: 600;
  font-size: 13.5px;
  color: var(--color-text-sub);
}
.role-switch-mobile button.active {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.draft-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-border);
}
.draft-row:last-child {
  border-bottom: none;
}
.draft-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.btn-sm {
  padding: 6px 12px;
  font-size: 13px;
}
.btn-ghost.danger {
  color: var(--color-primary);
}
.net-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.switch {
  position: relative;
  width: 48px;
  height: 26px;
  flex: none;
}
.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}
.slider {
  position: absolute;
  inset: 0;
  background: #cbd2dc;
  border-radius: 999px;
  transition: 0.2s;
}
.slider::before {
  content: '';
  position: absolute;
  width: 20px;
  height: 20px;
  left: 3px;
  top: 3px;
  background: #fff;
  border-radius: 50%;
  transition: 0.2s;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
}
.switch input:checked + .slider {
  background: var(--color-primary);
}
.switch input:checked + .slider::before {
  transform: translateX(22px);
}
</style>
