import { http, HttpResponse } from 'msw'
import { serverDB } from './db.js'

const LATENCY = 280
const delay = () => new Promise((r) => setTimeout(r, LATENCY))

export const handlers = [
  // 记录列表（调度端 + 处置端同步用）
  http.get('/api/records', async () => {
    await delay()
    const list = [...serverDB.records].sort(
      (a, b) => new Date(b.submittedAt) - new Date(a.submittedAt),
    )
    return HttpResponse.json({ code: 0, data: list })
  }),

  // 提交处置记录：按 clientId 幂等 upsert
  http.post('/api/records', async ({ request }) => {
    await delay()
    const payload = await request.json()
    if (!payload?.clientId) {
      return HttpResponse.json(
        { code: 400, message: '缺少 clientId' },
        { status: 400 },
      )
    }
    const { record, duplicated } = serverDB.upsertRecord(payload)
    return HttpResponse.json({
      code: 0,
      data: record,
      duplicated,
      serverTime: new Date().toISOString(),
    })
  }),

  // 调度二级确认 + 回填结论
  http.post('/api/records/:id/confirm', async ({ params, request }) => {
    await delay()
    const body = await request.json()
    const record = serverDB.confirmRecord(params.id, body)
    if (!record) {
      return HttpResponse.json(
        { code: 404, message: '记录不存在或已被移除' },
        { status: 404 },
      )
    }
    return HttpResponse.json({ code: 0, data: record })
  }),
]
