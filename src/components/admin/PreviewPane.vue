<template>
  <div class="preview-pane">
    <!-- 手机效果 -->
    <div>
      <div class="preview-label">📱 公众端 · 手机</div>
      <div class="phone-frame">
        <div class="phone-screen">
          <PreviewContent :mode="'phone'" />
        </div>
      </div>
    </div>

    <!-- 桌面效果：框内按桌面三栏栅格缩放呈现 -->
    <div>
      <div class="preview-label">🖥️ 公众端 · 桌面宽屏（三栏）</div>
      <div class="desktop-frame">
        <div class="frame-bar"><i></i><i></i><i></i></div>
        <div class="desktop-screen">
          <div class="desktop-mini">
            <PreviewContent :mode="'desktop'" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import PreviewContent from './PreviewContent.vue'
</script>

<style scoped>
/* 三栏栅格由 PreviewContent 内部的 preview-grid-3 控制 */
.desktop-mini :deep(.station-card) {
  min-height: 0;
  padding: 8px;
  gap: 5px;
}
.desktop-mini :deep(.card-title) {
  font-size: 12px;
}
.desktop-mini :deep(.card-sub) {
  font-size: 10.5px;
}
.desktop-mini :deep(.metric .v) {
  font-size: 14px;
}
.desktop-mini :deep(.metric .u),
.desktop-mini :deep(.threshold-line),
.desktop-mini :deep(.plain-text) {
  font-size: 10.5px;
}
.desktop-mini :deep(.plain-text) {
  padding: 5px 6px;
}
</style>
