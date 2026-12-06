import { defineStore } from 'pinia'
import { api } from '@/api/http.js'

const PAGE_SIZE = 4 // 长列表每页渲染的站点卡片数

/**
 * 公众端数据 store。
 * 首屏显示骨架屏；后续 60s 静默轮询不闪骨架。
 * 长列表按页渲染，IntersectionObserver 触底再加载，卡片固定尺寸保证不抖动。
 */
export const usePortalStore = defineStore('portal', {
  state: () => ({
    generatedAt: null,
    basins: [],
    loading: false,
    error: '',
    visiblePages: 1, // 已展开的页数
    announcements: [],
    alerts: [],
    faqs: [],
    pollTimer: null
  }),
  getters: {
    // 把所有河道的站点拍平，供分页器统一调度
    flatStations(state) {
      return state.basins.flatMap((b) =>
        b.rivers.flatMap((r) => r.stations.map((s) => ({ ...s, basinName: b.name, basinSlug: b.slug, riverName: r.name })))
      )
    },
    visibleCount(state) {
      return state.visiblePages * PAGE_SIZE
    },
    hasMore() {
      return this.visibleCount < this.flatStations.length
    },
    // 按河道分组后的可见列表（每页裁剪发生在站点层，组结构保留）
    groupedVisible(state) {
      let budget = state.visiblePages * PAGE_SIZE
      return state.basins
        .map((basin) => ({
          ...basin,
          rivers: basin.rivers
            .map((river) => {
              if (budget <= 0) return { ...river, stations: [] }
              const slice = river.stations.slice(0, budget)
              budget -= slice.length
              return { ...river, stations: slice }
            })
            .filter((r) => r.stations.length > 0)
        }))
        .filter((b) => b.rivers.length > 0)
    },
    overWarningCount() {
      return this.flatStations.filter((s) => s.level === 'warning' || s.level === 'guarantee').length
    }
  },
  actions: {
    async fetchOverview({ silent = false } = {}) {
      if (!silent) this.loading = true
      this.error = ''
      try {
        const data = await api.get('/api/public/overview')
        this.generatedAt = data.generatedAt
        this.basins = data.basins
        // 数据刷新后若当前可见页数超出总量则收敛
        const total = data.basins.reduce((n, b) => n + b.rivers.reduce((m, r) => m + r.stations.length, 0), 0)
        if (this.visiblePages * PAGE_SIZE > total + PAGE_SIZE) this.visiblePages = 1
      } catch (e) {
        this.error = e.message
      } finally {
        this.loading = false
      }
    },
    loadNextPage() {
      if (this.hasMore) this.visiblePages += 1
    },
    async fetchAnnouncements() {
      const { items } = await api.get('/api/public/announcements')
      this.announcements = items
    },
    async fetchAlerts(stationId) {
      const url = stationId ? `/api/public/alerts?stationId=${stationId}` : '/api/public/alerts'
      const { items } = await api.get(url)
      this.alerts = items
    },
    async fetchFaqs() {
      const { items } = await api.get('/api/public/faqs')
      this.faqs = items
    },
    async fetchTrend(stationId) {
      return api.get(`/api/public/stations/${stationId}/trend`)
    },
    startPolling() {
      this.stopPolling()
      this.pollTimer = setInterval(() => this.fetchOverview({ silent: true }), 60000)
    },
    stopPolling() {
      if (this.pollTimer) clearInterval(this.pollTimer)
      this.pollTimer = null
    }
  }
})
