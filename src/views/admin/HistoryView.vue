<template>
  <div>
    <h2>发布与修改追溯</h2>
    <p class="lead">所有新增、编辑、提交、确认、驳回操作均留痕，可按对象类型筛选，查看字段级前后对比。</p>

    <div class="panel mb-2 filters">
      <div class="field" style="margin: 0; min-width: 160px">
        <label>对象类型</label>
        <select v-model="filters.entityType" class="select" @change="reload">
          <option value="">全部</option>
          <option value="station">站点</option>
          <option value="content">文案 / 问答</option>
          <option value="announcement">公告</option>
        </select>
      </div>
      <div class="field" style="margin: 0; min-width: 200px">
        <label>对象 ID</label>
        <input v-model="filters.entityId" class="input" placeholder="精确查询某个对象" @keyup.enter="reload" />
      </div>
      <button class="btn btn-primary" style="align-self: flex-end" @click="reload">查询</button>
    </div>

    <div v-if="loading" class="panel">
      <div v-for="n in 5" :key="n" class="skeleton sk-line" style="margin-bottom: 12px; width: 80%"></div>
    </div>

    <div v-else-if="admin.history.length" class="timeline">
      <div v-for="log in admin.history" :key="log.id" class="tl-item panel">
        <div class="flex-between">
          <div>
            <span :class="['badge', actionMeta(log.action).cls]">{{ actionMeta(log.action).label }}</span>
            <b style="margin-left: 8px">{{ typeLabel(log.entity_type) }} #{{ log.entity_id }}</b>
            <span v-if="log.batch_id" class="muted"> · 批次 #{{ log.batch_id }}</span>
          </div>
          <div class="muted">{{ fmtFullTime(log.created_at) }}</div>
        </div>
        <div class="muted" style="margin: 6px 0">
          操作人：{{ log.operator_name || '系统' }}（{{ roleLabel(log.operator_role) }}）
        </div>
        <div v-if="log.changes && Object.keys(log.changes).length" class="diff-box">
          <template v-for="(ch, key) in log.changes" :key="key">
            <!-- 字段级 diff（含 from/to 结构） -->
            <div v-if="ch && typeof ch === 'object' && 'from' in ch" class="diff-row">
              <code class="diff-key">{{ fieldLabel(key) }}</code>
              <span class="diff-from">{{ display(ch.from) }}</span>
              <span class="diff-arrow">→</span>
              <span class="diff-to">{{ display(ch.to) }}</span>
            </div>
            <!-- 动作类记录（如发布结果、审核意见） -->
            <div v-else class="diff-row diff-row-flat">
              <code class="diff-key">{{ fieldLabel(key) }}</code>
              <span class="diff-to diff-span">{{ display(ch) }}</span>
            </div>
          </template>
        </div>
      </div>
    </div>
    <div v-else class="empty">没有符合条件的操作记录。</div>

    <p class="muted mt-2">共 {{ admin.historyTotal }} 条记录，最多展示最近 300 条。</p>
  </div>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue'
import { useAdminStore } from '@/stores/admin.js'
import { fmtFullTime } from '@/utils/format.js'

const admin = useAdminStore()
const loading = ref(false)
const filters = reactive({ entityType: '', entityId: '' })

const FIELD_LABELS = {
  code: '站码', name: '名称', basin_id: '流域', river_id: '河道', section: '断面位置',
  longitude: '经度', latitude: '纬度', attention_level: '警戒准备水位',
  warning_level: '警戒水位', guarantee_level: '保证水位',
  warning_flow: '警戒流量', design_flow: '设计流量', sort_order: '排序',
  title: '标题', body: '正文', station_id: '关联站点',
  category: '类型', online_at: '上线时间', offline_at: '下线时间',
  status: '状态', published: '发布结果', reviewNote: '审核意见', seed: '种子数据'
}

function fieldLabel(k) {
  return FIELD_LABELS[k] || k
}
function typeLabel(t) {
  return { station: '站点', content: '文案/问答', announcement: '公告', system: '系统' }[t] || t
}
function roleLabel(r) {
  return { editor: '内容编辑', supervisor: '值班主管' }[r] || r || '—'
}
function actionMeta(a) {
  return {
    create: { label: '新建', cls: 'st-draft' },
    update: { label: '修改', cls: 'st-pending' },
    submit: { label: '提交审核', cls: 'st-pending' },
    approve: { label: '确认发布', cls: 'st-published' },
    reject: { label: '驳回', cls: 'st-rejected' },
    delete: { label: '删除', cls: 'st-rejected' }
  }[a] || { label: a, cls: 'st-draft' }
}
function display(v) {
  if (v == null || v === '') return '空'
  if (typeof v === 'boolean') return v ? '是' : '否'
  if (Array.isArray(v) || typeof v === 'object') return JSON.stringify(v)
  // 时间字段（毫秒值且像时间戳）本地化
  if (typeof v === 'number' && v > 1e12) return fmtFullTime(v)
  return String(v)
}

async function reload() {
  loading.value = true
  try {
    await admin.fetchHistory({ entityType: filters.entityType, entityId: filters.entityId })
  } catch (e) {
    admin.setError(e)
  } finally {
    loading.value = false
  }
}

onMounted(reload)
</script>

<style scoped>
.filters {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  align-items: flex-end;
}
.timeline {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.diff-box {
  margin-top: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}
.diff-row {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr) 24px minmax(0, 1fr);
  gap: 8px;
  align-items: baseline;
  padding: 7px 10px;
  font-size: 13px;
  border-bottom: 1px solid var(--border);
}
.diff-row:last-child { border-bottom: none; }
.diff-key {
  font-weight: 700;
  color: var(--text-2);
}
.diff-from {
  color: var(--level-warning-on-soft);
  background: var(--level-warning-soft);
  border-radius: 6px;
  padding: 2px 8px;
  word-break: break-all;
}
.diff-arrow {
  color: var(--text-3);
  text-align: center;
}
.diff-to {
  color: var(--level-normal-on-soft);
  background: var(--level-normal-soft);
  border-radius: 6px;
  padding: 2px 8px;
  word-break: break-all;
}
.diff-row-flat {
  grid-template-columns: 110px minmax(0, 1fr);
}
.diff-span {
  grid-column: 2;
}
@media (max-width: 720px) {
  .diff-row { grid-template-columns: 1fr; gap: 2px; }
  .diff-arrow { text-align: left; }
  .diff-span { grid-column: 1; }
}
</style>
