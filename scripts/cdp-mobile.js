const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-m-'))
const port = 9338
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=420,900', 'about:blank'])
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function main() {
  let wsUrl
  for (let i = 0; i < 40; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const p = tabs.find((t) => t.type === 'page')
      if (p?.webSocketDebuggerUrl) { wsUrl = p.webSocketDebuggerUrl; break }
    } catch {}
    await sleep(250)
  }
  const ws = new WebSocket(wsUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pend = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id) } }
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await send('Page.navigate', { url: 'http://127.0.0.1:5191/' })
  await sleep(5000)
  const r = await send('Runtime.evaluate', {
    expression: `JSON.stringify({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      hasHOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      stationGrid: getComputedStyle(document.querySelector('.grid-3')).gridTemplateColumns,
      summaryGrid: getComputedStyle(document.querySelector('.summary-strip')).gridTemplateColumns
    })`,
    returnByValue: true
  })
  console.log(r.result.value)
  ws.close(); edge.kill(); process.exit(0)
}
main().catch((e) => { console.error(e); edge.kill(); process.exit(1) })
