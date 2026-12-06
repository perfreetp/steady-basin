<template>
  <div class="public-shell">
    <header class="app-header">
      <div class="container">
        <router-link to="/" class="brand">
          <span class="brand-mark">💧</span>
          <span>流域水情公众门户</span>
        </router-link>
        <div class="header-spacer"></div>
        <ThemeSwitcher />
      </div>
      <nav class="main-nav" aria-label="主导航">
        <div class="container nav-inner">
          <router-link to="/">实时水情</router-link>
          <router-link to="/alerts">水情提示</router-link>
          <router-link to="/announcements">公告栏</router-link>
          <router-link to="/faq">常见问答</router-link>
          <router-link to="/admin">水务入口</router-link>
        </div>
      </nav>
    </header>

    <!-- 汛期/普通公告跑马灯条（仅展示当前在上下线窗口内的） -->
    <div v-if="portal.announcements.length" class="ticker" :class="{ flood: hasFlood }">
      <div class="container ticker-inner">
        <span class="ticker-tag">{{ hasFlood ? '汛期提示' : '公告' }}</span>
        <router-link :to="'/announcements'" class="ticker-text">
          {{ portal.announcements[0].title }} — {{ portal.announcements[0].body }}
        </router-link>
      </div>
    </div>

    <main class="container page-main">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <footer class="app-footer">
      <div class="container">
        <p>数据为本地模拟接口演示环境 · 每 1 分钟刷新当前水情 · 历史数据保留 48 小时</p>
        <p>真实防汛信息请以当地水利防汛指挥部门发布为准，遇险情拨打 12345 / 110</p>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import ThemeSwitcher from '@/components/ThemeSwitcher.vue'
import { usePortalStore } from '@/stores/portal.js'

const portal = usePortalStore()
const hasFlood = computed(() => portal.announcements.some((a) => a.category === 'flood'))

onMounted(() => {
  portal.fetchAnnouncements()
  // 每 30 秒重取公告，定时上下线到点自动生效
  portal._annTimer = setInterval(() => portal.fetchAnnouncements(), 30000)
})
onBeforeUnmount(() => clearInterval(portal._annTimer))
</script>

<style scoped>
.main-nav {
  background: rgba(255, 255, 255, 0.12);
}
.nav-inner {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}
.nav-inner::-webkit-scrollbar { display: none; }
.nav-inner a {
  color: rgba(255, 255, 255, 0.85);
  padding: 9px 14px;
  font-size: 14px;
  white-space: nowrap;
  border-bottom: 2px solid transparent;
}
.nav-inner a.router-link-exact-active {
  color: #fff;
  border-bottom-color: #fff;
  font-weight: 700;
}
.ticker {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.ticker.flood {
  background: var(--level-warning-soft);
}
.ticker-inner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 8px;
  padding-bottom: 8px;
  min-width: 0;
}
.ticker-tag {
  flex: none;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--brand);
  color: #fff;
}
.ticker.flood .ticker-tag {
  background: var(--level-warning-color);
}
.ticker-text {
  color: var(--text);
  font-size: 13.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.page-main {
  padding-top: 20px;
  padding-bottom: 34px;
  min-height: 60vh;
}
.app-footer {
  border-top: 1px solid var(--border);
  padding: 20px 0 30px;
  color: var(--text-3);
  font-size: 12.5px;
  text-align: center;
}
.app-footer p { margin: 3px 0; }
.page-enter-active,
.page-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.page-leave-to {
  opacity: 0;
}
</style>
