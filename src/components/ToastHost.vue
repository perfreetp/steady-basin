<template>
  <transition name="toast-fade">
    <div v-if="message" :class="toastClass" role="status">
      {{ message }}
    </div>
  </transition>
</template>

<script setup>
import { computed } from 'vue'
import { useAdminStore } from '@/stores/admin.js'

const admin = useAdminStore()
const message = computed(() => admin.error || admin.notice || '')
const toastClass = computed(() => ['toast', { error: Boolean(admin.error) }])
</script>

<style scoped>
.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
</style>
