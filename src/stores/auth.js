import { defineStore } from 'pinia'
import { api, setToken, getToken } from '@/api/http.js'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    loading: false,
    error: ''
  }),
  getters: {
    isLoggedIn: (s) => !!s.user,
    isSupervisor: (s) => s.user?.role === 'supervisor',
    isEditor: (s) => s.user?.role === 'editor'
  },
  actions: {
    async login(username, password) {
      this.loading = true
      this.error = ''
      try {
        const { token, user } = await api.post('/api/auth/login', { username, password })
        setToken(token)
        this.user = user
        return user
      } catch (e) {
        this.error = e.message
        throw e
      } finally {
        this.loading = false
      }
    },
    async restore() {
      if (!getToken()) return
      try {
        const { user } = await api.get('/api/auth/me')
        this.user = user
      } catch {
        setToken('')
        this.user = null
      }
    },
    async logout() {
      try {
        await api.post('/api/auth/logout')
      } catch {
        /* 忽略退出时的网络错误 */
      }
      setToken('')
      this.user = null
    }
  }
})
