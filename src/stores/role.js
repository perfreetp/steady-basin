import { defineStore } from 'pinia'

const ROLE_KEY = 'hazmat.role.v1'

/** 角色：responder=现场处置员（手机端），dispatcher=值班调度（桌面端） */
export const useRoleStore = defineStore('role', {
  state: () => ({
    role: localStorage.getItem(ROLE_KEY) || 'responder',
  }),
  actions: {
    setRole(role) {
      this.role = role
      localStorage.setItem(ROLE_KEY, role)
    },
    toggle() {
      this.setRole(this.role === 'responder' ? 'dispatcher' : 'responder')
    },
  },
})
