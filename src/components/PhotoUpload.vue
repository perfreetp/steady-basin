<template>
  <div class="photo-box">
    <div v-if="modelValue" class="photo-thumb">
      <img :src="modelValue" alt="现场照片" />
      <button
        type="button"
        class="remove-photo"
        aria-label="移除照片"
        @click="$emit('update:modelValue', null)"
      >
        ✕
      </button>
    </div>
    <label v-else class="photo-add">
      <input
        ref="inputRef"
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        @change="onPick"
      />
      <span class="plus">＋</span>
      <span>附现场照片</span>
    </label>
    <div v-if="error" class="field-hint" style="color: var(--color-primary)">
      {{ error }}
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { fileToCompressedDataUrl } from '../utils/format.js'
import { useToastStore } from '../stores/toast.js'

const props = defineProps({
  modelValue: { type: String, default: null },
})
const emit = defineEmits(['update:modelValue'])

const inputRef = ref(null)
const error = ref('')
const toast = useToastStore()

async function onPick(e) {
  const file = e.target.files?.[0]
  if (!file) return
  error.value = ''
  try {
    const dataUrl = await fileToCompressedDataUrl(file)
    emit('update:modelValue', dataUrl)
  } catch (err) {
    error.value = '照片处理失败，请更换照片重试'
    toast.error('照片处理失败')
  } finally {
    e.target.value = ''
  }
}
</script>
