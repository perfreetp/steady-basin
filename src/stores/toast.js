import { defineStore } from 'pinia'

let seq = 0

export const useToastStore = defineStore('toast', {
  state: () => ({
    items: [],
  }),
  actions: {
    push(message, type = 'info', duration = 2600) {
      const id = ++seq
      this.items.push({ id, message, type })
      setTimeout(() => this.dismiss(id), duration)
    },
    success(msg) {
      this.push(msg, 'success')
    },
    error(msg) {
      this.push(msg, 'error', 3200)
    },
    warning(msg) {
      this.push(msg, 'warning', 3200)
    },
    info(msg) {
      this.push(msg, 'info')
    },
    dismiss(id) {
      this.items = this.items.filter((t) => t.id !== id)
    },
  },
})
