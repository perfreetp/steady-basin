/**
 * 种子数据：重置并写入演示用流域 / 河道 / 站点 / 48 小时逐时水情 /
 * 告警文案 / 问答 / 公告 / 两个演示账号。
 * 用法：node server/seed.js --reset
 */
const path = require('node:path')
const fs = require('node:fs')
const { db, DB_PATH } = require('./db')
const { now, makeRng, logChange } = require('./util')

const HOUR = 3600 * 1000

// 流域 slug 与前端 src/theme/tokens.js 的 BASIN_THEMES 一一对应
const BASINS = [
  { slug: 'yangtze', name: '长江流域', description: '区域内长江干流及主要支流', sort_order: 1 },
  { slug: 'yellow', name: '黄河流域', description: '黄河干流及渭河水系', sort_order: 2 },
  { slug: 'huaihe', name: '淮河流域', description: '淮河干流及沂沭泗水系', sort_order: 3 },
  { slug: 'pearl', name: '珠江流域', description: '西江、北江及三角洲河网', sort_order: 4 }
]

// 站点阈值为演示数据；level 表示种子结束时刻的目标状态
const STATIONS = [
  {
    code: 'CJ-GY-01', name: '观音寺水文站', basin: 'yangtze', river: '长江干流', section: '观音寺镇',
    lng: 106.55, lat: 29.56, attention: 170.0, warning: 175.0, guarantee: 180.4,
    warningFlow: 32000, designFlow: 56700, baseLevel: 172.4, baseFlow: 28600, level: 'attention'
  },
  {
    code: 'CJ-WZ-02', name: '万州水文站', basin: 'yangtze', river: '长江干流', section: '万州区',
    lng: 108.41, lat: 30.81, attention: 142.0, warning: 146.5, guarantee: 152.3,
    warningFlow: 42000, designFlow: 74500, baseLevel: 140.2, baseFlow: 30100, level: 'normal'
  },
  {
    code: 'JL-JL-03', name: '嘉陵江合川站', basin: 'yangtze', river: '嘉陵江', section: '合川区',
    lng: 106.27, lat: 29.99, attention: 206.5, warning: 212.0, guarantee: 219.3,
    warningFlow: 18500, designFlow: 33200, baseLevel: 214.1, baseFlow: 20400, level: 'warning'
  },
  {
    code: 'WL-WX-04', name: '乌江武隆站', basin: 'yangtze', river: '乌江', section: '武隆区',
    lng: 107.76, lat: 29.33, attention: 178.0, warning: 183.5, guarantee: 189.0,
    warningFlow: 12000, designFlow: 22100, baseLevel: 176.8, baseFlow: 9800, level: 'normal'
  },
  {
    code: 'HH-HJ-01', name: '黄河花园口站', basin: 'yellow', river: '黄河干流', section: '花园口镇',
    lng: 113.66, lat: 34.92, attention: 92.0, warning: 94.0, guarantee: 95.8,
    warningFlow: 4000, designFlow: 22000, baseLevel: 91.1, baseFlow: 2600, level: 'normal'
  },
  {
    code: 'HH-TG-02', name: '潼关水文站', basin: 'yellow', river: '黄河干流', section: '潼关县',
    lng: 110.33, lat: 34.61, attention: 327.0, warning: 328.5, guarantee: 330.2,
    warningFlow: 6000, designFlow: 15400, baseLevel: 327.6, baseFlow: 4100, level: 'attention'
  },
  {
    code: 'WH-XY-03', name: '渭河咸阳站', basin: 'yellow', river: '渭河', section: '咸阳市',
    lng: 108.71, lat: 34.33, attention: 384.5, warning: 386.2, guarantee: 387.8,
    warningFlow: 1500, designFlow: 3300, baseLevel: 383.9, baseFlow: 920, level: 'normal'
  },
  {
    code: 'HH-BB-01', name: '淮河蚌埠闸站', basin: 'huaihe', river: '淮河干流', section: '蚌埠市',
    lng: 117.31, lat: 32.94, attention: 20.3, warning: 21.6, guarantee: 22.6,
    warningFlow: 5000, designFlow: 13000, baseLevel: 22.1, baseFlow: 5900, level: 'guarantee'
  },
  {
    code: 'HH-WJ-02', name: '淮河王家坝站', basin: 'huaihe', river: '淮河干流', section: '王家坝镇',
    lng: 115.61, lat: 32.44, attention: 27.5, warning: 29.0, guarantee: 29.3,
    warningFlow: 4500, designFlow: 7400, baseLevel: 28.2, baseFlow: 4200, level: 'warning'
  },
  {
    code: 'YS-LY-03', name: '沂河临沂站', basin: 'huaihe', river: '沂河', section: '临沂市',
    lng: 118.35, lat: 35.06, attention: 60.5, warning: 62.5, guarantee: 64.1,
    warningFlow: 6000, designFlow: 10500, baseLevel: 59.7, baseFlow: 3400, level: 'normal'
  },
  {
    code: 'ZJ-WZ-01', name: '西江梧州站', basin: 'pearl', river: '西江', section: '梧州市',
    lng: 111.28, lat: 23.48, attention: 18.0, warning: 20.5, guarantee: 25.0,
    warningFlow: 32000, designFlow: 51200, baseLevel: 17.2, baseFlow: 21500, level: 'normal'
  },
  {
    code: 'BJ-SG-02', name: '北江韶关站', basin: 'pearl', river: '北江', section: '韶关市',
    lng: 113.59, lat: 24.81, attention: 52.0, warning: 54.5, guarantee: 57.2,
    warningFlow: 9000, designFlow: 14800, baseLevel: 52.8, baseFlow: 8700, level: 'attention'
  }
]

