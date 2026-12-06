<template>
  <div>
    <h2>发布确认</h2>
    <p class="lead">
      所有内容必须由另一位值班主管确认后才能发布；发布后公众端立即看到新内容。
    </p>

    <!-- 值班主管视角：待确认批次 -->
    <section v-if="auth.isSupervisor" class="mb-2">
      <h3>待确认批次（{{ admin.pendingBatches.length }}）</h3>
      <div v-if="!admin.pendingBatches.length" class="panel empty">当前没有等待确认的发布批次。</div>
      <div v-for="b in admin.pendingBatches" :key="b.id" class="panel mb-2">
        <div class="flex-between">
          <div>
            <b>批次 #{{ b.id }}</b>
            <span class="muted"> · 提交人 {{ b.submitter_name }} · {{ fmtFullTime(b.created_at) }}</span>
            <div v-if="b.summary" class="muted">提交说明：{{ b.summary }}</div>
          </div>
          <span class="badge st-pending">待确认</span>
        </div>
        <ul class="batch-items">
          <li v-for="it in b.items" :key="it.id">
            <span class="badge st-draft">{{ typeLabel(it.entity_type) }}</span>
            {{ it.snapshot.name || it.snapshot.title }}
          </li>
        </ul>
        <div class="field">
          <label>审核意见（驳回时必填）</label>
          <input v-model="notes[b.id]" class="input" placeholder="可填写确认意见或驳回原因" />
        </div>
        <div class="row-actions">
          <button class="btn btn-primary" @click="approve(b)">确认发布</button>
          <button class="btn btn-danger" @click="reject(b)">驳回修改</button>
        </div>
      </div>

      <h3>已处理批次</h3>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>批次</th><th>提交人</th><th>结果</th><th>审核人</th><th>意见</th><th>时间</th></tr>
          </thead>
          <tbody>
            <tr v-for="b in processedBatches" :key="b.id">
              <td>#{{ b.id }}</td>
              <td>{{ b.submitter_name }}</td>
              <td>
                <span :class="['badge', b.status === 'approved' ? 'st-published' : 'st-rejected']">
                  {{ b.status === 'approved' ? '已发布' : '已驳回' }}
                </span>
              </td>
              <td>{{ b.reviewer_name }}</td>
              <td class="muted">{{ b.review_note || '—' }}</td>
              <td>{{ fmtFullTime(b.reviewed_at) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 编辑视角：勾选草稿提交 -->
    <section v-else>
      <h3>待发布内容</h3>
      <p class="muted">勾选本次要发布的草稿 / 被驳回修改项，一次性提交给值班主管确认。</p>

      <div class="panel mb-2">
        <h4>站点（草稿 / 驳回）</h4>
        <label v-for="s in selectableStations" :key="s.id" class="checkline">
          <input type="checkbox" :value="s.id" v-model="selection.station" />
          <span>{{ s.name }}（{{ s.code }}）</span>
          <span :class="['badge', admin.statusMeta(s.status).cls]" style="margin-left: auto">{{ admin.statusMeta(s.status).label }}</span>
        </label>
        <div v-if="!selectableStations.length" class="muted">没有待发布的站点。</div>

        <h4 style="margin-top: 14px">告警文案与问答</h4>
        <label v-for="c in selectableContents" :key="c.id" class="checkline">
          <input type="checkbox" :value="c.id" v-model="selection.content" />
          <span>[{{ typeLabel(c.type) }}] {{ c.title }}</span>
          <span :class="['badge', admin.statusMeta(c.status).cls]" style="margin-left: auto">{{ admin.statusMeta(c.status).label }}</span>
        </label>
        <div v-if="!selectableContents.length" class="muted">没有待发布的文案。</div>

        <h4 style="margin-top: 14px">公告 / 汛期提示</h4>
        <label v-for="a in selectableAnnouncements" :key="a.id" class="checkline">
          <input type="checkbox" :value="a.id" v-model="selection.announcement" />
          <span>{{ a.title }}</span>
          <span :class="['badge', admin.statusMeta(a.status).cls]" style="margin-left: auto">{{ admin.statusMeta(a.status).label }}</span>
        </label>
        <div v-if="!selectableAnnouncements.length" class="muted">没有待发布的公告。</div>
      </div>

      <div class="field">
        <label>提交说明（可选）</label>
        <input v-model="summary" class="input" placeholder="向值班主管说明本次修改要点" />
      </div>
      <button class="btn btn-primary" :disabled="!totalSelected" @click="submit">
        提交发布确认（{{ totalSelected }} 项）
      </button>

      <h3 class="mt-2">我提交的批次</h3>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr><th>批次</th><th>内容数</th><th>状态</th><th>审核人</th><th>意见</th><th>提交时间</th></tr>
          </thead>
          <tbody>
            <tr v-for="b in admin.batches" :key="b.id">
              <td>#{{ b.id }}</td>
              <td>{{ b.items.length }}</td>
              <td><span :class="['badge', batchMeta(b.status).cls]">{{ batchMeta(b.status).label }}</span></td>
              <td>{{ b.reviewer_name || '—' }}</td>
              <td class="muted">{{ b.review_note || '—' }}</td>
              <td>{{ fmtFullTime(b.created_at) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup>
import { reactive, ref, computed, onMounted } from 'vue'
import { useAdminStore } from '@/stores/admin.js'
import { useAuthStore } from '@/stores/auth.js'
import { fmtFullTime } from '@/utils/format.js'

const admin = useAdminStore()
const auth = useAuthStore()

const selection = reactive({ station: [], content: [], announcement: [] })
const summary = ref('')
const notes = reactive({})

const selectableStations = computed(() => admin.stations.filter((s) => ['draft', 'rejected'].includes(s.status)))
const selectableContents = computed(() => admin.contents.filter((c) => ['draft', 'rejected'].includes(c.status)))
const selectableAnnouncements = computed(() => admin.announcements.filter((a) => ['draft', 'rejected'].includes(a.status)))
const processedBatches = computed(() => admin.batches.filter((b) => b.status !== 'pending_review'))
const totalSelected = computed(() => selection.station.length + selection.content.length + selection.announcement.length)

function typeLabel(t) {
  return { station: '站点', content: '文案', announcement: '公告', alert: '告警', faq: '问答' }[t] || t
}
function batchMeta(status) {
  return {
    pending_review: { label: '待主管确认', cls: 'st-pending' },
    approved: { label: '已发布', cls: 'st-published' },
    rejected: { label: '已驳回', cls: 'st-rejected' }
  }[status]
}

async function submit() {
  const items = [
    ...selection.station.map((id) => ({ entityType: 'station', entityId: id })),
    ...selection.content.map((id) => ({ entityType: 'content', entityId: id })),
    ...selection.announcement.map((id) => ({ entityType: 'announcement', entityId: id }))
  ]
  try {
    await admin.submitBatch(items, summary.value)
    selection.station = []
    selection.content = []
    selection.announcement = []
    summary.value = ''
  } catch (e) {
    admin.setError(e)
  }
}

async function approve(b) {
  try {
    await admin.approveBatch(b.id, notes[b.id] || '')
    notes[b.id] = ''
  } catch (e) {
    admin.setError(e)
  }
}
async function reject(b) {
  if (!notes[b.id]) return admin.setError(new Error('驳回必须填写原因，便于编辑修改'))
  try {
    await admin.rejectBatch(b.id, notes[b.id])
    notes[b.id] = ''
  } catch (e) {
    admin.setError(e)
  }
}

onMounted(async () => {
  try {
    await Promise.all([
      admin.fetchStations(),
      admin.fetchAllContents(),
      admin.fetchAnnouncements(),
      admin.fetchBatches()
    ])
  } catch (e) {
    admin.setError(e)
  }
})
</script>

<style scoped>
.batch-items {
  list-style: none;
  padding: 0;
  margin: 10px 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.batch-items li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
h4 {
  font-size: 14px;
  color: var(--text-2);
}
</style>
