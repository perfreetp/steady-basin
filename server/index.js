/**
 * 流域水情门户 —— 本地模拟接口服务
 * 公众端：/api/public/*（免登录，只读）
 * 编辑端：/api/admin/*（需登录，角色区分 editor / supervisor）
 */
const express = require('express')
const path = require('node:path')
const fs = require('node:fs')
const { db } = require('./db')
const { now, diff, logChange, wrap, withTransaction } = require('./util')
const { createSession, requireAuth } = require('./auth')
const ticker = require('./tick')

const app = express()
app.use(express.json({ limit: '2mb' }))

const ENTITY_TABLES = {
  station: { table: 'stations', nameField: 'name' },
  content: { table: 'contents', nameField: 'title' },
  announcement: { table: 'announcements', nameField: 'title' }
}

/* ---------------- 通用查询 ---------------- */

function stationRow(id) {
  return db.prepare('SELECT * FROM stations WHERE id = ?').get(id)
}
function contentRow(id) {
  return db.prepare('SELECT * FROM contents WHERE id = ?').get(id)
}
function announcementRow(id) {
  return db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)
}
const rowLoaders = { station: stationRow, content: contentRow, announcement: announcementRow }

/** 计算站点当前状态：normal / attention / warning / guarantee */
function classifyStation(s, reading) {
  if (!reading) return 'normal'
  const lv = reading.water_level
  if (s.guarantee_level != null && lv >= s.guarantee_level) return 'guarantee'
  if (s.warning_level != null && lv >= s.warning_level) return 'warning'
  if (s.attention_level != null && lv >= s.attention_level) return 'attention'
  return 'normal'
}

function latestReading(stationId) {
  return db
    .prepare('SELECT ts, water_level, flow FROM readings WHERE station_id = ? ORDER BY ts DESC LIMIT 1')
    .get(stationId)
}

/* ---------------- 公众端接口 ---------------- */

// 流域 + 河道 + 站点当前水情（首页按河道分组）
app.get('/api/public/overview', wrap((req, res) => {
  const t = now()
  const basins = db.prepare('SELECT * FROM basins ORDER BY sort_order, id').all()
  const rivers = db.prepare('SELECT * FROM rivers ORDER BY id').all()
  const stations = db
    .prepare("SELECT * FROM stations WHERE status = 'published' ORDER BY basin_id, sort_order, id")
    .all()

  const stationOut = stations.map((s) => {
    const reading = latestReading(s.id)
    const level = classifyStation(s, reading)
    let plainText = '当前水势平稳，未达到警戒水位，请正常关注水情变化。'
    if (level === 'attention') {
      plainText = `当前水位已超过警戒准备水位 ${(reading.water_level - s.attention_level).toFixed(2)} 米，防汛部门已加强巡查，请远离河滩低洼区域。`
    } else if (level === 'warning') {
      plainText = `当前水位超过警戒水位 ${(reading.water_level - s.warning_level).toFixed(2)} 米，请沿岸居民留意转移通知，不要在江边河边逗留。`
    } else if (level === 'guarantee') {
      plainText = `当前水位已超过保证水位 ${(reading.water_level - s.guarantee_level).toFixed(2)} 米，防汛形势严峻，请一切行动听从防汛指挥，提前做好转移准备。`
    }
    return {
      ...s,
      level,
      plainText,
      latest: reading || null,
      overWarning: reading && s.warning_level != null ? reading.water_level >= s.warning_level : false,
      overWarningFlow: reading && s.warning_flow != null ? reading.flow >= s.warning_flow : false
    }
  })

  const grouped = basins.map((b) => ({
    ...b,
    rivers: rivers
      .filter((r) => r.basin_id === b.id)
      .map((r) => ({
        ...r,
        stations: stationOut.filter((s) => s.river_id === r.id)
      }))
      .filter((r) => r.stations.length > 0)
  }))

  res.json({ generatedAt: t, basins: grouped })
}))

