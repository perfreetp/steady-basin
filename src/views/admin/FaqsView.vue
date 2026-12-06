<template>
  <div>
    <div class="flex-between mb-2">
      <div>
        <h2 style="margin: 0">常见问答</h2>
        <p class="muted" style="margin: 4px 0 0">用大白话解释水文名词与防汛常识</p>
      </div>
      <button class="btn btn-primary" @click="startCreate">＋ 新建问答</button>
    </div>

    <div class="table-wrap mb-2">
      <table class="data">
        <thead>
          <tr>
            <th>问题</th>
            <th>解答摘要</th>
            <th>排序</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in admin.contents" :key="c.id">
            <td style="min-width: 200px"><b>{{ c.title }}</b></td>
            <td class="muted two-line">{{ c.body }}</td>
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
      <h3>{{ form.id ? '编辑问答' : '新建问答' }}</h3>
      <div class="field">
        <label>问题 *</label>
        <input v-model="form.title" class="input" placeholder="如：什么是警戒水位？" />
      </div>
      <div class="field">
        <label>解答 *</label>
        <textarea v-model="form.body" class="textarea" rows="4"></textarea>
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

const emptyForm = () => ({ id: null, title: '', body: '', sort_order: admin.contents.length + 1 })
const showForm = ref(false)
const form = ref(emptyForm())

watch(form, (val) => preview.setDraft('faq', { ...val }), { deep: true })

function startCreate() {
  form.value = emptyForm()
  showForm.value = true
  preview.setDraft('faq', { ...form.value })
}
function startEdit(c) {
  form.value = { ...c }
  showForm.value = true
  preview.setDraft('faq', { ...c })
}
function cancel() {
  showForm.value = false
  preview.reset()
}
async function save() {
  if (!form.value.title || !form.value.body) return admin.setError(new Error('问题和解答为必填项'))
  try {
    await admin.saveContent('faq', { ...form.value }, form.value.id)
    showForm.value = false
    preview.reset()
  } catch (e) {
    admin.setError(e)
  }
}
async function remove(c) {
  if (!window.confirm(`确认删除问答「${c.title}」？`)) return
  try {
    await admin.deleteContent('faq', c.id)
  } catch (e) {
    admin.setError(e)
  }
}

onMounted(() => admin.fetchContents('faq').catch((e) => admin.setError(e)))
</script>

<style scoped>
.two-line {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 380px;
}
</style>
