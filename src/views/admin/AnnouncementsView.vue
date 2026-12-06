<template>
  <div>
    <div class="flex-between mb-2">
      <div>
        <h2 style="margin: 0">公告栏与汛期特别提示</h2>
        <p class="muted" style="margin: 4px 0 0">
          设定上下线时间，发布后系统按时间自动展示 / 撤下，无需人工值守
        </p>
      </div>
      <button class="btn btn-primary" @click="startCreate">＋ 新建公告</button>
    </div>

    <div class="table-wrap mb-2">
      <table class="data">
        <thead>
          <tr>
            <th>标题</th>
            <th>类型</th>
            <th>上线时间</th>
            <th>下线时间</th>
            <th>当前状态</th>
            <th>审核状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in admin.announcements" :key="a.id">
            <td style="min-width: 200px"><b>{{ a.title }}</b></td>
            <td>
              <span :class="['badge', a.category === 'flood' ? 'lv-warning' : 'st-draft']">
                {{ a.category === 'flood' ? '汛期提示' : '普通公告' }}
              </span>
            </td>
            <td>{{ fmtFullTime(a.online_at) }}</td>
            <td>{{ fmtFullTime(a.offline_at) }}</td>
            <td><span :class="['badge', annLifecycle(a, admin.serverTime).cls]">{{ annLifecycle(a, admin.serverTime).label }}</span></td>
            <td><span :class="['badge', admin.statusMeta(a.status).cls]">{{ admin.statusMeta(a.status).label }}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-sm" :disabled="a.status === 'pending_review'" @click="startEdit(a)">编辑</button>
                <button class="btn btn-sm btn-danger" :disabled="a.status === 'pending_review'" @click="remove(a)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showForm" class="panel">
      <h3>{{ form.id ? '编辑公告' : '新建公告' }}</h3>
      <div class="field">
        <label>标题 *</label>
        <input v-model="form.title" class="input" />
      </div>
      <div class="field">
        <label>正文 *</label>
        <textarea v-model="form.body" class="textarea" rows="4"></textarea>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>类型</label>
          <select v-model="form.category" class="select">
            <option value="normal">普通公告</option>
            <option value="flood">汛期特别提示（公众端醒目展示）</option>
          </select>
        </div>
        <div class="field"></div>
        <div class="field">
          <label>定时上线 *</label>
          <input v-model="onlineLocal" type="datetime-local" class="input" />
        </div>
        <div class="field">
          <label>定时下线 *</label>
          <input v-model="offlineLocal" type="datetime-local" class="input" />
        </div>
      </div>
      <div v-if="timeError" class="error-box">{{ timeError }}</div>
      <div class="row-actions">
        <button class="btn btn-primary" @click="save">保存草稿</button>
        <button class="btn" @click="cancel">取消</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useAdminStore } from '@/stores/admin.js'
import { usePreviewStore } from '@/stores/preview.js'
import { fmtFullTime, toDatetimeLocal, fromDatetimeLocal, annLifecycle } from '@/utils/format.js'

const admin = useAdminStore()
const preview = usePreviewStore()

const showForm = ref(false)
const form = ref({ id: null, title: '', body: '', category: 'normal', online_at: null, offline_at: null })
const onlineLocal = ref('')
const offlineLocal = ref('')

const timeError = computed(() => {
  if (form.value.online_at != null && form.value.offline_at != null && form.value.offline_at <= form.value.online_at) {
    return '下线时间必须晚于上线时间'
  }
  return ''
})

// 时间控件 <-> epoch 互转；并把草稿（含 epoch）推给预览
watch(onlineLocal, (v) => (form.value.online_at = fromDatetimeLocal(v)))
watch(offlineLocal, (v) => (form.value.offline_at = fromDatetimeLocal(v)))
watch(form, (val) => preview.setDraft('announcement', { ...val }), { deep: true })

function startCreate() {
  const t = Date.now()
  form.value = { id: null, title: '', body: '', category: 'normal', online_at: t, offline_at: t + 7 * 86400000 }
  onlineLocal.value = toDatetimeLocal(form.value.online_at)
  offlineLocal.value = toDatetimeLocal(form.value.offline_at)
  showForm.value = true
  preview.setDraft('announcement', { ...form.value })
}
function startEdit(a) {
  form.value = { ...a }
  onlineLocal.value = toDatetimeLocal(a.online_at)
  offlineLocal.value = toDatetimeLocal(a.offline_at)
  showForm.value = true
  preview.setDraft('announcement', { ...a })
}
function cancel() {
  showForm.value = false
  preview.reset()
}
async function save() {
  if (timeError.value) return
  if (!form.value.title || !form.value.body) return admin.setError(new Error('标题和正文为必填项'))
  try {
    await admin.saveAnnouncement({ ...form.value }, form.value.id)
    showForm.value = false
    preview.reset()
  } catch (e) {
    admin.setError(e)
  }
}
async function remove(a) {
  if (!window.confirm(`确认删除公告「${a.title}」？`)) return
  try {
    await admin.deleteAnnouncement(a.id)
  } catch (e) {
    admin.setError(e)
  }
}

onMounted(() => admin.fetchAnnouncements().catch((e) => admin.setError(e)))
</script>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
@media (max-width: 720px) {
  .form-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
