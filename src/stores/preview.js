import { defineStore } from 'pinia'

/**
 * 实时预览 store：编辑表单把草稿推到这里，
 * 右侧 PreviewPane 同时渲染手机 / 桌面两种公众端效果。
 * type: station | alert | faq | announcement | none
 */
export const usePreviewStore = defineStore('preview', {
  state: () => ({
    type: 'none',
    draft: {},
    updatedAt: 0
  }),
  actions: {
    setDraft(type, draft) {
      this.type = type
      this.draft = draft
      this.updatedAt = Date.now()
    },
    reset() {
      this.type = 'none'
      this.draft = {}
    }
  }
})
