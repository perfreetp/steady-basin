<template>
  <div>
    <AppHeader :title="`${media.name}处置卡`" />

    <div class="page page-mobile">
      <!-- 草稿恢复提示 -->
      <div v-if="draftRestored" class="card restore-tip">
        已恢复 {{ formatTime(form.updatedAt) }} 保存的草稿（完成 {{ ratio }}%），
        <button type="button" @click="discardDraft">清除重填</button>
      </div>

      <!-- 基础信息 -->
      <section class="card">
        <h2 class="card-title">基础信息</h2>
        <label class="field-label">事故地点 / 路段</label>
        <input
          v-model="form.location"
          class="input"
          placeholder="如：京沪高速 K872 应急车道"
        />
        <div style="height: 12px"></div>
        <label class="field-label">处置人姓名 <span style="color: var(--color-primary)">*</span></label>
        <input
          v-model="form.responderName"
          class="input"
          placeholder="请输入现场处置人姓名"
        />
        <p v-if="errors.responderName" class="field-hint err">{{ errors.responderName }}</p>
      </section>

      <!-- 动态检查项 -->
      <section>
        <h2 class="section-title">
          处置检查项（{{ visibleFields.length }} 项）
          <span class="field-hint">每项须确认「已做 / 未做」，可附一张现场照片</span>
        </h2>

        <CheckItemCard
          v-for="(field, idx) in visibleFields"
          :key="field.key"
          :field="field"
          :item="form.items[field.key]"
          :index="idx"
          :error="errors[field.key]"
          @update="onItemUpdate"
        />
      </section>

      <!-- 手写签名 -->
      <section class="card">
        <h2 class="card-title">处置人签名 <span style="color: var(--color-primary)">*</span></h2>
        <SignaturePad v-model="form.signature" :error="Boolean(errors.signature)" />
        <p v-if="errors.signature" class="field-hint err">{{ errors.signature }}</p>
      </section>

      <!-- 提交栏 -->
      <div class="submit-bar">
        <div class="submit-meta">
          <div>完成度 <b>{{ ratio }}%</b></div>
          <div class="field-hint">草稿自动保存 · {{ saveHint }}</div>
        </div>
        <button class="btn btn-primary btn-lg" :disabled="submitting" @click="onSubmit">
          {{ submitting ? '提交中…' : network.isOnline ? '签名提交' : '离线提交（入待同步）' }}
        </button>
      </div>
    </div>

    <QueueBanner lifted />
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import AppHeader from '../../components/AppHeader.vue'
import CheckItemCard from '../../components/CheckItemCard.vue'
import SignaturePad from '../../components/SignaturePad.vue'
import QueueBanner from '../../components/QueueBanner.vue'
import {
  MEDIA_TYPES,
  getVisibleFields,
  mediaName,
} from '../../config/cardConfig.js'
import { validateCard, completionRatio } from '../../config/validation.js'
import { useDraftStore } from '../../stores/draft.js'
import { useRecordStore } from '../../stores/record.js'
import { useNetworkStore } from '../../stores/network.js'
import { useToastStore } from '../../stores/toast.js'
import { formatTime } from '../../utils/format.js'

const route = useRoute()
const router = useRouter()
const draftStore = useDraftStore()
const recordStore = useRecordStore()
const network = useNetworkStore()
const toast = useToastStore()

const mediaType = route.params.mediaType
const media = MEDIA_TYPES.find((m) => m.code === mediaType)

if (!media) {
  toast.error('未知介质类型')
  router.replace('/m')
}

const visibleFields = computed(() => getVisibleFields(mediaType))

function emptyForm() {
  const items = {}
  getVisibleFields(mediaType).forEach((f) => {
    items[f.key] = f.type === 'check' ? { done: undefined, photo: null } : { protectionLevel: '' }
  })
  return {
    mediaType,
    location: '',
    responderName: '',
    items,
    signature: null,
    updatedAt: null,
  }
}

const form = reactive(emptyForm())
const errors = reactive({})
const submitting = ref(false)
const draftRestored = ref(false)
const lastSaved = ref(null)