const ALERT_COPIES = [
  {
    station: 'CJ-GY-01',
    title: '观音寺站水位超警戒，沿岸请注意避让',
    body: '观音寺水文站当前水位已超过警戒水位，江水仍在缓慢上涨。请沿岸居民远离河滩、低洼地段，不要下水游泳或钓鱼，听从社区和防汛人员的转移安排。'
  },
  {
    station: 'JL-JL-03',
    title: '嘉陵江合川段水势趋紧',
    body: '嘉陵江合川站流量接近警戒流量，江面漂浮物增多。请勿在江边步道长时间停留，沿江在建工地请提前检查围挡和设备固定情况。'
  },
  {
    station: 'HH-BB-01',
    title: '蚌埠闸超保证水位，已启动防洪调度',
    body: '淮河蚌埠闸站水位超过保证水位，水利部门已启动闸坝联合调度。请沿线乡镇保持通讯畅通，低洼地区居民提前备好应急包，关注后续转移通知。'
  },
  {
    station: 'HH-WJ-02',
    title: '王家坝站超警戒，濛洼蓄洪区做好运用准备',
    body: '王家坝站水位超过警戒水位，濛洼蓄洪区周边居民请熟悉转移路线和安置点位置，遇到鸣笛警报或上门通知时立即按路线转移，不要折返取物。'
  }
]

const FAQS = [
  {
    title: '什么是警戒水位？',
    body: '警戒水位是沿江沿河防汛进入戒备状态的水位线。水位到了这条线，说明堤防工程可能开始出现险情，防汛部门会加强巡查，沿岸居民也要开始留意官方通知。'
  },
  {
    title: '保证水位和警戒水位有什么区别？',
    body: '保证水位比警戒水位更高，是堤防工程设计能保证安全运行的上限水位。超过保证水位意味着防汛形势非常严峻，可能启用蓄滞洪区等非常措施，请一切行动听从防汛指挥。'
  },
  {
    title: '页面上的水位多久更新一次？',
    body: '本门户演示环境每 1 分钟刷新一次当前水情，历史走势图保留最近 48 小时逐时数据。实际生产环境以各水文站报汛频次为准。'
  },
  {
    title: '收到转移通知后该带什么？',
    body: '请携带身份证、手机和充电宝、常用药品、少量饮用水和干粮、换洗衣物，关闭家中水电气门窗后迅速前往指定安置点，不要贪恋财物、不要涉水强行通过积水路段。'
  }
]

