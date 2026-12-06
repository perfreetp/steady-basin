<template>
  <router-view />
  <ToastHost />
</template>

<script setup>
import { watch, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useRoleStore } from './stores/role.js'
import { useRecordStore } from './stores/record.js'
import ToastHost from './components/ToastHost.vue'

const router = useRouter()
const route = useRoute()
const roleStore = useRoleStore()
const recordStore = useRecordStore()

onMounted(() => {
  recordStore.init()
})

// 角色与路由区域联动：处置员只能进 /m，调度只能进 /d
watch(
  () => roleStore.role,
  (role) => {
    if (role === 'responder' && !route.path.startsWith('/m')) {
      router.push('/m')
    }
    if (role === 'dispatcher' && !route.path.startsWith('/d')) {
      router.push('/d')
    }
  },
  { immediate: true },
)
</script>
