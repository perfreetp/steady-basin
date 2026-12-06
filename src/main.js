import { createApp } from 'vue'
import { createPinia } from 'pinia'
import router from './router/index.js'
import App from './App.vue'
import './styles/main.css'

async function bootstrap() {
  // MSW 在开发环境和构建产物中均启用（本项目全部接口均为模拟接口）
  const { worker } = await import('./mocks/browser.js')
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: false,
    serviceWorker: { url: '/mockServiceWorker.js' },
  })

  const app = createApp(App)
  app.use(createPinia())
  app.use(router)
  app.mount('#app')
}

bootstrap()
