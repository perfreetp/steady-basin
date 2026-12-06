import { defineStore } from 'pinia'
import { storage, genId } from '../utils/storage.js'
import { recordApi, submitRecordRaw } from '../api/records.js'
import { useNetworkStore } from './network.js'
import { useToastStore } from './toast.js'

/**
 * 处置记录 store
 *
 * 同步模型：
 *  1. 离线提交 → 记录先落本地（syncState=queued）并进入待同步队列，界面显示待传条数
 *  2. 网络恢复 → flushQueue 顺序补传；同一 clientId 服务端幂等去重，绝不生成两条
 *  3. 补传时若服务端已有该记录且已被调度确认/改过结论：
 *     用服务器版本整体覆盖本地，syncState 标记 overridden，提示处置员重新确认
 *  4. pull 定时拉取服务端列表，调度的二级确认结论同步到处置员手机（confirmed）
 */
export const useRecordStore = defineStore('record', {
  state: () => ({
    records: storage.getRecords(),
    queue: storage.getQueue(), // [{ clientId, payload, queuedAt }]
    conflicts: storage.getSeenConflicts(),
    pulling: false,
    flushing: false,
    initialized: false,
  }),
  getters: {
    pendingCount: (s) => s.queue.length,
    queuedRecords: (s) =>
      s.records
        .filter((r) => r.syncState === 'queued')
        .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)),
    sortedRecords: (s) =>
      [...s.records].sort(
        (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt),
      ),
    getById: (s) => (id) => s.records.find((r) => r.id === id) ?? null,
    /** 需要处置员重新确认的覆盖记录（未读） */
    overrideAlerts: (s) =>
      s.records.filter((r) => r.syncState === 'overridden'),
  },
  actions: {
    /* ---------------- 持久化 ---------------- */
    persist() {
      storage.saveRecords(this.records)
      storage.saveQueue(this.queue)
    },

    /* ---------------- 初始化与轮询 ---------------- */
    init() {
      if (this.initialized) return
      this.initialized = true
      const network = useNetworkStore()
      network.init()

      // 网络恢复 / 模拟开关切回在线 → 先补传再拉取，避免合并竞争
      window.addEventListener('online', () => {
        this.flushQueue().then(() => this.pull())
      })

      // 启动时先拉取服务器版本，再补传本地队列，保证冲突判定基于最新状态
      this.pull().finally(() => this.flushQueue())
      // 定时同步：调度确认结论、服务端版本变化
      this._timer = setInterval(() => {
        if (useNetworkStore().isOnline) {
          this.pull()
          this.flushQueue()
        }
      }, 20000)
    },

    /* ---------------- 拉取服务端并合并 ---------------- */
    async pull() {
      const network = useNetworkStore()
      if (!network.isOnline || this.pulling) return
      this.pulling = true
      try {
        const serverRecords = await recordApi.list()
        this.mergeServerRecords(serverRecords)
      } catch (err) {
        // 静默失败，等待下一轮
        console.warn('拉取记录失败', err)
      } finally {
        this.pulling = false
      }
    },

    mergeServerRecords(serverRecords) {
      let changed = false
      const localMap = new Map(this.records.map((r) => [r.clientId, r]))
      const next = []

      serverRecords.forEach((srv) => {
        const local = localMap.get(srv.clientId)
        if (!local) {
          // 服务端存在、本地没有（其他终端或种子数据）
          next.push({ ...srv, syncState: 'synced' })
          changed = true
          return
        }
        localMap.delete(srv.clientId)

        const serverUpdated = new Date(srv.updatedAt).getTime()
        const localUpdated = new Date(local.updatedAt ?? 0).getTime()

        // 已处于「服务器覆盖待重新确认」的记录，始终以服务器版本为准，
        // 避免本地残留旧时间戳时被反向合并回退
        if (local.syncState === 'overridden') {
          next.push({ ...srv, syncState: 'overridden' })
          changed = true
        } else if (
          local.syncState === 'queued' &&
          srv.status === 'confirmed'
        ) {
          // 本地仍在待同步队列，服务器却已被调度确认/改结论：
          // 无条件判定为冲突，服务器版本覆盖本地，等待处置员重新确认
          next.push({ ...srv, syncState: 'overridden' })
          changed = true
        } else if (serverUpdated >= localUpdated) {
          next.push({ ...srv, syncState: 'synced' })
          changed = true
        } else {
          next.push(local)
        }
      })

      // 本地独有记录（离线排队中，服务端还没有）原样保留
      localMap.forEach((local) => next.push(local))

      if (changed) {
        this.records = next
        this.persist()
      }
    },

    /* ---------------- 提交（在线直发 / 离线入队） ---------------- */
    async submit(form) {
      const network = useNetworkStore()
      const clientId = genId('R')
      const nowIso = new Date().toISOString()
      const payload = {
        clientId,
        mediaType: form.mediaType,
        location: form.location,
        responderName: form.responderName.trim(),
        items: JSON.parse(JSON.stringify(form.items)),
        signature: form.signature,
        createdAt: nowIso,
        submittedAt: nowIso,
      }
      const localRecord = {
        ...payload,
        id: clientId,
        status: 'pending',
        syncState: network.isOnline ? 'syncing' : 'queued',
        confirmResult: null,
        conclusionText: null,
        dispatcherName: null,
        confirmedAt: null,
        updatedAt: nowIso,
      }
      this.records.unshift(localRecord)

      if (!network.isOnline) {
        this.queue.push({
          clientId,
          payload,
          queuedAt: nowIso,
        })
        this.persist()
        return { queued: true, record: localRecord }
      }

      this.persist()
      try {
        const resp = await submitRecordRaw(payload)
        this.replaceRecord(clientId, {
          ...resp.data,
          syncState: 'synced',
        })
        this.persist()
        return { queued: false, record: resp.data, duplicated: resp.duplicated }
      } catch (err) {
        if (err.offline) {
          // 发送过程中断网 → 转入队列
          this.markQueued(clientId, payload)
          return { queued: true, record: localRecord }
        }
        // 其他服务异常同样入队，保证现场数据不丢
        this.markQueued(clientId, payload)
        return { queued: true, record: localRecord, error: err.message }
      }
    },

    markQueued(clientId, payload) {
      const rec = this.records.find((r) => r.clientId === clientId)
      if (rec) rec.syncState = 'queued'
      if (!this.queue.some((q) => q.clientId === clientId)) {
        this.queue.push({
          clientId,
          payload,
          queuedAt: new Date().toISOString(),
        })
      }
      this.persist()
    },

    /* ---------------- 待同步队列补传 ---------------- */
    async flushQueue() {
      const network = useNetworkStore()
      const toast = useToastStore()
      if (!network.isOnline || this.flushing || this.queue.length === 0) return
      this.flushing = true
      const remaining = []

      for (const entry of this.queue) {
        if (!network.isOnline) {
          remaining.push(entry)
          continue
        }
        try {
          const resp = await submitRecordRaw(entry.payload)
          const local = this.records.find(
            (r) => r.clientId === entry.clientId,
          )
          if (resp.duplicated && resp.data.status === 'confirmed') {
            // 服务端已被调度确认/改过结论：服务器版本覆盖本地并要求重新确认
            this.replaceRecord(entry.clientId, {
              ...resp.data,
              syncState: 'overridden',
            })
            toast.warning(
              '一条补传记录已被调度确认，已用服务器版本覆盖，请重新确认',
            )
          } else if (resp.duplicated) {
            // 纯重复补传（服务端待确认中）：幂等返回，不新增
            this.replaceRecord(entry.clientId, {
              ...resp.data,
              syncState: 'synced',
            })
            toast.info('重复补传已自动去重，未生成新记录')
          } else {
            this.replaceRecord(entry.clientId, {
              ...resp.data,
              syncState: 'synced',
            })
            toast.success('待同步记录已补传成功')
          }
        } catch (err) {
          if (err.offline) {
            remaining.push(entry)
          } else {
            // 服务端异常：保留在队列等待下次自动重试
            remaining.push(entry)
          }
        }
      }

      this.queue = remaining
      this.persist()
      this.flushing = false

      if (remaining.length === 0) {
        // 队列清空后再拉一次，保证拿到调度侧的最新版本
        this.pull()
      }
    },

    /* ---------------- 手动重试单条 ---------------- */
    async retryOne(clientId) {
      const entry = this.queue.find((q) => q.clientId === clientId)
      if (!entry) return
      // 临时把该条提到队首，复用 flushQueue 流程
      this.queue = [
        entry,
        ...this.queue.filter((q) => q.clientId !== clientId),
      ]
      await this.flushQueue()
    },

    /* ---------------- 处置员确认「已知晓覆盖」 ---------------- */
    acknowledgeOverride(clientId) {
      const rec = this.records.find((r) => r.clientId === clientId)
      if (rec && rec.syncState === 'overridden') {
        rec.syncState = 'synced'
        this.conflicts.push(clientId)
        storage.markConflictSeen(clientId)
        this.persist()
      }
    },

    /* ---------------- 调度二级确认 ---------------- */
    async confirmRecord(id, { confirmResult, conclusionText, dispatcherName }) {
      const network = useNetworkStore()
      if (!network.isOnline) {
        const err = new Error('OFFLINE')
        err.offline = true
        throw err
      }
      const updated = await recordApi.confirm(id, {
        confirmResult,
        conclusionText,
        dispatcherName,
      })
      this.replaceRecord(updated.clientId, { ...updated, syncState: 'synced' })
      this.persist()
      return updated
    },

    /* ---------------- 基础操作 ---------------- */
    replaceRecord(clientId, record) {
      const idx = this.records.findIndex((r) => r.clientId === clientId)
      if (idx >= 0) this.records.splice(idx, 1, record)
      else this.records.unshift(record)
    },
  },
})
