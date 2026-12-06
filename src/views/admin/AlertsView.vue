<template>
  <div>
    <div class="flex-between mb-2">
      <div>
        <h2 style="margin: 0">告警提示文案</h2>
        <p class="muted" style="margin: 4px 0 0">面向公众的通俗提示，可关联具体水文站</p>
      </div>
      <button class="btn btn-primary" @click="startCreate">＋ 新建提示</button>
    </div>

    <div class="table-wrap mb-2">
      <table class="data">
        <thead>
          <tr>
            <th>标题</th>
            <th>关联站点</th>
            <th>排序</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in admin.contents" :key="c.id">
            <td style="min-width: 220px">
              <b>{{ c.title }}</b>
              <div class="muted two-line">{{ c.body }}</div>
            </td>
            <td>{{ c.station_name || '通用' }}</td>
            <td>{{ c.sort_order }}</td>
            <td><span :class="['badge', admin.statusMeta(c.status).cls]">{{ admin.statusMeta(c.status).label }}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-sm" :disabled="c.status === 'pending_review'" @click="startEdit(c)">编辑</button>
                <button class="btn btn-sm btn-danger" :disabled="c.status === 'pending_review'" @click="remove(c)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showForm" class="panel">
      <h3>{{ form.id ? '编辑提示' : '新建提示' }}</h3>
      <div class="field">
        <label>标题 *</label>
        <input v-model="form.title" class="input" placeholder="一句话说明发生了什么、该怎么做" />
      </div>
      <div class="field">
        <label>关联站点</label>
        <select v-model.number="form.station_id" class="select">
          <option :value="null">通用提示（不关联具体站点）</option>
          <option v-for="s in admin.stations" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </div>
      <div class="field">
        <label>正文 *（请用公众看得懂的表达，避免专业术语）</label>
        <textarea v-model="form.body" class="textarea" rows="4" placeholder="说明当前水情、危险区域和避险做法"></textarea>
      </div>
      <div class="field" style="max-width: 160px">
        <label>排序号</label>
        <input v-model.number="form.sort_order" type="number" class="input" />
      </div>
      <div class="row-actions">
        <button class="btn btn-primary" @click="save">保存草稿</button>
        <button class="btn" @click="cancel">取消</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'
import { useAdminStore } from '@/stores/admin.js'
import { usePreviewStore } from '@/stores/preview.js'

const admin = useAdminStore()
const preview = usePreviewStore()

const emptyForm = () => ({ id: null, title: '', body: '', station_id: null, sort_order: admin.contents.length + 1 })
const showForm = ref(false)
const form = ref(emptyForm())

watch(form, (val) => preview.setDraft('alert', { ...val }), { deep: true })

function startCreate() {
  form.value = emptyForm()
  showForm.value = true
  preview.setDraft('alert', { ...form.value })
}
function startEdit(c) {
  form.value = { ...c }
  showForm.value = true
  preview.setDraft('alert', { ...c })
}
function cancel() {
  showForm.value = false
  preview.reset()
}
async function save() {
  if (!form.value.title || !form.value.body) return admin.setError(new Error('标题和正文为必填项'))
  try {
    await admin.saveContent('alert', { ...form.value }, form.value.id)
    showForm.value = false
    preview.reset()
  } catch (e) {
    admin.setError(e)
  }
}
async function remove(c) {
  if (!window.confirm(`确认删除提示「${c.title}」？`)) return
  try {
    await admin.deleteContent('alert', c.id)
  } catch (e) {
    admin.setError(e)
  }
}

onMounted(() => {
  admin.fetchStations().catch(() => {})
  admin.fetchContents('alert').catch((e) => admin.setError(e))
})
</script>

<style scoped>
.two-line {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 360px;
}
</style>