// 站点 48 小时走势
app.get('/api/public/stations/:id/trend', wrap((req, res) => {
  const id = Number(req.params.id)
  const s = stationRow(id)
  if (!s || s.status !== 'published') return res.status(404).json({ error: '站点不存在' })
  const since = now() - 48 * 3600 * 1000
  const rows = db
    .prepare('SELECT ts, water_level, flow FROM readings WHERE station_id = ? AND ts >= ? ORDER BY ts')
    .all(id, since)
  res.json({
    station: { id: s.id, name: s.name, code: s.code, warning_level: s.warning_level, guarantee_level: s.guarantee_level, attention_level: s.attention_level },
    points: rows
  })
}))

// 告警提示文案（已发布；可按站点过滤）
app.get('/api/public/alerts', wrap((req, res) => {
  const stationId = req.query.stationId ? Number(req.query.stationId) : null
  const sql = `
    SELECT c.id, c.title, c.body, c.station_id, c.published_at, s.name AS station_name
    FROM contents c LEFT JOIN stations s ON s.id = c.station_id
    WHERE c.type = 'alert' AND c.status = 'published'
    ${stationId ? 'AND c.station_id = ?' : ''}
    ORDER BY c.sort_order, c.id DESC`
  res.json({ items: stationId ? db.prepare(sql).all(stationId) : db.prepare(sql).all() })
}))

// 常见问答
app.get('/api/public/faqs', wrap((req, res) => {
  const rows = db
    .prepare("SELECT id, title, body, updated_at FROM contents WHERE type = 'faq' AND status = 'published' ORDER BY sort_order, id")
    .all()
  res.json({ items: rows })
}))

// 公告栏 + 汛期特别提示（仅返回当前处于上下线时间窗口内的）
app.get('/api/public/announcements', wrap((req, res) => {
  const t = now()
  const rows = db
    .prepare(
      `SELECT id, title, body, category, online_at, offline_at
       FROM announcements
       WHERE status = 'published' AND online_at <= ? AND offline_at > ?
       ORDER BY category = 'flood' DESC, online_at DESC`
    )
    .all(t, t)
  res.json({ items: rows, serverTime: t })
}))

/* ---------------- 登录 / 当前用户 ---------------- */

app.post('/api/auth/login', wrap((req, res) => {
  const { username, password } = req.body || {}
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username || '')
  if (!user || user.password !== password) return res.status(401).json({ error: '用户名或密码错误' })
  const token = createSession(user.id)
  res.json({
    token,
    user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role }
  })
}))

app.post('/api/auth/logout', wrap((req, res) => {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
  res.json({ ok: true })
}))

app.get('/api/auth/me', requireAuth(), wrap((req, res) => {
  const u = req.user
  res.json({ user: { id: u.id, username: u.username, displayName: u.display_name, role: u.role } })
}))

/* ---------------- 编辑端：站点基础信息 / 阈值 ---------------- */

app.get('/api/admin/stations', requireAuth(), wrap((req, res) => {
  const rows = db
    .prepare(`
      SELECT s.*, b.name AS basin_name, b.slug AS basin_slug, r.name AS river_name
      FROM stations s
      JOIN basins b ON b.id = s.basin_id
      JOIN rivers r ON r.id = s.river_id
      ORDER BY s.basin_id, s.sort_order, s.id`)
    .all()
  const items = rows.map((s) => ({ ...s, latest: latestReading(s.id) }))
  res.json({ items })
}))

const STATION_FIELDS = [
  ['code', 'string'], ['name', 'string'], ['basin_id', 'number'], ['river_id', 'number'],
  ['section', 'string'], ['longitude', 'number'], ['latitude', 'number'],
  ['attention_level', 'number'], ['warning_level', 'number'], ['guarantee_level', 'number'],
  ['warning_flow', 'number'], ['design_flow', 'number'], ['sort_order', 'number']
]

function pickFields(body, fields) {
  const out = {}
  for (const [key, kind] of fields) {
    if (body[key] === undefined || body[key] === '') {
      out[key] = kind === 'number' ? null : body[key] ?? null
    } else {
      out[key] = kind === 'number' ? Number(body[key]) : String(body[key])
    }
  }
  return out
}

