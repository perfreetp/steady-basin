<template>
  <div>
    <div class="signature-wrap" :style="{ borderColor: error ? 'var(--color-primary)' : undefined }">
      <canvas
        ref="canvasRef"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointerleave="end"
        @pointercancel="end"
      ></canvas>
    </div>
    <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px">
      <span class="field-hint">请在上方区域手写签名（处置人本人）</span>
      <button type="button" class="btn btn-ghost" style="padding: 4px 10px; font-size: 13px" @click="clear">
        清除重签
      </button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: null },
  error: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue', 'signed'])

const canvasRef = ref(null)
let ctx = null
let drawing = false
let hasInk = false
let last = null

function resizeCanvas() {
  const canvas = canvasRef.value
  if (!canvas) return
  // 按设备像素比初始化，保证签名清晰
  const ratio = window.devicePixelRatio || 1
  const rect = canvas.getBoundingClientRect()
  canvas.width = rect.width * ratio
  canvas.height = rect.height * ratio
  ctx = canvas.getContext('2d')
  ctx.scale(ratio, ratio)
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#1f2733'
}

onMounted(() => {
  resizeCanvas()
  // 回填已有签名（草稿恢复）
  if (props.modelValue) loadImage(props.modelValue)
  window.addEventListener('resize', onResize)
})

function onResize() {
  const data = hasInk ? canvasRef.value.toDataURL('image/png') : null
  resizeCanvas()
  if (data) loadImage(data)
}

function loadImage(src) {
  const img = new Image()
  img.onload = () => {
    const canvas = canvasRef.value
    const rect = canvas.getBoundingClientRect()
    ctx.drawImage(img, 0, 0, rect.width, rect.height)
    hasInk = true
  }
  img.src = src
}

function point(e) {
  const rect = canvasRef.value.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function start(e) {
  e.preventDefault()
  canvasRef.value.setPointerCapture?.(e.pointerId)
  drawing = true
  last = point(e)
}

function move(e) {
  if (!drawing) return
  e.preventDefault()
  const p = point(e)
  ctx.beginPath()
  ctx.moveTo(last.x, last.y)
  ctx.lineTo(p.x, p.y)
  ctx.stroke()
  last = p
  hasInk = true
}

function end() {
  if (!drawing) return
  drawing = false
  if (hasInk) {
    const data = canvasRef.value.toDataURL('image/png')
    emit('update:modelValue', data)
    emit('signed', data)
  }
}

function clear() {
  const canvas = canvasRef.value
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  hasInk = false
  emit('update:modelValue', null)
}

defineExpose({ clear })

watch(
  () => props.modelValue,
  (v) => {
    if (!v && hasInk) clear()
  },
)
</script>