onMounted(() => {
  const draft = draftStore.load(mediaType)
  if (draft) {
    Object.assign(form, JSON.parse(JSON.stringify(draft)))
    // 介质配置可能新增字段，补齐缺失项
    visibleFields.value.forEach((f) => {
      if (!form.items[f.key]) {
        form.items[f.key] =
          f.type === 'check' ? { done: undefined, photo: null } : { protectionLevel: '' }
      }
    })
    draftRestored.value = true
    lastSaved.value = draft.updatedAt
  }
})

/* ---------- 草稿自动保存（防抖 + 离开前保存） ---------- */
let timer = null
function scheduleSave() {
  clearTimeout(timer)
  timer = setTimeout(saveDraft, 600)
}

function saveDraft() {
  form.updatedAt = new Date().toISOString()
  draftStore.save(mediaType, form)
  lastSaved.value = form.updatedAt
}

const saveHint = computed(() =>
  lastSaved.value ? `已保存 ${formatTime(lastSaved.value).slice(11)}` : '尚未保存',
)

watch(
  form,
  () => {
    scheduleSave()
  },
  { deep: true },
)

onBeforeUnmount(() => {
  clearTimeout(timer)
  saveDraft()
})

onBeforeRouteLeave(() => {
  clearTimeout(timer)
  saveDraft()
})

function discardDraft() {
  if (!window.confirm('确认清除当前草稿并重新填写？')) return
  Object.assign(form, emptyForm())
  draftStore.clear(mediaType)
  draftRestored.value = false
  lastSaved.value = null
  Object.keys(errors).forEach((k) => delete errors[k])
}

/* ---------- 检查项更新 ---------- */
function onItemUpdate({ key, patch }) {
  form.items[key] = { ...form.items[key], ...patch }
  if (errors[key]) delete errors[key]
}

const ratio = computed(() => completionRatio(form))

/* ---------- 提交 ---------- */
async function onSubmit() {
  clearTimeout(timer)
  saveDraft()
  const result = validateCard(form)
  Object.keys(errors).forEach((k) => delete errors[k])
  if (!result.valid) {
    Object.assign(errors, result.errors)
    toast.error('还有检查项未完成，请按提示补全')
    const firstKey = Object.keys(result.errors)[0]
    const el = document.querySelector(`[data-field="${firstKey}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }

  submitting.value = true
  try {
    const res = await recordStore.submit({
      mediaType: form.mediaType,
      location: form.location,
      responderName: form.responderName,
      items: form.items,
      signature: form.signature,
    })
    draftStore.clear(mediaType)
    if (res.queued) {
      toast.success('已保存到待同步队列，网络恢复后自动补传')
    } else {
      toast.success('处置记录已提交，等待调度二级确认')
    }
    router.replace(`/m/records/${res.record.id}`)
  } catch (err) {
    toast.error(err.message || '提交失败，请重试')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.section-title {
  font-size: 15px;
  margin: 4px 2px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.restore-tip {
  background: var(--color-info-soft);
  border-color: rgba(37, 99, 235, 0.3);
  font-size: 13.5px;
  color: var(--color-info);
}
.restore-tip button {
  border: none;
  background: none;
  color: var(--color-info);
  font-weight: 700;
  text-decoration: underline;
  padding: 0;
}
.err {
  color: var(--color-primary) !important;
  margin-top: 6px;
}
.submit-bar {
  position: fixed;
  left: 50%;
  transform: translateX(-50%);
  bottom: 0;
  width: 100%;
  max-width: var(--max-width-mobile);
  background: #fff;
  border-top: 1px solid var(--color-border);
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom, 0px));
  display: flex;
  align-items: center;
  gap: 12px;
  z-index: 40;
  box-shadow: 0 -2px 10px rgba(16, 24, 40, 0.06);
}
.submit-meta {
  flex: 1;
  font-size: 13px;
}
.submit-meta b {
  color: var(--color-primary);
}
.submit-bar .btn {
  flex: none;
}
</style>