function reset() {
  for (const table of [
    'change_logs', 'publish_items', 'publish_batches', 'announcements',
    'contents', 'readings', 'stations', 'rivers', 'basins', 'sessions', 'users'
  ]) {
    db.exec(`DELETE FROM ${table}`)
    db.exec(`DELETE FROM sqlite_sequence WHERE name = '${table}'`)
  }

  const t = now()
  const insertUser = db.prepare(
    `INSERT INTO users (username, display_name, role, password, created_at) VALUES (?, ?, ?, ?, ?)`
  )
  // 演示账号：编辑 editor / editor123；值班主管 supervisor / supervisor123
  const editorId = insertUser.run('editor', '李编辑', 'editor', 'editor123', t).lastInsertRowid
  const supervisorId = insertUser.run('supervisor', '王主管', 'supervisor', 'supervisor123', t).lastInsertRowid

  const basinIds = {}
  const insertBasin = db.prepare('INSERT INTO basins (slug, name, description, sort_order) VALUES (?, ?, ?, ?)')
  for (const b of BASINS) {
    basinIds[b.slug] = insertBasin.run(b.slug, b.name, b.description, b.sort_order).lastInsertRowid
  }

  const riverIds = {}
  const insertRiver = db.prepare('INSERT INTO rivers (basin_id, name) VALUES (?, ?)')
  const ensureRiver = (basinSlug, name) => {
    const key = `${basinSlug}:${name}`
    if (!riverIds[key]) riverIds[key] = insertRiver.run(basinIds[basinSlug], name).lastInsertRowid
    return riverIds[key]
  }

  const insertStation = db.prepare(`
    INSERT INTO stations (code, name, basin_id, river_id, section, longitude, latitude,
      attention_level, warning_level, guarantee_level, warning_flow, design_flow,
      sort_order, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
  `)
  const insertReading = db.prepare(
    'INSERT OR REPLACE INTO readings (station_id, ts, water_level, flow) VALUES (?, ?, ?, ?)'
  )

  const rng = makeRng(20260717)
  const hourStart = Math.floor(t / HOUR) * HOUR
  const stationRows = []

  STATIONS.forEach((s, idx) => {
    // 根据目标状态反推当前水位基准，使种子落库后超警站点天然成立
    let targetLevel = s.baseLevel
    if (s.level === 'attention') targetLevel = s.attention + 0.35
    if (s.level === 'warning') targetLevel = s.warning + 0.55
    if (s.level === 'guarantee') targetLevel = s.guarantee + 0.35

    const stationId = insertStation.run(
      s.code, s.name, basinIds[s.basin], ensureRiver(s.basin, s.river), s.section,
      s.lng, s.lat, s.attention, s.warning, s.guarantee, s.warningFlow, s.designFlow,
      idx + 1, t, t
    ).lastInsertRowid
    stationRows.push({ ...s, id: stationId, targetLevel })

    // 48 小时逐时数据：带一条降雨涨水曲线 + 噪声，终点收敛到目标水位
    const points = 49 // 含当前整点，共 48 小时间隔
    for (let i = points - 1; i >= 0; i--) {
      const ts = hourStart - i * HOUR
      const progress = 1 - i / (points - 1) // 0 -> 1
      let level
      if (i === 0) {
        // 终点必须精确落在目标水位，保证演示超警状态成立
        level = +targetLevel.toFixed(2)
      } else {
        const rise = (targetLevel - s.baseLevel) * progress
        const bump = Math.sin(progress * Math.PI) * (targetLevel - s.baseLevel) * 0.35
        const noise = (rng() - 0.5) * 0.24
        level = +(s.baseLevel + rise + bump + noise).toFixed(2)
      }
      const flowRatio = 1 + ((level - s.baseLevel) / Math.max(1, s.warning - s.baseLevel || 1)) * 0.55
      const flow = Math.round(s.baseFlow * flowRatio * (1 + (rng() - 0.5) * 0.04))
      insertReading.run(stationId, ts, level, flow)
    }
  })

  const insertContent = db.prepare(`
    INSERT INTO contents (type, station_id, title, body, sort_order, status,
      created_by, reviewed_by, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?)
  `)
  const codeToId = Object.fromEntries(stationRows.map((s) => [s.code, s.id]))
  ALERT_COPIES.forEach((a, i) => {
    insertContent.run('alert', codeToId[a.station], a.title, a.body, i + 1, editorId, supervisorId, t - 86400000, t - 3600000, t - 3600000)
  })
  FAQS.forEach((f, i) => {
    insertContent.run('faq', null, f.title, f.body, i + 1, editorId, supervisorId, t - 2 * 86400000, t - 2 * 3600000, t - 2 * 3600000)
  })

  const insertAnn = db.prepare(`
    INSERT INTO announcements (title, body, category, online_at, offline_at, status,
      created_by, reviewed_by, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?)
  `)
  insertAnn.run(
    '本周流域降水偏多，请关注滚动水情',
    '据气象部门预报，未来三天流域中上游有中到大雨、局部暴雨。请沿江沿河群众及时关注本门户水情更新和当地防汛通知。',
    'normal', t - 2 * HOUR, t + 5 * 24 * HOUR, editorId, supervisorId, t - 3 * HOUR, t - 2 * HOUR, t - 2 * HOUR
  )
  insertAnn.run(
    '主汛期安全提示：远离河道危险区域',
    '当前已进入主汛期，河流水位涨落快。请勿在河道滩地露营、垂钓、游泳，不要翻越堤防警戒围栏，发现险情请拨打 12345 反映。',
    'flood', t - 24 * HOUR, t + 40 * 24 * HOUR, editorId, supervisorId, t - 25 * HOUR, t - 24 * HOUR, t - 24 * HOUR
  )
  // 一条尚未到上线时间的定时公告，用于演示定时上线
  insertAnn.run(
    '下周将开展防洪应急演练',
    '下周三上午 9 时将在淮河大堤开展防洪应急演练，届时部分堤段临时管制，请周边居民知悉、无需恐慌。',
    'normal', t + 2 * 24 * HOUR, t + 9 * 24 * HOUR, editorId, supervisorId, t - 5 * HOUR, t - 4 * HOUR, t - 4 * HOUR
  )

  logChange(db, { entityType: 'system', entityId: 0, action: 'create', changes: { seed: true }, operatorId: editorId })
  console.log(`[seed] 完成：${BASINS.length} 个流域 / ${STATIONS.length} 个站点 / ${STATIONS.length * 49} 条水情记录 / 演示账号 editor / supervisor`)
}

if (require.main === module) {
  if (process.argv.includes('--reset')) {
    reset()
  } else {
    console.log('用法：node server/seed.js --reset')
    process.exit(1)
  }
}

module.exports = { reset }
