/** 展示层通用格式化 */
import dayjs from 'dayjs'
import { LEVEL_TOKENS } from '@/theme/tokens.js'

export const levelLabel = (level) => LEVEL_TOKENS[level]?.label || '正常'
export const levelClass = (level) => `lv-${level}`

export const fmtTime = (ts, pattern = 'MM-DD HH:mm') => (ts ? dayjs(ts).format(pattern) : '—')
export const fmtFullTime = (ts) => (ts ? dayjs(ts).format('YYYY-MM-DD HH:mm') : '—')

export const toDatetimeLocal = (ts) => (ts ? dayjs(ts).format('YYYY-MM-DDTHH:mm') : '')
export const fromDatetimeLocal = (str) => (str ? dayjs(str).valueOf() : null)

/** 公告生命周期状态（基于服务器时间实时计算） */
export function annLifecycle(row, serverTime) {
  if (row.status !== 'published') return { label: '未发布', cls: 'st-draft' }
  if (serverTime < row.online_at) return { label: '定时待上线', cls: 'st-pending' }
  if (serverTime >= row.offline_at) return { label: '已下线', cls: 'st-rejected' }
  return { label: '展示中', cls: 'st-published' }
}

export const fmtNumber = (v, digits = 2) => (v == null ? '—' : Number(v).toFixed(digits))
