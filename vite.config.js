import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// 公众端与编辑端同属一个 SPA，由 Vue Router 按路径分流（/ 与 /admin）
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5191',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          // ECharts 体积大且仅走势图页使用，单独分包并随路由懒加载
          echarts: ['echarts'],
          vendor: ['vue', 'vue-router', 'pinia', 'dayjs']
        }
      }
    }
  }
})
