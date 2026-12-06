<template>
  <header class="app-header">
    <button v-if="showBack" class="back-btn" aria-label="返回" @click="onBack">‹</button>
    <h1>{{ title }}</h1>
    <slot name="right" />
    <span v-if="networkText" class="header-right">{{ networkText }}</span>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useNetworkStore } from '../stores/network.js'

const props = defineProps({
  title: { type: String, default: '' },
  showBack: { type: Boolean, default: true },
  showNetwork: { type: Boolean, default: true },
})

const router = useRouter()
const network = useNetworkStore()
const networkText = computed(() => (props.showNetwork ? (network.isOnline ? '在线' : '离线') : ''))

function onBack() {
  if (window.history.length > 1) router.back()
  else router.push('/m')
}
</script>
