/**
 * MSW 内存数据库 —— 模拟服务端持久层
 * 以 clientId 作为记录主键，保证同一客户端重复补传不会生成两条记录
 *
 * 同时把数据持久化到 localStorage（key 见 SERVER_DB_KEY），
 * 这样页面刷新/重载后模拟服务端数据不会丢失，能真实复现
 * 「补传时发现调度已在另一端确认并改过结论」的冲突场景。
 */

const SERVER_DB_KEY = 'hazmat.mockServerDB.v1'

const now = Date.now()
const iso = (offsetMin) => new Date(now - offsetMin * 60000).toISOString()

function seed() {
  return [
    {
      id: 'seed-chlorine-001',
      clientId: 'seed-chlorine-001',
      mediaType: 'liquid_chlorine',
      location: '京沪高速 K872+300 应急车道',
      responderName: '张建国',
      items: {
        wind_direction: { done: true, photo: null },
        warning_radius: { done: true, photo: null },
        leak_equipment: { done: true, photo: null },
        neutralizing_agent: { done: true, photo: null },
        protection_level: { protectionLevel: 'positive_pressure' },
      },
      signature: null,
      status: 'pending',
      createdAt: iso(42),
      submittedAt: iso(40),
      confirmResult: null,
      conclusionText: null,
      dispatcherName: null,
      confirmedAt: null,
      updatedAt: iso(40),
    },
    {
      id: 'seed-ammonia-002',
      clientId: 'seed-ammonia-002',
      mediaType: 'liquid_ammonia',
      location: '临港化工园纬三路转运点',
      responderName: '李海涛',
      items: {
        wind_direction: { done: true, photo: null },
        warning_radius: { done: true, photo: null },
        leak_equipment: { done: false, photo: null },
        neutralizing_agent: { done: true, photo: null },
        spray_dilution: { done: true, photo: null },
        protection_level: { protectionLevel: 'level_b' },
      },
      signature: null,
      status: 'confirmed',
      createdAt: iso(60 * 26),
      submittedAt: iso(60 * 26),
      confirmResult: 'pass',
      conclusionText: '处置流程完整，喷淋稀释及时，现场已转入监测阶段。',
      dispatcherName: '王调度',
      confirmedAt: iso(60 * 25),
      updatedAt: iso(60 * 25),
    },
  ]
}

function load() {
  try {
    const raw = localStorage.getItem(SERVER_DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed.records)) return parsed.records
    }
  } catch (err) {
    console.warn('模拟服务端数据读取失败，使用种子数据', err)
  }
  return seed()
}

function persist(records) {
  try {
    localStorage.setItem(SERVER_DB_KEY, JSON.stringify({ records }))
  } catch (err) {
    console.warn('模拟服务端数据持久化失败', err)
  }
}

export const serverDB = {
  records: load(),

  findByClientId(clientId) {
    return this.records.find((r) => r.clientId === clientId) ?? null
  },

  upsertRecord(payload) {
    const existing = this.findByClientId(payload.clientId)
    if (existing) {
      // 幂等：重复补传直接返回服务器现有版本，绝不新建第二条
      return { record: existing, duplicated: true }
    }
    const record = {
      ...payload,
      id: payload.clientId,
      status: 'pending',
      confirmResult: null,
      conclusionText: null,
      dispatcherName: null,
      confirmedAt: null,
      updatedAt: new Date().toISOString(),
    }
    this.records.unshift(record)
    persist(this.records)
    return { record, duplicated: false }
  },

  confirmRecord(id, body) {
    const record = this.records.find((r) => r.id === id)
    if (!record) return null
    record.status = 'confirmed'
    record.confirmResult = body.confirmResult
    record.conclusionText = body.conclusionText
    record.dispatcherName = body.dispatcherName
    record.confirmedAt = new Date().toISOString()
    record.updatedAt = record.confirmedAt
    persist(this.records)
    return record
  },
}
