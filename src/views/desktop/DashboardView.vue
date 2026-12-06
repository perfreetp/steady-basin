<template>
  <div class="desktop-shell">
    <header class="desktop-topbar">
      <span class="brand">🛡️ 危化品泄漏应急处置 · 值班调度台</span>
      <span class="net-pill" :class="{ off: network.isOffline }">
        {{ network.isOnline ? '🟢 接口在线（MSW）' : '🔴 离线模拟中' }}
      </span>
      <div class="spacer"></div>
      <button class="top-btn" @click="recordStore.pull()">
        {{ recordStore.pulling ? '同步中…' : '刷新同步' }}
      </button>
      <div class="role-switch">
        <button :class="{ active: role.role === 'dispatcher' }" @click="role.setRole('dispatcher')">
          值班调度
        </button>
        <button :class="{ active: role.role === 'responder' }" @click="role.setRole('responder')">
          现场处置员
        </button>
      </div>
    </header>

    <main class="page-desktop">
      <!-- 统计 -->
      <div class="stat-row">
        <div class="stat-card">
          <div class="s-num">{{ stats.total }}</div>
          <div class="s-label">处置记录总数</div>
        </div>
        <div class="stat-card">
          <div class="s-num" style="color: var(--color-warning)">{{ stats.pending }}</div>
          <div class="s-label">待二级确认</div>
        </div>
        <div class="stat-card">
          <div class="s-num" style="color: var(--color-success)">{{ stats.confirmed }}</div>
          <div class="s-label">已确认</div>
        </div>
        <div class="stat-card">
          <div class="s-num" style="color: var(--color-info)">{{ recordStore.pendingCount }}</div>
          <div class="s-label">现场待同步（手机端队列）</div>
        </div>
      </div>

      <!-- 筛选 -->
      <div class="filter-bar">
        <select v-model="mediaFilter" class="select">
          <option value="">全部介质</option>
          <option v-for="m in MEDIA_TYPES" :key="m.code" :value="m.code">{{ m.name }}</option>
        </select>
        <select v-model="statusFilter" class="select">
          <option value="">全部状态</option>
          <option value="pending">待二级确认</option>
          <option value="confirmed">已确认</option>
          <option value="queued">待同步（本地）</option>
        </select>
        <input v-model="keyword" class="input" placeholder="搜索处置人 / 地点 / 编号" />
      </div>

      <!-- 记录表 -->
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>介质</th>
              <th>处置人</th>
              <th>事故地点</th>
              <th>提交时间</th>
              <th>检查项</th>
              <th>状态</th>
              <th>确认结论</th>
              <th style="width: 150px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="r.id" class="clickable" @click="openDetail(r)">
              <td><b>{{ mediaName(r.mediaType) }}</b></td>
              <td>{{ r.responderName }}</td>
              <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
                {{ r.location || '—' }}
              </td>
              <td style="white-space: nowrap">{{ formatTime(r.submittedAt) }}</td>
              <td>{{ doneCount(r) }}/{{ getVisibleFields(r.mediaType).length }} 已做</td>
              <td><StatusBadge :record="r" /></td>
              <td>
                <template v-if="r.status === 'confirmed'">
                  <span :style="{ color: r.confirmResult === 'pass' ? 'var(--color-success)' : 'var(--color-primary)' }">
                    {{ r.confirmResult === 'pass' ? '通过' : '需整改' }}
                  </span>
                  <span class="field-hint"> · {{ r.dispatcherName }}</span>
                </template>
                <span v-else class="field-hint">—</span>
              </td>
              <td @click.stop>
                <button class="btn btn-outline btn-sm" @click="openDetail(r)">查看</button>
                <button
                  v-if="r.status === 'pending' && r.syncState !== 'queued'"
                  class="btn btn-primary btn-sm"
                  style="margin-left: 6px"
                  @click="openConfirm(r)"
                >
                  二级确认
                </button>
                <span v-else-if="r.syncState === 'queued'" class="field-hint">待现场补传</span>
              </td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="8">
                <div class="empty"><span class="empty-icon">📭</span>没有符合条件的记录</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 分页 -->
      <div class="pager" v-if="filtered.length > pageSize">
        <button class="btn btn-outline btn-sm" :disabled="page === 1" @click="page--">上一页</button>
        <span class="field-hint">第 {{ page }} / {{ totalPages }} 页</span>
        <button class="btn btn-outline btn-sm" :disabled="page === totalPages" @click="page++">下一页</button>
      </div>
    </main>

    <!-- 详情弹窗 -->
    <Teleport to="body">
      <div v-if="detailRecord" class="modal-mask" @click.self="detailRecord = null">
        <div class="modal modal-wide">
          <div class="modal-header">
            <h3>{{ mediaName(detailRecord.mediaType) }}泄漏处置记录</h3>
            <button class="modal-close" @click="detailRecord = null">✕</button>
          </div>
          <div class="modal-body">
            <dl class="desc-grid">
              <dt>记录编号</dt><dd>{{ detailRecord.clientId }}</dd>
              <dt>处置人</dt><dd>{{ detailRecord.responderName }}</dd>
              <dt>事故地点</dt><dd>{{ detailRecord.location || '—' }}</dd>
              <dt>提交时间</dt><dd>{{ formatTime(detailRecord.submittedAt) }}</dd>
              <dt>当前状态</dt><dd><StatusBadge :record="detailRecord" /></dd>
            </dl>

            <h4 class="modal-sub">检查项明细</h4>
            <table class="mini-table">
              <thead>
                <tr><th>检查项</th><th>结果</th><th>防护等级</th><th>现场照片</th></tr>
              </thead>
              <tbody>
                <tr v-for="f in getVisibleFields(detailRecord.mediaType)" :key="f.key">
                  <td><b>{{ f.name }}</b><br /><span class="field-hint">{{ f.guidance }}</span></td>
                  <td v-if="f.type === 'check'">
                    <span
                      class="badge"
                      :class="detailRecord.items[f.key]?.done === true ? 'badge-confirmed' : 'badge-danger'"
                    >
                      {{ detailRecord.items[f.key]?.done === true ? '已做' : '未做' }}
                    </span>
                  </td>
                  <td v-else>—</td>
                  <td v-if="f.type === 'protection'">
                    {{ protectionLabel(detailRecord.items[f.key]?.protectionLevel) }}
                  </td>
                  <td v-else>—</td>
                  <td>
                    <img
                      v-if="detailRecord.items[f.key]?.photo"
                      :src="detailRecord.items[f.key].photo"
                      class="detail-photo"
                      alt="照片"
                    />
                    <span v-else class="field-hint">无</span>
                  </td>
                </tr>
              </tbody>
            </table>

            <template v-if="detailRecord.signature">
              <h4 class="modal-sub">处置人签名</h4>
              <img :src="detailRecord.signature" class="signature-img" alt="签名" />
            </template>

            <h4 class="modal-sub">二级确认</h4>
            <template v-if="detailRecord.status === 'confirmed'">
              <dl class="desc-grid">
                <dt>确认结果</dt>
                <dd>
                  <span
                    class="badge"
                    :class="detailRecord.confirmResult === 'pass' ? 'badge-confirmed' : 'badge-danger'"
                  >
                    {{ detailRecord.confirmResult === 'pass' ? '确认通过' : '需整改' }}
                  </span>
                </dd>
                <dt>值班调度</dt><dd>{{ detailRecord.dispatcherName }}</dd>
                <dt>确认时间</dt><dd>{{ formatTime(detailRecord.confirmedAt) }}</dd>
              </dl>
              <div class="conclusion-box">
                <div class="field-label">回填结论</div>
                <p style="margin: 0; white-space: pre-wrap">{{ detailRecord.conclusionText || '—' }}</p>
              </div>
            </template>
            <div v-else class="field-hint">该记录尚未进行二级确认。</div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-outline" @click="detailRecord = null">关闭</button>
            <button
              v-if="detailRecord.status === 'pending' && detailRecord.syncState !== 'queued'"
              class="btn btn-primary"
              @click="openConfirm(detailRecord)"
            >
              二级确认
            </button>
          </div>
        </div>
      </div>

      <!-- 二级确认弹窗 -->
      <div v-if="confirmTarget" class="modal-mask" @click.self="confirmTarget = null">
        <div class="modal">
          <div class="modal-header">
            <h3>二级确认 · {{ mediaName(confirmTarget.mediaType) }}</h3>
            <button class="modal-close" @click="confirmTarget = null">✕</button>
          </div>
          <div class="modal-body">
            <p class="field-hint" style="margin-top: 0">
              处置人 {{ confirmTarget.responderName }} 于
              {{ formatTime(confirmTarget.submittedAt) }} 提交，请核对检查项后回填结论。
            </p>
            <label class="field-label">值班调度姓名</label>
            <input v-model="confirmForm.dispatcherName" class="input" placeholder="请输入调度姓名" />
            <div style="height: 12px"></div>
            <label class="field-label">确认结果</label>
            <div class="seg-control">
              <button
                type="button"
                :class="{ 'sel-done': confirmForm.confirmResult === 'pass' }"
                @click="confirmForm.confirmResult = 'pass'"
              >
                ✓ 确认通过
              </button>
              <button
                type="button"
                :class="{ 'sel-todo': confirmForm.confirmResult === 'fail' }"
                @click="confirmForm.confirmResult = 'fail'"
              >
                ! 需整改
              </button>
            </div>
            <div style="height: 12px"></div>
            <label class="field-label">回填结论</label>
            <textarea
              v-model="confirmForm.conclusionText"
              class="textarea"
              placeholder="填写处置评价、整改要求或后续监测安排…"
            ></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-outline" @click="confirmTarget = null">取消</button>
            <button class="btn btn-primary" :disabled="submitting" @click="submitConfirm">
              {{ submitting ? '提交中…' : '提交确认' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import StatusBadge from '../../components/StatusBadge.vue'
import { MEDIA_TYPES, getVisibleFields, mediaName, protectionLabel } from '../../config/cardConfig.js'
import { useRecordStore } from '../../stores/record.js'
import { useNetworkStore } from '../../stores/network.js'
import { useRoleStore } from '../../stores/role.js'
import { useToastStore } from '../../stores/toast.js'
import { formatTime } from '../../utils/format.js'

const recordStore = useRecordStore()
const network = useNetworkStore()
const role = useRoleStore()
const toast = useToastStore()

const mediaFilter = ref('')
const statusFilter = ref('')
const keyword = ref('')
const page = ref(1)
const pageSize = 8

const detailRecord = ref(null)
const confirmTarget = ref(null)
const submitting = ref(false)
const confirmForm = reactive({
  dispatcherName: '',
  confirmResult: 'pass',
  conclusionText: '',
})

const stats = computed(() => ({
  total: recordStore.records.length,
  pending: recordStore.records.filter(
    (r) => r.syncState !== 'queued' && r.status === 'pending',
  ).length,
  confirmed: recordStore.records.filter((r) => r.status === 'confirmed').length,
}))

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return recordStore.sortedRecords.filter((r) => {
    if (mediaFilter.value && r.mediaType !== mediaFilter.value) return false
    if (statusFilter.value === 'queued' && r.syncState !== 'queued') return false
    if (statusFilter.value === 'pending' &&
      !(r.syncState !== 'queued' && r.status === 'pending')) return false
    if (statusFilter.value === 'confirmed' && r.status !== 'confirmed') return false
    if (kw) {
      const hay = `${r.responderName} ${r.location} ${r.clientId}`.toLowerCase()
      if (!hay.includes(kw)) return false
    }
    return true
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))
const paged = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize),
)