app.post('/api/admin/stations', requireAuth('editor'), wrap((req, res) => {
  const f = pickFields(req.body || {}, STATION_FIELDS)
  if (!f.code || !f.name || !f.basin_id || !f.river_id) {
    return res.status(400).json({ error: '站码、站名、流域、河道为必填项' })
  }
  const t = now()
  const id = db
    .prepare(`
      INSERT INTO stations (code, name, basin_id, river_id, section, longitude, latitude,
        attention_level, warning_level, guarantee_level, warning_flow, design_flow,
        sort_order, status, created_at, updated_at)
      VALUES (@code, @name, @basin_id, @river_id, @section, @longitude, @latitude,
        @attention_level, @warning_level, @guarantee_level, @warning_flow, @design_flow,
        @sort_order, 'draft', @t, @t)`)
    .run({ ...f, t }).lastInsertRowid
  logChange(db, { entityType: 'station', entityId: id, action: 'create', changes: f, operatorId: req.user.id })
  res.json({ item: stationRow(id) })
}))

app.put('/api/admin/stations/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = stationRow(id)
  if (!before) return res.status(404).json({ error: '站点不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '该站点正在等待主管确认，暂不可编辑' })
  const f = pickFields(req.body || {}, STATION_FIELDS)
  const t = now()
  // node:sqlite 严格命名参数：绑定对象只能含 SQL 中实际引用的键
  db.prepare(`
    UPDATE stations SET code=@code, name=@name, basin_id=@basin_id, river_id=@river_id,
      section=@section, longitude=@longitude, latitude=@latitude,
      attention_level=@attention_level, warning_level=@warning_level, guarantee_level=@guarantee_level,
      warning_flow=@warning_flow, design_flow=@design_flow, sort_order=@sort_order, updated_at=@t
    WHERE id=@id`).run({ ...f, t, id })
  const after = stationRow(id)
  logChange(db, { entityType: 'station', entityId: id, action: 'update', changes: diff(before, after), operatorId: req.user.id })
  res.json({ item: after })
}))

app.delete('/api/admin/stations/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = stationRow(id)
  if (!before) return res.status(404).json({ error: '站点不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '审核中的站点不可删除' })
  db.prepare('DELETE FROM stations WHERE id = ?').run(id)
  logChange(db, { entityType: 'station', entityId: id, action: 'delete', changes: { name: before.name }, operatorId: req.user.id })
  res.json({ ok: true })
}))

/* ---------------- 编辑端：告警文案 / 问答 ---------------- */

app.get('/api/admin/contents', requireAuth(), wrap((req, res) => {
  const type = req.query.type === 'faq' ? 'faq' : 'alert'
  const rows = db
    .prepare(`
      SELECT c.*, s.name AS station_name FROM contents c
      LEFT JOIN stations s ON s.id = c.station_id
      WHERE c.type = ? ORDER BY c.sort_order, c.id DESC`)
    .all(type)
  res.json({ items: rows })
}))

const CONTENT_FIELDS = [
  ['title', 'string'], ['body', 'string'], ['station_id', 'number'], ['sort_order', 'number']
]

app.post('/api/admin/contents', requireAuth('editor'), wrap((req, res) => {
  const type = req.body?.type === 'faq' ? 'faq' : 'alert'
  const f = pickFields(req.body || {}, CONTENT_FIELDS)
  if (!f.title || !f.body) return res.status(400).json({ error: '标题和正文为必填项' })
  const t = now()
  const id = db
    .prepare(`
      INSERT INTO contents (type, station_id, title, body, sort_order, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?)`)
    .run(type, type === 'alert' ? f.station_id : null, f.title, f.body, f.sort_order ?? 0, req.user.id, t, t)
    .lastInsertRowid
  logChange(db, { entityType: 'content', entityId: id, action: 'create', changes: { type, ...f }, operatorId: req.user.id })
  res.json({ item: contentRow(id) })
}))

app.put('/api/admin/contents/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = contentRow(id)
  if (!before) return res.status(404).json({ error: '内容不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '该内容正在等待主管确认，暂不可编辑' })
  const f = pickFields(req.body || {}, CONTENT_FIELDS)
  db.prepare(`
    UPDATE contents SET title=@title, body=@body,
      station_id=@station_id, sort_order=@sort_order, updated_at=@t
    WHERE id=@id`).run({
      title: f.title ?? before.title,
      body: f.body ?? before.body,
      station_id: before.type === 'alert' ? (f.station_id ?? before.station_id) : null,
      sort_order: f.sort_order ?? before.sort_order,
      t: now(), id
    })
  const after = contentRow(id)
  logChange(db, { entityType: 'content', entityId: id, action: 'update', changes: diff(before, after), operatorId: req.user.id })
  res.json({ item: after })
}))

