// 全路由巡检：登录后遍历公众端 + 编辑端所有页面，收集运行时异常与失败请求
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-edge-'))
const port = 9335
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1280,900', 'about:blank'
])
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const PUBLIC_ROUTES = ['/', '/alerts', '/announcements', '/faq', '/station/1', '/station/8']
const ADMIN_ROUTES = [
  '/admin/stations', '/admin/alerts', '/admin/faqs', '/admin/announcements',
  '/admin/publish', '/admin/history'
]

async function main() {
  let wsUrl
  for (let i = 0; i < 40; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const page = tabs.find((t) => t.type === 'page')
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break }
    } catch {}
    await sleep(250)
  }
  const ws = new WebSocket(wsUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  const problems = []
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    } else if (msg.method === 'Runtime.exceptionThrown') {
      problems.push(`EXCEPTION: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`)
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = msg.params.args.map((a) => a.value || a.description || '').join(' ')
      if (text) problems.push(`CONSOLE.ERROR: ${text}`)
    } else if (msg.method === 'Network.loadingFailed') {
      problems.push(`NET.FAIL: ${msg.params.errorText} ${msg.params.requestId}`)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id
      pending.set(mid, { resolve, reject })
      ws.send(JSON.stringify({ id: mid, method, params }))
    })

  await send('Runtime.enable')
  await send('Network.enable')
  await send('Page.enable')

  const visit = async (url, wait = 1800) => {
    problems.length = 0
    await send('Page.navigate', { url })
    await sleep(wait)
    const title = await send('Runtime.evaluate', {
      expression: `document.querySelector('h1,h2,.page-title')?.textContent || document.title`,
      returnByValue: true
    })
    const appHtml = await send('Runtime.evaluate', {
      expression: `document.querySelector('#app')?.innerHTML.length || 0`,
      returnByValue: true
    })
    return {
      url,
      heading: (title.result.value || '').slice(0, 40),
      appSize: appHtml.result.value,
      problems: [...new Set(problems)]
    }
  }

  console.log('===== 公众端（未登录）=====')
  for (const r of PUBLIC_ROUTES) {
    const res = await visit('http://127.0.0.1:5191' + r)
    console.log(`${res.url.padEnd(16)} app=${String(res.appSize).padStart(6)}B  ${res.heading}`)
    res.problems.forEach((p) => console.log('   ⚠ ' + p.split('\n')[0]))
  }

  // 登录写 token
  await send('Page.navigate', { url: 'http://127.0.0.1:5191/admin/login' })
  await sleep(2000)
  await send('Runtime.evaluate', {
    expression: `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'editor', password: 'editor123' })
      });
      const d = await r.json();
      localStorage.setItem('water-token', d.token);
    })()`,
    awaitPromise: true
  })

  console.log('\\n===== 编辑端（editor 登录态）=====')
  for (const r of ADMIN_ROUTES) {
    const res = await visit('http://127.0.0.1:5191' + r)
    console.log(`${res.url.padEnd(24)} app=${String(res.appSize).padStart(6)}B  ${res.heading}`)
    res.problems.forEach((p) => console.log('   ⚠ ' + p.split('\n')[0]))
  }

  // 主管视角的发布确认页
  await send('Runtime.evaluate', {
    expression: `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'supervisor', password: 'supervisor123' })
      });
      const d = await r.json();
      localStorage.setItem('water-token', d.token);
    })()`,
    awaitPromise: true
  })
  const sup = await visit('http://127.0.0.1:5191/admin/publish')
  console.log(`\n[supervisor] ${sup.url} app=${sup.appSize}B  ${sup.heading}`)
  sup.problems.forEach((p) => console.log('   ⚠ ' + p.split('\n')[0]))

  console.log('\n巡检完成')
  ws.close()
  edge.kill()
  process.exit(0)
}
main().catch((e) => { console.error(e); edge.kill(); process.exit(1) })
