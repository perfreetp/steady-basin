import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useThemeStore } from './stores/theme.js'
import { buildThemeStylesheet } from './theme/tokens.js'
import { lazyLoad } from './directives/lazyLoad.js'
import './styles/main.css'

// 把集中管理的主题令牌编译成 CSS 变量样式表并挂到 <head>
const styleEl = document.createElement('style')
styleEl.setAttribute('data-theme-tokens', '')
styleEl.textContent = buildThemeStylesheet()
document.head.appendChild(styleEl)

const app = createApp(App)
app.use(createPinia())
app.directive('lazy-load', lazyLoad)

// 路由挂载前先恢复主题，保证首帧就是正确的亮暗/流域配色（index.html 内联脚本已兜底）
useThemeStore().init()

app.use(router)
app.mount('#app')
