/** 极简会话鉴权（本地模拟服务，演示用 token，非生产级方案） */
const crypto = require('node:crypto')
const { db } = require('./db')
const { now } = require('./util')

function createSession(userId) {
  const token = crypto.randomBytes(24).toString('hex')
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, now())
  return token
}

function getUserByToken(token) {
  if (!token) return null
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
    )
    .get(token)
  return row || null
}

function parseToken(req) {
  const header = req.headers.authorization || ''
  if (header.startsWith('Bearer ')) return header.slice(7)
  return null
}

/** 要求登录；可指定角色 */
function requireAuth(role) {
  return (req, res, next) => {
    const user = getUserByToken(parseToken(req))
    if (!user) return res.status(401).json({ error: '未登录或登录已过期' })
    if (role && user.role !== role) {
      return res.status(403).json({ error: `需要${role === 'supervisor' ? '值班主管' : '编辑'}权限` })
    }
    req.user = user
    next()
  }
}

module.exports = { createSession, getUserByToken, parseToken, requireAuth }
