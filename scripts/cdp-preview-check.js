// 最小 CDP 驱动：登录编辑端 -> 打开站点编辑表单 -> 修改阈值 -> 截图右侧实时预览
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-edge-'))
const port = 9333

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--window-size=1440,1000', 'about:blank'
])

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json`)
      const tabs = await res.json()
      const page = tabs.find((t) => t.type === 'page')
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl
    } catch {}
    await sleep(250)
  }
  throw new Error('CDP 未就绪')
}

async function main() {
  const wsUrl = await getWsUrl()
  const ws = new WebSocket(wsUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pending = new Map()
  const events = []
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    } else if (msg.method) {
      events.push(msg)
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

  // 用页面内 fetch 登录并写入 token，再跳转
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

  // 点击第一行“编辑”按钮
  await send('Runtime.evaluate', {
    expression: `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '编辑')?.click()`
  })
  await sleep(800)

  // 把警戒水位改成一个明显会触发“超警戒”预览的值
  await send('Runtime.evaluate', {
    expression: `(() => {
      const inputs = [...document.querySelectorAll('input')];
      const wl = inputs.find(i => i.closest('.field')?.querySelector('label')?.textContent.includes('警戒水位（米）'));
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(wl, '168.00');
      wl.dispatchEvent(new Event('input', { bubbles: true }));
      wl.dispatchEvent(new Event('change', { bubbles: true }));
    })()`
  })
  await sleep(1200)

  // 读取预览区域的关键文本
  const preview = await send('Runtime.evaluate', {
    expression: `(() => {
      const pane = document.querySelector('.preview-pane');
      return pane ? pane.innerText : 'NO PREVIEW PANE';
    })()`,
    returnByValue: true
  })
  console.log('--- 预览文本 ---')
  console.log(preview.result.value)

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(path.join(os.tmpdir(), 'admin-preview.png'), Buffer.from(shot.data, 'base64'))
  console.log('screenshot saved:', path.join(os.tmpdir(), 'admin-preview.png'))

  ws.close()
  edge.kill()
  process.exit(0)
}

main().catch((e) => {
  console.error(e)
  edge.kill()
  process.exit(1)
})