app.delete('/api/admin/contents/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = contentRow(id)
  if (!before) return res.status(404).json({ error: '内容不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '审核中的内容不可删除' })
  db.prepare('DELETE FROM contents WHERE id = ?').run(id)
  logChange(db, { entityType: 'content', entityId: id, action: 'delete', changes: { title: before.title }, operatorId: req.user.id })
  res.json({ ok: true })
}))

/* ---------------- 编辑端：公告 / 汛期提示（含定时上下线） ---------------- */

app.get('/api/admin/announcements', requireAuth(), wrap((req, res) => {
  const rows = db.prepare('SELECT * FROM announcements ORDER BY id DESC').all()
  res.json({ items: rows, serverTime: now() })
}))

const ANN_FIELDS = [
  ['title', 'string'], ['body', 'string'], ['category', 'string'],
  ['online_at', 'number'], ['offline_at', 'number']
]

app.post('/api/admin/announcements', requireAuth('editor'), wrap((req, res) => {
  const f = pickFields(req.body || {}, ANN_FIELDS)
  if (!f.title || !f.body || f.online_at == null || f.offline_at == null) {
    return res.status(400).json({ error: '标题、正文、上线时间、下线时间为必填项' })
  }
  if (f.offline_at <= f.online_at) return res.status(400).json({ error: '下线时间必须晚于上线时间' })
  const t = now()
  const id = db
    .prepare(`
      INSERT INTO announcements (title, body, category, online_at, offline_at, status, created_by, created_at, updated_at)
      VALUES (@title, @body, @category, @online_at, @offline_at, 'draft', @uid, @t, @t)`)
    .run({
      title: f.title, body: f.body, category: f.category === 'flood' ? 'flood' : 'normal',
      online_at: f.online_at, offline_at: f.offline_at, uid: req.user.id, t
    }).lastInsertRowid
  logChange(db, { entityType: 'announcement', entityId: id, action: 'create', changes: f, operatorId: req.user.id })
  res.json({ item: announcementRow(id) })
}))

app.put('/api/admin/announcements/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = announcementRow(id)
  if (!before) return res.status(404).json({ error: '公告不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '该公告正在等待主管确认，暂不可编辑' })
  const f = pickFields(req.body || {}, ANN_FIELDS)
  const merged = {
    title: f.title ?? before.title,
    body: f.body ?? before.body,
    category: f.category === 'flood' ? 'flood' : (f.category ?? before.category),
    online_at: f.online_at ?? before.online_at,
    offline_at: f.offline_at ?? before.offline_at
  }
  if (merged.offline_at <= merged.online_at) return res.status(400).json({ error: '下线时间必须晚于上线时间' })
  db.prepare(`
    UPDATE announcements SET title=@title, body=@body, category=@category,
      online_at=@online_at, offline_at=@offline_at, updated_at=@t WHERE id=@id`)
    .run({ ...merged, t: now(), id })
  const after = announcementRow(id)
  logChange(db, { entityType: 'announcement', entityId: id, action: 'update', changes: diff(before, after), operatorId: req.user.id })
  res.json({ item: after })
}))

app.delete('/api/admin/announcements/:id', requireAuth('editor'), wrap((req, res) => {
  const id = Number(req.params.id)
  const before = announcementRow(id)
  if (!before) return res.status(404).json({ error: '公告不存在' })
  if (before.status === 'pending_review') return res.status(409).json({ error: '审核中的公告不可删除' })
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id)
  logChange(db, { entityType: 'announcement', entityId: id, action: 'delete', changes: { title: before.title }, operatorId: req.user.id })
  res.json({ ok: true })
}))

/* ---------------- 发布审核流 ---------------- */

/**
 * 提交发布批次：把若干 draft/rejected 实体置为 pending_review 并冻结快照。
 * body: { items: [{ entityType, entityId }], summary }
 */
