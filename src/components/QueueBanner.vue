<template>
  <div class="queue-banner" :class="{ lifted }" v-if="show">
    <span class="dot" :class="{ online: network.isOnline }"></span>
    <div class="qb-text">
      <template v-if="network.isOffline">
        当前网络不可用，<b>{{ recordStore.pendingCount }}</b> 条记录待传，将在网络恢复后自动补传
      </template>
      <template v-else-if="recordStore.flushing">
        网络已恢复，正在补传 <b>{{ recordStore.pendingCount }}</b> 条记录…
      </template>
      <template v-else>
        <b>{{ recordStore.pendingCount }}</b> 条记录待同步
      </template>
    </div>
    <button v-if="network.isOnline && !recordStore.flushing" @click="recordStore.flushQueue()">
      立即补传
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useNetworkStore } from '../stores/network.js'
import { useRecordStore } from '../stores/record.js'

const network = useNetworkStore()
const recordStore = useRecordStore()

defineProps({
  // 填报页底部有固定提交栏时，悬浮条上移避免遮挡
  lifted: { type: Boolean, default: false },
})

// 有待传条目时常驻；无条目但离线时给出网络提示
const show = computed(
  () => recordStore.pendingCount > 0 || network.isOffline,
)
</script>
