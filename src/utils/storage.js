/**
 * localStorage 封装：
 *  - hazmat.drafts.v1     处置卡草稿（按介质类型，一种介质一份草稿）
 *  - hazmat.records.v1    本地处置记录（含仅在本地、待同步的记录）
 *  - hazmat.queue.v1      待同步队列（记录 id 列表与提交载荷）
 *  - hazmat.seen.v1       已处理过的服务器冲突提示集合，避免重复弹窗
 */

const PREFIX = 'hazmat'

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(`${PREFIX}.${key}`)
    return raw ? JSON.parse(raw) : fallback
  } catch (err) {
    console.warn('读取本地存储失败', key, err)
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(`${PREFIX}.${key}`, JSON.stringify(value))
  } catch (err) {
    // 照片为 dataURL，可能触发配额异常
    console.error('写入本地存储失败', key, err)
    throw err
  }
}

export const storage = {
  getDrafts() {
    return read('drafts.v1', {})
  },
  getDraft(mediaType) {
    return read('drafts.v1', {})[mediaType] ?? null
  },
  saveDraft(mediaType, draft) {
    const all = read('drafts.v1', {})
    all[mediaType] = draft
    write('drafts.v1', all)
  },
  removeDraft(mediaType) {
    const all = read('drafts.v1', {})
    delete all[mediaType]
    write('drafts.v1', all)
  },

  getRecords() {
    return read('records.v1', [])
  },
  saveRecords(records) {
    write('records.v1', records)
  },

  getQueue() {
    return read('queue.v1', [])
  },
  saveQueue(queue) {
    write('queue.v1', queue)
  },

  getSeenConflicts() {
    return read('seen.v1', [])
  },
  markConflictSeen(id) {
    const seen = new Set(read('seen.v1', []))
    seen.add(id)
    write('seen.v1', [...seen])
  },
}

/** 生成本地临时 ID（离线时先用 clientId 占位，服务器以 clientId 幂等去重） */
export function genId(prefix = 'R') {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${Date.now().toString(36)}${rand}`
}