app.post('/api/admin/publish/submit', requireAuth('editor'), wrap((req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : []
  if (!items.length) return res.status(400).json({ error: '请至少选择一项待发布内容' })
  const t = now()
  try {
    const batchId = withTransaction(db, () => {
      const batchId = db
        .prepare('INSERT INTO publish_batches (status, summary, submitted_by, created_at) VALUES (?, ?, ?, ?)')
        .run('pending_review', String(req.body.summary || '').slice(0, 500), req.user.id, t).lastInsertRowid
      const insItem = db.prepare(
        'INSERT INTO publish_items (batch_id, entity_type, entity_id, snapshot) VALUES (?, ?, ?, ?)'
      )
      for (const it of items) {
        const meta = ENTITY_TABLES[it.entityType]
        if (!meta) throw new Error(`未知内容类型：${it.entityType}`)
        const row = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(it.entityId)
        if (!row) throw new Error('存在已被删除的内容，请刷新后重试')
        if (row.status === 'published') throw new Error(`「${row[meta.nameField]}」已是发布状态，无需重复提交`)
        if (row.status === 'pending_review') throw new Error(`「${row[meta.nameField]}」已在另一个待确认批次中`)
        db.prepare(`UPDATE ${meta.table} SET status = 'pending_review', updated_at = ? WHERE id = ?`)
          .run(t, row.id)
        insItem.run(batchId, it.entityType, row.id, JSON.stringify(row))
        logChange(db, { entityType: it.entityType, entityId: row.id, action: 'submit', batchId, operatorId: req.user.id })
      }
      return batchId
    })
    res.json({ batchId })
  } catch (e) {
    res.status(409).json({ error: e.message })
  }
}))

app.get('/api/admin/publish/batches', requireAuth(), wrap((req, res) => {
  const rows = db.prepare(`
    SELECT pb.*, u.display_name AS submitter_name, ru.display_name AS reviewer_name
    FROM publish_batches pb
    JOIN users u ON u.id = pb.submitted_by
    LEFT JOIN users ru ON ru.id = pb.reviewed_by
    ORDER BY pb.id DESC`).all()
  const itemsStmt = db.prepare('SELECT * FROM publish_items WHERE batch_id = ?')
  const batches = rows.map((b) => ({
    ...b,
    items: itemsStmt.all(b.id).map((i) => ({ ...i, snapshot: JSON.parse(i.snapshot) }))
  }))
  res.json({ items: batches })
}))

/** 主管确认：以快照为准发布（公众端立即可见） */
app.post('/api/admin/publish/:batchId/approve', requireAuth('supervisor'), wrap((req, res) => {
  const batchId = Number(req.params.batchId)
  const batch = db.prepare('SELECT * FROM publish_batches WHERE id = ?').get(batchId)
  if (!batch) return res.status(404).json({ error: '批次不存在' })
  if (batch.status !== 'pending_review') return res.status(409).json({ error: '该批次已处理' })
  const note = String(req.body?.reviewNote || '').slice(0, 500)
  const t = now()
  try {
    withTransaction(db, () => {
      const items = db.prepare('SELECT * FROM publish_items WHERE batch_id = ?').all(batchId)
      for (const item of items) {
        const meta = ENTITY_TABLES[item.entity_type]
        const snap = JSON.parse(item.snapshot)
        const current = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(item.entity_id)
        if (!current) throw new Error('批次内有内容已被删除，无法发布')
        // 只更新目标表真实存在、且快照中携带的列，避免 node:sqlite 严格命名参数报错
        const tableCols = new Set(Object.keys(current))
        const columns = Object.keys(snap).filter((c) => c !== 'id' && tableCols.has(c))
        const setSql = columns.map((c) => `${c} = @${c}`).join(', ')
        const params = Object.fromEntries(columns.map((c) => [c, snap[c]]))
        Object.assign(params, { id: item.entity_id, status: 'published', updated_at: t })
        // stations 表没有审核留痕列；contents / announcements 才有
        if (tableCols.has('reviewed_by')) {
          Object.assign(params, { reviewed_by: req.user.id, review_note: note, published_at: t })
        }
        db.prepare(
          `UPDATE ${meta.table} SET ${setSql}, status = @status, updated_at = @updated_at
           ${tableCols.has('reviewed_by') ? ', reviewed_by = @reviewed_by, review_note = @review_note, published_at = @published_at' : ''}
           WHERE id = @id`
        ).run(params)
        logChange(db, {
          entityType: item.entity_type, entityId: item.entity_id, action: 'approve',
          changes: { published: true, reviewNote: note }, batchId, operatorId: req.user.id
        })
      }
      db.prepare(
        "UPDATE publish_batches SET status = 'approved', reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?"
      ).run(req.user.id, note, t, batchId)
    })
    res.json({ ok: true })
  } catch (e) {
    res.status(409).json({ error: e.message })
  }
}))

