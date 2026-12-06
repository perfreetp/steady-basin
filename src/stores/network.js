import { defineStore } from 'pinia'

const SIM_KEY = 'hazmat.simOffline.v1'

/**
 * 网络状态：
 *  - 结合浏览器真实 online/offline 事件与「模拟弱网」开关
 *  - 演示时无需物理断网，在手机端页脚即可切换离线，验证待同步队列
 */
export const useNetworkStore = defineStore('network', {
  state: () => ({
    browserOnline: navigator.onLine,
    simOffline: localStorage.getItem(SIM_KEY) === '1',
  }),
  getters: {
    isOnline: (s) => s.browserOnline && !s.simOffline,
    isOffline: (s) => !s.browserOnline || s.simOffline,
  },
  actions: {
    init() {
      window.addEventListener('online', () => {
        this.browserOnline = true
      })
      window.addEventListener('offline', () => {
        this.browserOnline = false
      })
    },
    setSimOffline(value) {
      this.simOffline = value
      localStorage.setItem(SIM_KEY, value ? '1' : '0')
    },
  },
})