function doneCount(r) {
  return getVisibleFields(r.mediaType)
    .filter((f) => f.type === 'check')
    .filter((f) => r.items?.[f.key]?.done === true).length
}

function openDetail(r) {
  // 取 store 中最新引用，保证定时同步后弹窗内容更新
  detailRecord.value = recordStore.getById(r.id)
}

function openConfirm(r) {
  if (network.isOffline) {
    toast.error('当前网络不可用，无法提交二级确认')
    return
  }
  confirmTarget.value = recordStore.getById(r.id)
  confirmForm.dispatcherName = ''
  confirmForm.confirmResult = 'pass'
  confirmForm.conclusionText = ''
  detailRecord.value = null
}

async function submitConfirm() {
  if (!confirmForm.dispatcherName.trim()) {
    toast.error('请填写值班调度姓名')
    return
  }
  if (!confirmForm.confirmResult) {
    toast.error('请选择确认结果')
    return
  }
  submitting.value = true
  try {
    await recordStore.confirmRecord(confirmTarget.value.id, {
      confirmResult: confirmForm.confirmResult,
      conclusionText: confirmForm.conclusionText.trim(),
      dispatcherName: confirmForm.dispatcherName.trim(),
    })
    toast.success('二级确认已提交，处置员手机端将同步显示')
    confirmTarget.value = null
  } catch (err) {
    if (err.offline) toast.error('网络不可用，确认未提交，请稍后重试')
    else toast.error(err.message || '确认失败')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.net-pill {
  background: rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
}
.net-pill.off {
  background: rgba(0, 0, 0, 0.28);
}
.top-btn {
  background: rgba(255, 255, 255, 0.16);
  border: none;
  color: #fff;
  border-radius: var(--radius-md);
  padding: 7px 14px;
  font-weight: 600;
  font-size: 13px;
}
.btn-sm {
  padding: 6px 12px;
  font-size: 13px;
}
.modal-wide {
  max-width: 760px;
}
.modal-sub {
  margin: 18px 0 10px;
  font-size: 14.5px;
}
.mini-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.mini-table th,
.mini-table td {
  border-bottom: 1px solid var(--color-border);
  padding: 8px 10px;
  text-align: left;
  vertical-align: top;
}
.mini-table tr:last-child td {
  border-bottom: none;
}
.mini-table th {
  background: #f8f9fb;
  color: var(--color-text-sub);
  font-weight: 600;
  white-space: nowrap;
}
.conclusion-box {
  margin-top: 12px;
  background: #f8f9fb;
  border-radius: var(--radius-md);
  padding: 12px;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 18px;
}
</style>
