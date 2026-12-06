import { useNetworkStore } from '../stores/network.js'

/**
 * 统一请求封装：
 *  - 结合浏览器真实断网与「模拟弱网」开关，离线时直接抛 offline 错误
 *  - 调用方据此把数据写入待同步队列，而不是让请求挂起
 */
async function request(path, options = {}) {
  const network = useNetworkStore()
  if (!network.isOnline) {
    const err = new Error('OFFLINE')
    err.offline = true
    throw err
  }
  let resp
  try {
    resp = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch (e) {
    const err = new Error('NETWORK_ERROR')
    err.offline = true
    err.cause = e
    throw err
  }
  const body = await resp.json().catch(() => ({}))
  if (!resp.ok || body.code !== 0) {
    const err = new Error(body.message || `请求失败(${resp.status})`)
    err.status = resp.status
    err.body = body
    throw err
  }
  return body
}

export const recordApi = {
  list() {
    return request('/api/records').then((body) => body.data)
  },
  confirm(id, payload) {
    return request(`/api/records/${encodeURIComponent(id)}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((body) => body.data)
  },
}

/** 提交记录需要外层 duplicated 幂等标记，单独保留完整响应 */
export async function submitRecordRaw(payload) {
  const network = useNetworkStore()
  if (!network.isOnline) {
    const err = new Error('OFFLINE')
    err.offline = true
    throw err
  }
  let resp
  try {
    resp = await fetch('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch (e) {
    const err = new Error('NETWORK_ERROR')
    err.offline = true
    throw err
  }
  const body = await resp.json()
  if (!resp.ok || body.code !== 0) {
    throw new Error(body.message || '提交失败')
  }
  return body // { code, data, duplicated, serverTime }
}
