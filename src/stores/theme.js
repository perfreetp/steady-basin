import { defineStore } from 'pinia'
import { LIGHT, DARK, BASIN_THEMES } from '@/theme/tokens.js'

const PREF_KEY = 'water-theme'

/**
 * 主题 store：只管 <html> 上的 data-theme / data-basin 两个属性，
 * 所有颜色由 CSS 变量级联生效，切换只改属性，不重建样式表，因此无白屏闪烁。
 */
export const useThemeStore = defineStore('theme', {
  state: () => ({
    theme: LIGHT,
    basin: 'yangtze'
  }),
  getters: {
    isDark: (s) => s.theme === DARK,
    basinOptions: () => Object.entries(BASIN_THEMES).map(([slug, t]) => ({ slug, name: t.name }))
  },
  actions: {
    init() {
      let prefs = {}
      try {
        prefs = JSON.parse(localStorage.getItem(PREF_KEY) || '{}')
      } catch {
        prefs = {}
      }
      this.theme = prefs.theme === DARK || prefs.theme === LIGHT
        ? prefs.theme
        : (window.matchMedia('(prefers-color-scheme: dark)').matches ? DARK : LIGHT)
      this.basin = BASIN_THEMES[prefs.basin] ? prefs.basin : 'yangtze'
      this.apply()
      // 跟随系统外观变化（用户未手动指定时）
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        const saved = JSON.parse(localStorage.getItem(PREF_KEY) || '{}')
        if (!saved.theme) {
          this.theme = e.matches ? DARK : LIGHT
          this.apply()
        }
      })
    },
    apply() {
      const root = document.documentElement
      root.setAttribute('data-theme', this.theme)
      root.setAttribute('data-basin', this.basin)
      localStorage.setItem(PREF_KEY, JSON.stringify({ theme: this.theme, basin: this.basin }))
    },
    toggleTheme() {
      this.theme = this.theme === DARK ? LIGHT : DARK
      this.apply()
    },
    setBasin(slug) {
      if (!BASIN_THEMES[slug]) return
      this.basin = slug
      this.apply()
    }
  }
})
