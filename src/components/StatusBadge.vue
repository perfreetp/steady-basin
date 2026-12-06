<template>
  <span class="badge" :class="badgeClass">{{ text }}</span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  record: { type: Object, required: true },
})

const map = computed(() => {
  const r = props.record
  if (r.syncState === 'queued') {
    return { cls: 'badge-queue', text: '待同步' }
  }
  if (r.syncState === 'syncing') {
    return { cls: 'badge-queue', text: '同步中…' }
  }
  if (r.syncState === 'overridden') {
    return { cls: 'badge-danger', text: '服务器已更新·待重新确认' }
  }
  if (r.status === 'confirmed') {
    return {
      cls: 'badge-confirmed',
      text: r.confirmResult === 'fail' ? '已确认·需整改' : '已确认',
    }
  }
  return { cls: 'badge-pending', text: '待二级确认' }
})

const text = computed(() => map.value.text)
const badgeClass = computed(() => map.value.cls)
</script>