/** 主管驳回：实体退回 rejected，编辑可改后重新提交 */
app.post('/api/admin/publish/:batchId/reject', requireAuth('supervisor'), wrap((req, res) => {
  const batchId = Number(req.params.batchId)
  const batch = db.prepare('SELECT * FROM publish_batches WHERE id = ?').get(batchId)
  if (!batch) return res.status(404).json({ error: '批次不存在' })
  if (batch.status !== 'pending_review') return res.status(409).json({ error: '该批次已处理' })
  const note = String(req.body?.reviewNote || '').slice(0, 500)
  if (!note) return res.status(400).json({ error: '驳回必须填写原因，便于编辑修改' })
  const t = now()
  withTransaction(db, () => {
    const items = db.prepare('SELECT * FROM publish_items WHERE batch_id = ?').all(batchId)
    for (const item of items) {
      const meta = ENTITY_TABLES[item.entity_type]
      const current = db.prepare(`SELECT * FROM ${meta.table} WHERE id = ?`).get(item.entity_id)
      const hasReviewCols = current && 'reviewed_by' in current
      if (hasReviewCols) {
        db.prepare(
          `UPDATE ${meta.table} SET status = 'rejected', reviewed_by = ?, review_note = ?, updated_at = ? WHERE id = ?`
        ).run(req.user.id, note, t, item.entity_id)
      } else {
        db.prepare(
          `UPDATE ${meta.table} SET status = 'rejected', updated_at = ? WHERE id = ?`
        ).run(t, item.entity_id)
      }
      logChange(db, {
        entityType: item.entity_type, entityId: item.entity_id, action: 'reject',
        changes: { reviewNote: note }, batchId, operatorId: req.user.id
      })
    }
    db.prepare(
      "UPDATE publish_batches SET status = 'rejected', reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?"
    ).run(req.user.id, note, t, batchId)
  })
  res.json({ ok: true })
}))

/* ---------------- 历史追溯 ---------------- */

app.get('/api/admin/history', requireAuth(), wrap((req, res) => {
  const { entityType, entityId, limit = 100, offset = 0 } = req.query
  const where = []
  const params = {}
  if (entityType && ENTITY_TABLES[entityType]) {
    where.push('cl.entity_type = $entityType')
    params.$entityType = entityType
  }
  if (entityId) {
    where.push('cl.entity_id = $entityId')
    params.$entityId = Number(entityId)
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const rows = db.prepare(`
    SELECT cl.*, u.display_name AS operator_name, u.role AS operator_role
    FROM change_logs cl LEFT JOIN users u ON u.id = cl.operator_id
    ${whereSql}
    ORDER BY cl.id DESC LIMIT $limit OFFSET $offset`
  ).all({ ...params, $limit: Math.min(Number(limit) || 100, 300), $offset: Number(offset) || 0 })
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM change_logs cl ${whereSql}`)
    .get(params).n
  res.json({
    total,
    items: rows.map((r) => ({ ...r, changes: r.changes ? JSON.parse(r.changes) : null }))
  })
}))

/* ---------------- 基础数据：流域 / 河道（编辑端下拉用） ---------------- */

app.get('/api/admin/basins', requireAuth(), wrap((req, res) => {
  const basins = db.prepare('SELECT * FROM basins ORDER BY sort_order, id').all()
  const rivers = db.prepare('SELECT * FROM rivers ORDER BY basin_id, id').all()
  res.json({ basins, rivers })
}))

/* ---------------- 静态资源 / SPA 兜底 ---------------- */

const distDir = path.join(__dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')))
}

const PORT = process.env.PORT || 5191
if (require.main === module) {
  ticker.start()
  app.listen(PORT, () => {
    console.log(`[api] 模拟接口服务已启动：http://127.0.0.1:${PORT}`)
    if (!fs.existsSync(distDir)) console.log('[api] 未发现 dist/，开发期请通过 Vite (5173) 访问')
  })
}

module.exports = app
