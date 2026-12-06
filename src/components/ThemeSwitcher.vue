<template>
  <div class="header-tools">
    <!-- 流域品牌色换肤：选项来自集中令牌，新增流域自动出现 -->
    <select
      class="select basin-select"
      :value="theme.basin"
      aria-label="切换流域品牌色"
      @change="theme.setBasin($event.target.value)"
    >
      <option v-for="b in theme.basinOptions" :key="b.slug" :value="b.slug">{{ b.name }}</option>
    </select>

    <button
      class="btn btn-ghost btn-sm"
      type="button"
      :aria-pressed="theme.isDark"
      @click="theme.toggleTheme()"
    >
      <span>{{ theme.isDark ? '☀️ 亮色' : '🌙 暗色' }}</span>
    </button>
  </div>
</template>

<script setup>
import { useThemeStore } from '@/stores/theme.js'
const theme = useThemeStore()
</script>

<style scoped>
.basin-select {
  width: auto;
  padding: 6px 10px;
  font-size: 13px;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  border-color: rgba(255, 255, 255, 0.35);
}
.basin-select option {
  color: var(--text);
  background: var(--surface);
}
</style>
