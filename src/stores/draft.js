import { defineStore } from 'pinia'
import { storage } from '../utils/storage.js'

/**
 * 处置卡草稿：按介质类型分别保存，填一半退出再进入自动恢复
 */
export const useDraftStore = defineStore('draft', {
  state: () => ({
    drafts: storage.getDrafts(),
  }),
  getters: {
    draftList: (s) =>
      Object.values(s.drafts)
        .filter(Boolean)
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)),
  },
  actions: {
    save(mediaType, form) {
      const draft = {
        ...JSON.parse(JSON.stringify(form)),
        mediaType,
        updatedAt: new Date().toISOString(),
      }
      this.drafts[mediaType] = draft
      storage.saveDraft(mediaType, draft)
    },
    load(mediaType) {
      return this.drafts[mediaType] ?? null
    },
    clear(mediaType) {
      delete this.drafts[mediaType]
      storage.removeDraft(mediaType)
    },
  },
})
