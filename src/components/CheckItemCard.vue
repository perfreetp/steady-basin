<template>
  <div class="card check-item" :class="{ done: isDone }" :data-field="field.key">
    <div class="check-item-head">
      <span class="idx">{{ index + 1 }}</span>
      <span class="name">{{ field.name }}</span>
      <span v-if="isDone" class="badge badge-confirmed">已完成</span>
    </div>
    <p class="field-hint" style="margin: 0 0 10px">{{ field.guidance }}</p>

    <!-- 二态检查项：已做 / 未做 -->
    <div v-if="field.type === 'check'" class="seg-control">
      <button
        type="button"
        :class="{ 'sel-done': item?.done === true }"
        @click="setDone(true)"
      >
        ✓ 已做
      </button>
      <button
        type="button"
        :class="{ 'sel-todo': item?.done === false }"
        @click="setDone(false)"
      >
        ! 未做
      </button>
    </div>

    <!-- 防护等级选择 -->
    <div v-else-if="field.type === 'protection'">
      <select
        class="select"
        :value="item?.protectionLevel ?? ''"
        @change="onProtectionChange"
      >
        <option value="" disabled>请选择防护等级</option>
        <option v-for="p in PROTECTION_LEVELS" :key="p.value" :value="p.value">
          {{ p.label }}
        </option>
      </select>
      <p v-if="error" class="field-hint" style="color: var(--color-primary); margin-top: 6px">
        {{ error }}
      </p>
    </div>

    <!-- 每个检查项允许附一张现场照片 -->
    <PhotoUpload
      v-if="field.type === 'check'"
      :model-value="item?.photo ?? null"
      @update:model-value="setPhoto"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PhotoUpload from './PhotoUpload.vue'
import { PROTECTION_LEVELS } from '../config/cardConfig.js'

const props = defineProps({
  field: { type: Object, required: true },
  item: { type: Object, default: null },
  index: { type: Number, default: 0 },
  error: { type: String, default: '' },
})
const emit = defineEmits(['update'])

const isDone = computed(() => {
  if (props.field.type === 'check') return props.item?.done === true
  return Boolean(props.item?.protectionLevel)
})

function patch(p) {
  emit('update', { key: props.field.key, patch: p })
}

function setDone(done) {
  patch({ done })
}

function setPhoto(photo) {
  patch({ photo })
}

function onProtectionChange(e) {
  patch({ protectionLevel: e.target.value })
}
</script>
