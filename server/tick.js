/**
 * 后台模拟任务：
 * 1) 每分钟为每个站点补一条实时水情（围绕最近水位小幅波动，保留演示数据的超警状态）；
 * 2) 公告/汛期提示按 online_at / offline_at 自动判定上下线（查询时实时计算，无需改状态）。
 */
const { db } = require('./db')
const { now, makeRng } = require('./util')

const TICK_MS = 60 * 1000
let rng = makeRng(7)

function tick() {
  const t = now()
  const stations = db.prepare('SELECT id FROM stations WHERE status = ?').all('published')
  const latest = db.prepare(
    'SELECT water_level, flow FROM readings WHERE station_id = ? ORDER BY ts DESC LIMIT 1'
  )
  const insert = db.prepare(
    'INSERT OR REPLACE INTO readings (station_id, ts, water_level, flow) VALUES (?, ?, ?, ?)'
  )
  for (const { id } of stations) {
    const last = latest.get(id)
    if (!last) continue
    // 均值回归式随机游走，避免演示越跑越离谱
    const drift = (rng() - 0.5) * 0.06
    const level = +(last.water_level + drift).toFixed(2)
    const flow = Math.max(0, Math.round(last.flow * (1 + (rng() - 0.5) * 0.015)))
    insert.run(id, t, level, flow)
  }
}

function start() {
  return setInterval(tick, TICK_MS)
}

/** 公告是否处于展示窗口（公众端只看得到窗口内的已发布公告） */
function isAnnouncementLive(row, t = now()) {
  return row.status === 'published' && row.online_at <= t && t < row.offline_at
}

module.exports = { start, tick, isAnnouncementLive }
