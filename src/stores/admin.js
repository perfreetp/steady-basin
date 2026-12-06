import { defineStore } from 'pinia'
import { api } from '@/api/http.js'

/**
 * 编辑端 store：站点 / 文案 / 问答 / 公告的 CRUD、
 * 发布批次的提交与确认、历史追溯。
 * 所有写操作完成后重新拉列表，保证与服务端状态机一致。
 */
export const useAdminStore = defineStore('admin', {
  state: () => ({
    basins: [],
    rivers: [],
    stations: [],
    contents: [],
    announcements: [],
    batches: [],
    history: [],
    historyTotal: 0,
    serverTime: Date.now(),
    loading: false,
    error: '',
    notice: ''
  }),
  getters: {
    pendingBatches: (s) => s.batches.filter((b) => b.status === 'pending_review'),
    basinName: (s) => (slug) => s.basins.find((b) => b.slug === slug)?.name || slug,
    statusMeta() {
      return (status) => ({
        draft: { label: '草稿', cls: 'st-draft' },
        pending_review: { label: '待主管确认', cls: 'st-pending' },
        published: { label: '已发布', cls: 'st-published' },
        rejected: { label: '已驳回', cls: 'st-rejected' },
        approved: { label: '已通过', cls: 'st-published' }
      })[status] || { label: status, cls: 'st-draft' }
    }
  },
  actions: {
    setError(e) {
      this.error = e?.message || String(e)
      setTimeout(() => (this.error = ''), 4000)
    },
    setNotice(msg) {
      this.notice = msg
      setTimeout(() => (this.notice = ''), 3000)
    },
    async fetchBasins() {
      const data = await api.get('/api/admin/basins')
      this.basins = data.basins
      this.rivers = data.rivers
    },
    async fetchStations() {
      const { items } = await api.get('/api/admin/stations')
      this.stations = items
    },
    async fetchContents(type) {
      const { items } = await api.get(`/api/admin/contents?type=${type}`)
      this.contents = items
    },
    // 发布确认页需要同时拿到告警与问答两类草稿
    async fetchAllContents() {
      const [a, f] = await Promise.all([
        api.get('/api/admin/contents?type=alert'),
        api.get('/api/admin/contents?type=faq')
      ])
      this.contents = [...a.items, ...f.items]
    },
    async fetchAnnouncements() {
      const data = await api.get('/api/admin/announcements')
      this.announcements = data.items
      this.serverTime = data.serverTime
    },
    async fetchBatches() {
      const { items } = await api.get('/api/admin/publish/batches')
      this.batches = items
    },
    async fetchHistory(params = {}) {
      const qs = new URLSearchParams(
        Object.entries(params).filter(([, v]) => v !== '' && v != null)
      ).toString()
      const data = await api.get(`/api/admin/history?${qs}`)
      this.history = data.items
      this.historyTotal = data.total
    },

    // ---- 站点 ----
    async saveStation(form, id) {
      if (id) await api.put(`/api/admin/stations/${id}`, form)
      else await api.post('/api/admin/stations', form)
      await this.fetchStations()
      this.setNotice('站点信息已保存，提交发布后公众端可见')
    },
    async deleteStation(id) {
      await api.del(`/api/admin/stations/${id}`)
      await this.fetchStations()
      this.setNotice('站点已删除')
    },

    // ---- 文案 / 问答 ----
    async saveContent(type, form, id) {
      if (id) await api.put(`/api/admin/contents/${id}`, { ...form, type })
      else await api.post('/api/admin/contents', { ...form, type })
      await this.fetchContents(type)
      this.setNotice('内容已保存，提交发布后公众端可见')
    },
    async deleteContent(type, id) {
      await api.del(`/api/admin/contents/${id}`)
      await this.fetchContents(type)
      this.setNotice('内容已删除')
    },

    // ---- 公告 ----
    async saveAnnouncement(form, id) {
      if (id) await api.put(`/api/admin/announcements/${id}`, form)
      else await api.post('/api/admin/announcements', form)
      await this.fetchAnnouncements()
      this.setNotice('公告已保存，提交发布后按设定时间自动上下线')
    },
    async deleteAnnouncement(id) {
      await api.del(`/api/admin/announcements/${id}`)
      await this.fetchAnnouncements()
      this.setNotice('公告已删除')
    },

    // ---- 发布审核流 ----
    async submitBatch(items, summary) {
      const { batchId } = await api.post('/api/admin/publish/submit', { items, summary })
      await Promise.all([this.fetchBatches(), this.fetchStations(), this.fetchAllContents(), this.fetchAnnouncements()])
      this.setNotice(`批次 #${batchId} 已提交，等待值班主管确认`)
      return batchId
    },
    async approveBatch(batchId, reviewNote) {
      await api.post(`/api/admin/publish/${batchId}/approve`, { reviewNote })
      await Promise.all([this.fetchBatches(), this.fetchStations(), this.fetchAllContents(), this.fetchAnnouncements()])
      this.setNotice(`批次 #${batchId} 已发布，公众端立即生效`)
    },
    async rejectBatch(batchId, reviewNote) {
      await api.post(`/api/admin/publish/${batchId}/reject`, { reviewNote })
      await Promise.all([this.fetchBatches(), this.fetchStations(), this.fetchAllContents(), this.fetchAnnouncements()])
      this.setNotice(`批次 #${batchId} 已驳回`)
    }
  }
})
