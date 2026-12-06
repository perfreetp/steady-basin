<template>
  <div>
    <div class="flex-between mb-2">
      <div>
        <h2 style="margin: 0">站点基础信息与警戒阈值</h2>
        <p class="muted" style="margin: 4px 0 0">
          保存后为草稿，需在「发布确认」中经值班主管确认后公众端才会更新
        </p>
      </div>
      <button class="btn btn-primary" @click="startCreate">＋ 新建站点</button>
    </div>

    <div v-if="admin.error" class="error-box">{{ admin.error }}</div>

    <div class="table-wrap mb-2">
      <table class="data">
        <thead>
          <tr>
            <th>站点</th>
            <th>流域 / 河道</th>
            <th>准备水位</th>
            <th>警戒水位</th>
            <th>保证水位</th>
            <th>当前水位</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in admin.stations" :key="s.id">
            <td>
              <b>{{ s.name }}</b>
              <div class="muted">{{ s.code }} · {{ s.section }}</div>
            </td>
            <td>{{ s.basin_name }}<br /><span class="muted">{{ s.river_name }}</span></td>
            <td>{{ fmtNumber(s.attention_level) }}</td>
            <td>{{ fmtNumber(s.warning_level) }}</td>
            <td>{{ fmtNumber(s.guarantee_level) }}</td>
            <td>
              <span :style="s.latest ? { color: levelColor(s), fontWeight: 700 } : null">
                {{ s.latest ? fmtNumber(s.latest.water_level) : '—' }}
              </span>
            </td>
            <td><span :class="['badge', admin.statusMeta(s.status).cls]">{{ admin.statusMeta(s.status).label }}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn btn-sm" :disabled="s.status === 'pending_review'" @click="startEdit(s)">编辑</button>
                <button class="btn btn-sm btn-danger" :disabled="s.status === 'pending_review'" @click="remove(s)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 编辑表单 -->
    <div v-if="showForm" class="panel">
      <h3>{{ form.id ? '编辑站点' : '新建站点' }}</h3>
      <div class="form-grid">
        <div class="field">
          <label>站码 *</label>
          <input v-model="form.code" class="input" placeholder="如 CJ-GY-05" />
        </div>
        <div class="field">
          <label>站名 *</label>
          <input v-model="form.name" class="input" placeholder="如 观音寺水文站" />
        </div>
        <div class="field">
          <label>流域 *</label>
          <select v-model.number="form.basin_id" class="select" @change="onBasinChange">
            <option v-for="b in admin.basins" :key="b.id" :value="b.id">{{ b.name }}</option>
          </select>
        </div>
        <div class="field">
          <label>河道 *</label>
          <select v-model.number="form.river_id" class="select">
            <option v-for="r in riversOfBasin" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </div>
        <div class="field">
          <label>断面 / 位置</label>
          <input v-model="form.section" class="input" />
        </div>
        <div class="field">
          <label>排序号</label>
          <input v-model.number="form.sort_order" type="number" class="input" />
        </div>
        <div class="field">
          <label>警戒准备水位（米）</label>
          <input v-model.number="form.attention_level" type="number" step="0.01" class="input" />
        </div>
        <div class="field">
          <label>警戒水位（米）</label>
          <input v-model.number="form.warning_level" type="number" step="0.01" class="input" />
        </div>
        <div class="field">
          <label>保证水位（米）</label>
          <input v-model.number="form.guarantee_level" type="number" step="0.01" class="input" />
        </div>
        <div class="field">
          <label>警戒流量（m³/s）</label>
          <input v-model.number="form.warning_flow" type="number" class="input" />
        </div>
        <div class="field">
          <label>设计流量（m³/s）</label>
          <input v-model.number="form.design_flow" type="number" class="input" />
        </div>
        <div class="field">
          <label>经度 / 纬度</label>
          <div style="display: flex; gap: 8px">
            <input v-model.number="form.longitude" type="number" step="0.0001" class="input" placeholder="经度" />
            <input v-model.number="form.latitude" type="number" step="0.0001" class="input" placeholder="纬度" />
          </div>
        </div>
      </div>

      <div v-if="thresholdHint" class="error-box" style="background: var(--level-attention-soft); color: var(--level-attention-on-soft)">
        {{ thresholdHint }}
      </div>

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
import { fmtNumber } from '@/utils/format.js'

const admin = useAdminStore()
const preview = usePreviewStore()

const emptyForm = () => ({
  id: null, code: '', name: '', basin_id: admin.basins[0]?.id || null, river_id: null,
  section: '', longitude: null, latitude: null,
  attention_level: null, warning_level: null, guarantee_level: null,
  warning_flow: null, design_flow: null, sort_order: admin.stations.length + 1
})

const showForm = ref(false)
const form = ref(emptyForm())

const riversOfBasin = computed(() => admin.rivers.filter((r) => r.basin_id === form.value.basin_id))

const thresholdHint = computed(() => {
  const f = form.value
  if (f.attention_level != null && f.warning_level != null && f.attention_level > f.warning_level) {
    return '提示：警戒准备水位通常应低于警戒水位，请核对。'
  }
  if (f.warning_level != null && f.guarantee_level != null && f.warning_level > f.guarantee_level) {
    return '提示：警戒水位通常应低于保证水位，请核对。'
  }
  return ''
})

// 表单任何变化都实时同步到右侧预览（深度 watch）
watch(form, (val) => preview.setDraft('station', { ...val }), { deep: true })

function onBasinChange() {
  const first = riversOfBasin.value[0]
  form.value.river_id = first?.id ?? null
}

function startCreate() {
  form.value = emptyForm()
  showForm.value = true
  preview.setDraft('station', { ...form.value })
}

function startEdit(s) {
  form.value = { ...s }
  showForm.value = true
  preview.setDraft('station', { ...s })
}

function cancel() {
  showForm.value = false
  preview.reset()
}

async function save() {
  try {
    await admin.saveStation({ ...form.value }, form.value.id)
    showForm.value = false
    preview.reset()
  } catch (e) {
    admin.setError(e)
  }
}

async function remove(s) {
  if (!window.confirm(`确认删除站点「${s.name}」？该操作不可恢复。`)) return
  try {
    await admin.deleteStation(s.id)
  } catch (e) {
    admin.setError(e)
  }
}

function levelColor(s) {
  const lv = s.latest?.water_level
  if (lv == null) return ''
  if (lv >= s.guarantee_level) return 'var(--level-guarantee-color)'
  if (lv >= s.warning_level) return 'var(--level-warning-color)'
  if (lv >= s.attention_level) return 'var(--level-attention-color)'
  return 'var(--level-normal-color)'
}

onMounted(() => {
  admin.fetchStations().catch((e) => admin.setError(e))
})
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
