// 诊断：检查桌面预览栅格的实际类名与计算宽度
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-edge-'))
const port = 9334
const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,1000', 'about:blank'
])
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    }
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const mid = ++id
      pending.set(mid, { resolve, reject })
      ws.send(JSON.stringify({ id: mid, method, params }))
    })

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Page.navigate', { url: 'http://127.0.0.1:5191/admin/login' })
  await sleep(2500)
  await send('Runtime.evaluate', {
    expression: `(async () => {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'editor', password: 'editor123' })
      });
      const d = await r.json();
      localStorage.setItem('water-token', d.token);
      location.href = '/admin/stations';
    })()`,
    awaitPromise: true
  })
  await sleep(3000)
  await send('Runtime.evaluate', {
    expression: `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '编辑')?.click()`
  })
  await sleep(1000)

  const diag = await send('Runtime.evaluate', {
    expression: `(() => {
      const desktop = document.querySelector('.desktop-frame');
      if (!desktop) return 'NO desktop-frame';
      const grid = desktop.querySelector('[class*="preview-grid"]');
      const card = desktop.querySelector('.station-card');
      const screen = desktop.querySelector('.desktop-screen');
      const cs = grid ? getComputedStyle(grid) : null;
      return JSON.stringify({
        desktopFrameWidth: desktop.getBoundingClientRect().width,
        screenWidth: screen?.getBoundingClientRect().width,
        gridClass: grid?.className,
        gridDisplay: cs?.display,
        gridColumns: cs?.gridTemplateColumns,
        cardWidth: card?.getBoundingClientRect().width,
        paneWidth: document.querySelector('.preview-pane')?.getBoundingClientRect().width
      }, null, 2);
    })()`,
    returnByValue: true
  })
  console.log(diag.result.value)
  ws.close()
  edge.kill()
  process.exit(0)
}
main().catch((e) => { console.error(e); edge.kill(); process.exit(1) })
