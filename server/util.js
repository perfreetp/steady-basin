/** 服务端通用工具 */

const now = () => Date.now()

/** 可重复的伪随机（线性同余），种子固定，保证每次重置种子数据形态一致 */
function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 字段级 diff：仅记录发生变化的列 */
function diff(before, after) {
  const out = {}
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  for (const k of keys) {
    if (JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])) {
      out[k] = { from: before?.[k], to: after?.[k] }
    }
  }
  return out
}

function logChange(db, { entityType, entityId, action, changes, batchId, operatorId }) {
  db.prepare(
    `INSERT INTO change_logs (entity_type, entity_id, action, changes, batch_id, operator_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(entityType, entityId, action, changes ? JSON.stringify(changes) : null, batchId ?? null, operatorId ?? null, now())
}

function wrap(handler) {
  return (req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      console.error('[api error]', err)
      res.status(500).json({ error: err.message || '服务器内部错误' })
    })
  }
}

function withTransaction(db, fn) {
  db.exec('BEGIN')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (e) {
    try {
      db.exec('ROLLBACK')
    } catch {
      /* 连接已失效时忽略回滚错误 */
    }
    throw e
  }
}

module.exports = { now, makeRng, diff, logChange, wrap, withTransaction }
