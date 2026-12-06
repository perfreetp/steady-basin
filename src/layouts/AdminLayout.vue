<template>
  <div>
    <header class="app-header">
      <div class="container">
        <router-link to="/" class="brand">
          <span class="brand-mark">💧</span>
          <span>水务编辑端</span>
        </router-link>
        <span class="role-chip">
          {{ auth.user?.displayName }} · {{ auth.isSupervisor ? '值班主管' : '内容编辑' }}
        </span>
        <div class="header-spacer"></div>
        <ThemeSwitcher />
        <button class="btn btn-ghost btn-sm" @click="logout">退出</button>
      </div>
    </header>

    <main class="container admin-container">
      <nav class="tabs" aria-label="编辑端导航">
        <router-link v-if="auth.isEditor" to="/admin/stations">站点与阈值</router-link>
        <router-link v-if="auth.isEditor" to="/admin/alerts">告警文案</router-link>
        <router-link v-if="auth.isEditor" to="/admin/faqs">常见问答</router-link>
        <router-link v-if="auth.isEditor" to="/admin/announcements">公告 / 汛期提示</router-link>
        <router-link to="/admin/publish">
          发布确认
          <span v-if="pendingCount" class="nav-badge">{{ pendingCount }}</span>
        </router-link>
        <router-link to="/admin/history">发布追溯</router-link>
        <router-link to="/">← 返回公众端</router-link>
      </nav>

      <div class="admin-shell">
        <div class="admin-main">
          <router-view />
        </div>
        <PreviewPane />
      </div>
    </main>

    <ToastHost />
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import ThemeSwitcher from '@/components/ThemeSwitcher.vue'
import PreviewPane from '@/components/admin/PreviewPane.vue'
import ToastHost from '@/components/ToastHost.vue'
import { useAuthStore } from '@/stores/auth.js'
import { useAdminStore } from '@/stores/admin.js'

const auth = useAuthStore()
const admin = useAdminStore()
const router = useRouter()

const pendingCount = computed(() => admin.pendingBatches.length)

onMounted(async () => {
  if (!auth.user) await auth.restore()
  try {
    await Promise.all([
      admin.fetchBasins(),
      admin.fetchBatches()
    ])
  } catch (e) {
    admin.setError(e)
  }
  // 主管在确认页时轮询待办批次
  setInterval(() => admin.fetchBatches().catch(() => {}), 20000)
})

async function logout() {
  await auth.logout()
  router.push({ name: 'admin-login' })
}
</script>

<style scoped>
.role-chip {
  font-size: 12.5px;
  background: rgba(255, 255, 255, 0.18);
  padding: 3px 10px;
  border-radius: 999px;
  white-space: nowrap;
}
.admin-container {
  padding-top: 18px;
  padding-bottom: 40px;
}
.nav-badge {
  display: inline-block;
  min-width: 18px;
  padding: 0 5px;
  margin-left: 4px;
  border-radius: 999px;
  background: var(--level-warning-color);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}
</style>
